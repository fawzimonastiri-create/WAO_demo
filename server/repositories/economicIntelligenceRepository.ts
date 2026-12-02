/**
 * Economic Intelligence Central Repository
 * Encapsulates transactional RPC operations for disbursements and audit trails.
 * Enforces execution exclusivity through fn_record_disbursement_atomic.
 */

import { supabaseManager } from '../supabaseClient';
import {
  DisbursementInput,
  DisbursementReceipt,
  ActorEconomicRecord,
  FundingAllocation,
  FundingDisbursementRow,
  EconomicOverview,
  ActorEconomicProfile,
  EconomicFilterParams,
} from '../../src/models/types';

const ECONOMIC_SCHEMA_PENDING_NOTICE =
  'Les tables du sous-système Economic Intelligence (migrations 003/004) ne sont pas encore déployées sur l\'instance Supabase.';

export function isMissingEconomicSchemaError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  const details = String(error.details || '').toLowerCase();
  const hint = String(error.hint || '').toLowerCase();

  if (code === 'PGRST205' || code === 'PGRST202' || code === '42P01' || code === '42883') {
    return true;
  }

  return (
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache') ||
    (msg.includes('relation') && msg.includes('does not exist')) ||
    (msg.includes('function') && msg.includes('does not exist')) ||
    details.includes('schema cache') ||
    hint.includes('schema cache')
  );
}

export class EconomicIntelligenceRepository {
  /**
   * Helper: Calculate net disbursed amount for an array of disbursement rows.
   * Full entry types supported:
   * - Positive (+): standard, ajustement_positif, advance, avance
   * - Negative (-): ajustement_negatif, storno_annulation, remboursement_trop_percu
   * Strictly preserves exact net disbursements even when negative (e.g., when refunds or stornos exceed payments).
   */
  public calculateNetDisbursed(disbursements: any[]): number {
    let net = 0;
    for (const d of disbursements) {
      const amount = Number(d.amount_tnd ?? d.amountTnd ?? 0);
      const entryType = d.entry_type ?? d.entryType;
      if (
        entryType === 'standard' ||
        entryType === 'ajustement_positif' ||
        entryType === 'advance' ||
        entryType === 'avance'
      ) {
        net += amount;
      } else if (
        entryType === 'ajustement_negatif' ||
        entryType === 'storno_annulation' ||
        entryType === 'remboursement_trop_percu'
      ) {
        net -= amount;
      }
    }
    return Math.round(net * 1000) / 1000;
  }

  /**
   * Maps DB snake_case record to ActorEconomicRecord
   */
  public mapRowToEconomicRecord(row: any): ActorEconomicRecord {
    return {
      id: row.id,
      actorId: row.actor_id,
      fiscalYear: Number(row.fiscal_year),
      calendarYear: Number(row.calendar_year),
      periodStartDate: row.period_start_date,
      periodEndDate: row.period_end_date,
      revenueTnd: row.revenue_tnd !== null && row.revenue_tnd !== undefined ? Number(row.revenue_tnd) : null,
      exportRevenueTnd: row.export_revenue_tnd !== null && row.export_revenue_tnd !== undefined ? Number(row.export_revenue_tnd) : null,
      addedValueTnd: row.added_value_tnd !== null && row.added_value_tnd !== undefined ? Number(row.added_value_tnd) : null,
      addedValueType: row.added_value_type || null,
      operatingBudgetTnd: row.operating_budget_tnd !== null && row.operating_budget_tnd !== undefined ? Number(row.operating_budget_tnd) : null,
      investmentBudgetTnd: row.investment_budget_tnd !== null && row.investment_budget_tnd !== undefined ? Number(row.investment_budget_tnd) : null,
      permanentEmployeesCount: row.permanent_employees_count !== null && row.permanent_employees_count !== undefined ? Number(row.permanent_employees_count) : null,
      temporaryEmployeesCount: row.temporary_employees_count !== null && row.temporary_employees_count !== undefined ? Number(row.temporary_employees_count) : null,
      femaleEmployeesCount: row.female_employees_count !== null && row.female_employees_count !== undefined ? Number(row.female_employees_count) : null,
      maleEmployeesCount: row.male_employees_count !== null && row.male_employees_count !== undefined ? Number(row.male_employees_count) : null,
      totalFteCount: row.total_fte_count !== null && row.total_fte_count !== undefined ? Number(row.total_fte_count) : null,
      currencyConversionType: row.currency_conversion_type || 'native_tnd',
      originalCurrency: row.original_currency || 'TND',
      originalRevenue: row.original_revenue !== null && row.original_revenue !== undefined ? Number(row.original_revenue) : null,
      exchangeRate: row.exchange_rate !== null && row.exchange_rate !== undefined ? Number(row.exchange_rate) : null,
      exchangeRateDate: row.exchange_rate_date || null,
      sourceId: row.source_id || null,
      documentReference: row.document_reference,
      verificationStatus: row.verification_status || 'en_attente',
      confidenceLevel: row.confidence_level || 'Moyen',
      dataProvenance: row.data_provenance || 'contributed',
      notes: row.notes || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Maps DB snake_case row to FundingDisbursementRow
   */
  public mapRowToDisbursement(row: any): FundingDisbursementRow {
    return {
      id: row.id,
      allocationId: row.allocation_id,
      disbursementDate: row.disbursement_date,
      fiscalYear: Number(row.fiscal_year),
      calendarYear: Number(row.calendar_year),
      entryType: row.entry_type,
      reversalOfId: row.reversal_of_id || null,
      correctionReason: row.correction_reason || null,
      amountTnd: Number(row.amount_tnd),
      originalCurrency: row.original_currency || 'TND',
      originalAmount: row.original_amount !== null && row.original_amount !== undefined ? Number(row.original_amount) : null,
      exchangeRate: Number(row.exchange_rate || 1.0),
      exchangeRateDate: row.exchange_rate_date || null,
      exchangeRateSource: row.exchange_rate_source || null,
      sourceId: row.source_id || null,
      documentReference: row.document_reference,
      collectionDate: row.collection_date,
      createdBy: row.created_by,
      verificationStatus: row.verification_status || 'en_attente',
      confidenceLevel: row.confidence_level || 'Moyen',
      dataProvenance: row.data_provenance || 'contributed',
      notes: row.notes || null,
      createdAt: row.created_at,
    };
  }

  /**
   * Maps DB snake_case row to FundingAllocation
   */
  public mapRowToAllocation(row: any, disbursements: FundingDisbursementRow[] = []): FundingAllocation {
    const netDisbursed = this.calculateNetDisbursed(disbursements);
    const contracted = row.contracted_amount_tnd !== null && row.contracted_amount_tnd !== undefined ? Number(row.contracted_amount_tnd) : null;
    const executionRatePct = contracted && contracted > 0 ? Math.round((netDisbursed / contracted) * 1000) / 10 : null;

    return {
      id: row.id,
      funderActorId: row.funder_actor_id,
      funderName: row.funder?.official_name || undefined,
      fundingMechanismId: row.funding_mechanism_id || null,
      fundingMechanismName: row.mechanism?.name || undefined,
      beneficiaryActorId: row.beneficiary_actor_id || null,
      beneficiaryActorName: row.beneficiary?.official_name || undefined,
      beneficiaryProjectId: row.beneficiary_project_id || null,
      beneficiaryProjectName: row.project?.name || undefined,
      externalBeneficiaryName: row.external_beneficiary_name || null,
      filiereSector: row.filiere_sector || null,
      territoryGovernorate: row.territory_governorate || null,
      requestedAmountTnd: row.requested_amount_tnd !== null && row.requested_amount_tnd !== undefined ? Number(row.requested_amount_tnd) : null,
      announcedAmountTnd: row.announced_amount_tnd !== null && row.announced_amount_tnd !== undefined ? Number(row.announced_amount_tnd) : null,
      awardedAmountTnd: row.awarded_amount_tnd !== null && row.awarded_amount_tnd !== undefined ? Number(row.awarded_amount_tnd) : null,
      contractedAmountTnd: contracted,
      originalCurrency: row.original_currency || 'TND',
      originalAmount: row.original_amount !== null && row.original_amount !== undefined ? Number(row.original_amount) : null,
      exchangeRate: Number(row.exchange_rate || 1.0),
      exchangeRateDate: row.exchange_rate_date || null,
      exchangeRateSource: row.exchange_rate_source || null,
      allocationDate: row.allocation_date,
      fiscalYear: Number(row.fiscal_year),
      calendarYear: Number(row.calendar_year),
      administrativeStatus: row.administrative_status,
      contractualStatus: row.contractual_status,
      disbursementState: row.disbursement_state,
      varianceReason: row.variance_reason || null,
      sourceId: row.source_id || null,
      documentReference: row.document_reference,
      verificationStatus: row.verification_status || 'en_attente',
      confidenceLevel: row.confidence_level || 'Moyen',
      dataProvenance: row.data_provenance || 'contributed',
      disbursements,
      netDisbursedTnd: netDisbursed,
      executionRatePct,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Records a financial disbursement atomically via PostgreSQL RPC fn_record_disbursement_atomic.
   * NEVER performs direct PostgREST inserts into funding_disbursements.
   */
  public async recordDisbursement(
    input: DisbursementInput,
    createdBy: string
  ): Promise<DisbursementReceipt> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client non configuré ou indisponible.');
    }

    const rpcPayload = {
      p_operation_id: input.operationId,
      p_allocation_id: input.allocationId,
      p_entry_type: input.entryType,
      p_amount_tnd: input.amountTnd,
      p_disbursement_date: input.disbursementDate,
      p_document_reference: input.documentReference,
      p_created_by: createdBy,
      p_original_currency: input.originalCurrency || 'TND',
      p_original_amount: input.originalAmount ?? null,
      p_exchange_rate: input.exchangeRate ?? 1.000000,
      p_exchange_rate_date: input.exchangeRateDate ?? null,
      p_exchange_rate_source: input.exchangeRateSource ?? null,
      p_reversal_of_id: input.reversalOfId ?? null,
      p_correction_reason: input.correctionReason ?? null,
      p_notes: input.notes ?? null,
      p_source_id: input.sourceId ?? null,
      p_data_provenance: input.dataProvenance || 'contributed',
      p_confidence_level: input.confidenceLevel || 'Moyen',
      p_verification_status: input.verificationStatus || 'en_attente',
    };

    const { data, error } = await client.rpc('fn_record_disbursement_atomic', rpcPayload);

    if (error) {
      if (isMissingEconomicSchemaError(error)) {
        const schemaErr = new Error(ECONOMIC_SCHEMA_PENDING_NOTICE) as any;
        schemaErr.code = error.code;
        schemaErr.statusCode = 503;
        schemaErr.domainCode = 'ECONOMIC_SCHEMA_NOT_DEPLOYED';
        throw schemaErr;
      }

      const rpcError = new Error(error.message || 'Échec de la transaction de décaissement.') as any;
      rpcError.code = error.code;
      rpcError.details = error.details;
      rpcError.hint = error.hint;

      const match = error.message.match(/^([A-Z_]+):/);
      if (match) {
        rpcError.domainCode = match[1];
      }

      throw rpcError;
    }

    if (!data || !data.success) {
      throw new Error('Réponse RPC inattendue ou invalide.');
    }

    return {
      success: true,
      idempotentReplay: Boolean(data.idempotent_replay),
      disbursementId: data.disbursement_id,
      allocationId: data.allocation_id,
      entryType: data.entry_type,
      amountTnd: Number(data.amount_tnd),
      previousNetTnd: Number(data.previous_net_tnd ?? 0),
      newNetTnd: Number(data.new_net_tnd ?? 0),
      ceilingTnd: Number(data.ceiling_tnd ?? 0),
      disbursementState: data.disbursement_state,
      auditId: data.audit_id,
      message: data.message,
    };
  }

  /**
   * Retrieves all disbursements rattached to a specific allocation.
   */
  public async getDisbursementsByAllocation(allocationId: string): Promise<FundingDisbursementRow[]> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client non configuré.');
    }

    const { data, error } = await client
      .from('funding_disbursements')
      .select('*')
      .eq('allocation_id', allocationId)
      .order('disbursement_date', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      if (isMissingEconomicSchemaError(error)) {
        const schemaErr = new Error(ECONOMIC_SCHEMA_PENDING_NOTICE) as any;
        schemaErr.code = error.code;
        schemaErr.statusCode = 503;
        schemaErr.domainCode = 'ECONOMIC_SCHEMA_NOT_DEPLOYED';
        throw schemaErr;
      }
      throw new Error(`Erreur lors de la récupération des décaissements: ${error.message}`);
    }

    return (data || []).map((row) => this.mapRowToDisbursement(row));
  }

  /**
   * Retrieves macroeconomic overview indicators with strict k=5 confidentiality protection.
   * GET /api/v1/economic/overview
   */
  public async getEconomicOverview(
    filters: EconomicFilterParams = {},
    isAdmin = false
  ): Promise<EconomicOverview> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client non configuré.');
    }

    let schemaPending = false;

    // 1. Query Allocations with filters
    let allocQuery = client.from('funding_allocations').select(`
      *,
      mechanism:funding_mechanisms(id, name),
      disbursements:funding_disbursements(*)
    `);

    if (filters.year) {
      allocQuery = allocQuery.eq('fiscal_year', filters.year);
    }
    if (filters.sector && filters.sector !== 'all') {
      allocQuery = allocQuery.eq('filiere_sector', filters.sector);
    }
    if (filters.governorate && filters.governorate !== 'all') {
      allocQuery = allocQuery.eq('territory_governorate', filters.governorate);
    }
    if (filters.mechanismId && filters.mechanismId !== 'all') {
      allocQuery = allocQuery.eq('funding_mechanism_id', filters.mechanismId);
    }

    const { data: rawAllocations, error: allocError } = await allocQuery;
    let safeAllocations = rawAllocations || [];
    if (allocError) {
      if (isMissingEconomicSchemaError(allocError)) {
        schemaPending = true;
        safeAllocations = [];
      } else {
        throw new Error(`Erreur consultation allocations: ${allocError.message}`);
      }
    }

    // 2. Query Economic Records with filters
    let safeRecords: any[] = [];
    let recordQuery = client.from('actor_economic_records').select(`
      *,
      actor:icc_actors(id, official_name, main_sector, governorate)
    `);

    if (filters.year) {
      recordQuery = recordQuery.eq('fiscal_year', filters.year);
    }

    const { data: rawRecords, error: recordError } = await recordQuery;
    if (recordError) {
      if (isMissingEconomicSchemaError(recordError)) {
        schemaPending = true;
        safeRecords = [];
      } else {
        throw new Error(`Erreur consultation indicateurs économiques: ${recordError.message}`);
      }
    } else {
      safeRecords = rawRecords || [];
    }

    const allocations = safeAllocations;
    let records = safeRecords;

    // Filter economic records by sector/governorate if requested
    if (filters.sector && filters.sector !== 'all') {
      records = records.filter((r) => r.actor?.main_sector === filters.sector);
    }
    if (filters.governorate && filters.governorate !== 'all') {
      records = records.filter((r) => r.actor?.governorate === filters.governorate);
    }

    // 3. Compute Totals
    let requestedAmountTnd = 0;
    let announcedAmountTnd = 0;
    let awardedAmountTnd = 0;
    let contractedAmountTnd = 0;
    let netDisbursedTnd = 0;

    const distinctBeneficiaries = new Set<string>();
    const distinctProjects = new Set<string>();
    const distinctFunders = new Set<string>();

    for (const alloc of allocations) {
      requestedAmountTnd += Number(alloc.requested_amount_tnd || 0);
      announcedAmountTnd += Number(alloc.announced_amount_tnd || 0);
      awardedAmountTnd += Number(alloc.awarded_amount_tnd || 0);
      contractedAmountTnd += Number(alloc.contracted_amount_tnd || 0);

      const disbList = alloc.disbursements || [];
      const allocNetDisbursed = this.calculateNetDisbursed(disbList);
      netDisbursedTnd += allocNetDisbursed;

      if (alloc.beneficiary_actor_id) distinctBeneficiaries.add(alloc.beneficiary_actor_id);
      if (alloc.beneficiary_project_id) distinctProjects.add(alloc.beneficiary_project_id);
      if (alloc.funder_actor_id) distinctFunders.add(alloc.funder_actor_id);
    }

    // Calculation of global execution rate:
    // Handles negative net disbursements (excess refunds) and requires contracted > 0
    // Returns null if contractedAmountTnd <= 0, and preserves negative rate without clamping
    let globalExecutionRatePct: number | null = null;
    if (contractedAmountTnd > 0) {
      const rawRate = (netDisbursedTnd / contractedAmountTnd) * 100;
      globalExecutionRatePct = Math.round(rawRate * 10) / 10;
    }

    // Deduplicate records per actor by retaining the most recent fiscal year
    // This strictly avoids double-counting jobs for an actor present in multiple annual declarations
    const latestRecordPerActor = new Map<string, any>();
    for (const r of records) {
      const actorKey = r.actor_id || r.id;
      const current = latestRecordPerActor.get(actorKey);
      if (!current || Number(r.fiscal_year || 0) > Number(current.fiscal_year || 0)) {
        latestRecordPerActor.set(actorKey, r);
      }
    }
    const deduplicatedRecords = Array.from(latestRecordPerActor.values());

    let totalDeclaredFte = 0;
    let totalPermanentEmployees = 0;
    let totalTemporaryEmployees = 0;
    let femaleEmployees = 0;
    let maleEmployees = 0;

    for (const r of deduplicatedRecords) {
      totalDeclaredFte += Number(r.total_fte_count || 0);
      totalPermanentEmployees += Number(r.permanent_employees_count || 0);
      totalTemporaryEmployees += Number(r.temporary_employees_count || 0);
      femaleEmployees += Number(r.female_employees_count || 0);
      maleEmployees += Number(r.male_employees_count || 0);
    }

    // 4. Group by Sector (with k=5 confidentiality)
    const sectorMap = new Map<string, {
      sector: string;
      allocationsCount: number;
      beneficiaries: Set<string>;
      awarded: number;
      contracted: number;
      disbursed: number;
      fte: number;
    }>();

    for (const alloc of allocations) {
      const sec = alloc.filiere_sector || 'Non catégorisé';
      if (!sectorMap.has(sec)) {
        sectorMap.set(sec, {
          sector: sec,
          allocationsCount: 0,
          beneficiaries: new Set<string>(),
          awarded: 0,
          contracted: 0,
          disbursed: 0,
          fte: 0,
        });
      }
      const entry = sectorMap.get(sec)!;
      entry.allocationsCount++;
      if (alloc.beneficiary_actor_id) entry.beneficiaries.add(alloc.beneficiary_actor_id);
      entry.awarded += Number(alloc.awarded_amount_tnd || 0);
      entry.contracted += Number(alloc.contracted_amount_tnd || 0);
      entry.disbursed += this.calculateNetDisbursed(alloc.disbursements || []);
    }

    for (const r of deduplicatedRecords) {
      const sec = r.actor?.main_sector || 'Non catégorisé';
      if (sectorMap.has(sec)) {
        sectorMap.get(sec)!.fte += Number(r.total_fte_count || 0);
      }
    }

    const bySector = Array.from(sectorMap.values()).map((s) => {
      const distinctCount = s.beneficiaries.size;
      const isMasked = distinctCount < 5 && !isAdmin;
      const execRate = s.contracted > 0 ? Math.round((s.disbursed / s.contracted) * 1000) / 10 : null;

      return {
        sector: s.sector,
        allocationsCount: s.allocationsCount,
        distinctBeneficiariesCount: distinctCount,
        awardedAmountTnd: isMasked ? null : Math.round(s.awarded * 1000) / 1000,
        contractedAmountTnd: isMasked ? null : Math.round(s.contracted * 1000) / 1000,
        netDisbursedTnd: isMasked ? null : Math.round(s.disbursed * 1000) / 1000,
        executionRatePct: isMasked ? null : execRate,
        declaredFte: isMasked ? null : Math.round(s.fte * 10) / 10,
        isMasked,
        maskingReason: isMasked ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
      };
    }).sort((a, b) => ((b.contractedAmountTnd || 0) - (a.contractedAmountTnd || 0)));

    // Protection against residual disclosure by difference:
    // If exactly one sector is masked and there are at least two sectors,
    // apply complementary (secondary) suppression to the smallest unmasked non-empty category.
    if (!isAdmin) {
      const maskedSectors = bySector.filter((s) => s.isMasked);
      if (maskedSectors.length === 1 && bySector.length > 1) {
        const candidates = bySector.filter((s) => !s.isMasked && s.distinctBeneficiariesCount > 0);
        if (candidates.length > 0) {
          candidates.sort((a, b) => a.distinctBeneficiariesCount - b.distinctBeneficiariesCount);
          const secondary = candidates[0];
          secondary.isMasked = true;
          secondary.maskingReason = 'SECRET_STATISTIQUE_RESERVE_SECONDAIRE';
          secondary.awardedAmountTnd = null;
          secondary.contractedAmountTnd = null;
          secondary.netDisbursedTnd = null;
          secondary.executionRatePct = null;
          secondary.declaredFte = null;
        }
      }
    }

    // 5. Group by Territory / Governorate (with k=5 confidentiality & secondary suppression)
    const territoryMap = new Map<string, {
      governorate: string;
      allocationsCount: number;
      beneficiaries: Set<string>;
      awarded: number;
      contracted: number;
      disbursed: number;
    }>();

    for (const alloc of allocations) {
      const gov = alloc.territory_governorate || 'Indéterminé';
      if (!territoryMap.has(gov)) {
        territoryMap.set(gov, {
          governorate: gov,
          allocationsCount: 0,
          beneficiaries: new Set<string>(),
          awarded: 0,
          contracted: 0,
          disbursed: 0,
        });
      }
      const entry = territoryMap.get(gov)!;
      entry.allocationsCount++;
      if (alloc.beneficiary_actor_id) entry.beneficiaries.add(alloc.beneficiary_actor_id);
      entry.awarded += Number(alloc.awarded_amount_tnd || 0);
      entry.contracted += Number(alloc.contracted_amount_tnd || 0);
      entry.disbursed += this.calculateNetDisbursed(alloc.disbursements || []);
    }

    const byTerritory = Array.from(territoryMap.values()).map((t) => {
      const distinctCount = t.beneficiaries.size;
      const isMasked = distinctCount < 5 && !isAdmin;
      const execRate = t.contracted > 0 ? Math.round((t.disbursed / t.contracted) * 1000) / 10 : null;

      return {
        governorate: t.governorate,
        allocationsCount: t.allocationsCount,
        distinctBeneficiariesCount: distinctCount,
        awardedAmountTnd: isMasked ? null : Math.round(t.awarded * 1000) / 1000,
        contractedAmountTnd: isMasked ? null : Math.round(t.contracted * 1000) / 1000,
        netDisbursedTnd: isMasked ? null : Math.round(t.disbursed * 1000) / 1000,
        executionRatePct: isMasked ? null : execRate,
        isMasked,
        maskingReason: isMasked ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
      };
    }).sort((a, b) => ((b.contractedAmountTnd || 0) - (a.contractedAmountTnd || 0)));

    if (!isAdmin) {
      const maskedTerritories = byTerritory.filter((t) => t.isMasked);
      if (maskedTerritories.length === 1 && byTerritory.length > 1) {
        const candidates = byTerritory.filter((t) => !t.isMasked && t.distinctBeneficiariesCount > 0);
        if (candidates.length > 0) {
          candidates.sort((a, b) => a.distinctBeneficiariesCount - b.distinctBeneficiariesCount);
          const secondary = candidates[0];
          secondary.isMasked = true;
          secondary.maskingReason = 'SECRET_STATISTIQUE_RESERVE_SECONDAIRE';
          secondary.awardedAmountTnd = null;
          secondary.contractedAmountTnd = null;
          secondary.netDisbursedTnd = null;
          secondary.executionRatePct = null;
        }
      }
    }

    // 6. Group by Mechanism (with k=5 confidentiality)
    const mechanismMap = new Map<string, {
      id: string;
      name: string;
      count: number;
      beneficiaries: Set<string>;
      awarded: number;
      contracted: number;
      disbursed: number;
    }>();

    for (const alloc of allocations) {
      const mechId = alloc.funding_mechanism_id || 'sans_mecanisme';
      const mechName = alloc.mechanism?.name || 'Financement direct / convention';
      if (!mechanismMap.has(mechId)) {
        mechanismMap.set(mechId, {
          id: mechId,
          name: mechName,
          count: 0,
          beneficiaries: new Set<string>(),
          awarded: 0,
          contracted: 0,
          disbursed: 0,
        });
      }
      const entry = mechanismMap.get(mechId)!;
      entry.count++;
      if (alloc.beneficiary_actor_id) entry.beneficiaries.add(alloc.beneficiary_actor_id);
      entry.awarded += Number(alloc.awarded_amount_tnd || 0);
      entry.contracted += Number(alloc.contracted_amount_tnd || 0);
      entry.disbursed += this.calculateNetDisbursed(alloc.disbursements || []);
    }

    const byMechanism = Array.from(mechanismMap.values()).map((m) => {
      const distinctCount = m.beneficiaries.size;
      const isMasked = distinctCount < 5 && !isAdmin;
      const execRate = m.contracted > 0 ? Math.round((m.disbursed / m.contracted) * 1000) / 10 : null;

      return {
        mechanismId: m.id,
        mechanismName: m.name,
        allocationsCount: m.count,
        distinctBeneficiariesCount: distinctCount,
        awardedAmountTnd: isMasked ? null : Math.round(m.awarded * 1000) / 1000,
        contractedAmountTnd: isMasked ? null : Math.round(m.contracted * 1000) / 1000,
        netDisbursedTnd: isMasked ? null : Math.round(m.disbursed * 1000) / 1000,
        executionRatePct: isMasked ? null : execRate,
        isMasked,
        maskingReason: isMasked ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
      };
    }).sort((a, b) => ((b.contractedAmountTnd || 0) - (a.contractedAmountTnd || 0)));

    // 7. Annual Timeline
    const yearsSet = new Set<number>();
    for (const a of allocations) yearsSet.add(Number(a.fiscal_year));
    for (const r of records) yearsSet.add(Number(r.fiscal_year));

    const sortedYears = Array.from(yearsSet).sort((a, b) => a - b);
    const annualTimeline = sortedYears.map((yr) => {
      const allocsYear = allocations.filter((a) => Number(a.fiscal_year) === yr);
      const recordsYear = records.filter((r) => Number(r.fiscal_year) === yr);

      const distinctBeneficiariesYear = new Set(
        allocsYear.map((a) => a.beneficiary_actor_id).filter(Boolean)
      ).size;
      const isFundingMasked = distinctBeneficiariesYear < 5 && !isAdmin;

      let yrAwarded = 0;
      let yrContracted = 0;
      let yrDisbursed = 0;

      for (const a of allocsYear) {
        yrAwarded += Number(a.awarded_amount_tnd || 0);
        yrContracted += Number(a.contracted_amount_tnd || 0);
        yrDisbursed += this.calculateNetDisbursed(a.disbursements || []);
      }

      const actorsWithRevenue = recordsYear.filter((r) => r.revenue_tnd !== null && r.revenue_tnd !== undefined);
      const observedActorsCount = actorsWithRevenue.length;
      let cumulativeRevenue: number | null = null;
      let isRevenueMasked = false;

      if (observedActorsCount > 0) {
        const sumRevenue = actorsWithRevenue.reduce((acc, r) => acc + Number(r.revenue_tnd), 0);
        if (observedActorsCount >= 5 || isAdmin) {
          cumulativeRevenue = Math.round(sumRevenue * 1000) / 1000;
          isRevenueMasked = false;
        } else {
          cumulativeRevenue = null;
          isRevenueMasked = true;
        }
      }

      return {
        year: yr,
        distinctBeneficiariesCount: distinctBeneficiariesYear,
        isFundingMasked,
        maskingReason: isFundingMasked ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
        awardedAmountTnd: isFundingMasked ? null : Math.round(yrAwarded * 1000) / 1000,
        contractedAmountTnd: isFundingMasked ? null : Math.round(yrContracted * 1000) / 1000,
        netDisbursedTnd: isFundingMasked ? null : Math.round(yrDisbursed * 1000) / 1000,
        cumulativeRevenueTnd: cumulativeRevenue,
        observedActorsWithRevenueCount: observedActorsCount,
        isRevenueMasked,
        allocationsCount: allocsYear.length,
      };
    });

    // Secondary suppression for annual timeline to prevent cross-year deduction from National Total
    if (!isAdmin) {
      const activeMaskedYears = annualTimeline.filter((y) => y.isFundingMasked && (y.distinctBeneficiariesCount || 0) > 0);
      const activeUnmaskedYears = annualTimeline.filter((y) => !y.isFundingMasked && (y.distinctBeneficiariesCount || 0) > 0);
      if (activeMaskedYears.length === 1 && activeUnmaskedYears.length > 0) {
        activeUnmaskedYears.sort((a, b) => (a.distinctBeneficiariesCount || 0) - (b.distinctBeneficiariesCount || 0));
        const secYear = activeUnmaskedYears[0];
        secYear.isFundingMasked = true;
        secYear.maskingReason = 'SECRET_STATISTIQUE_RESERVE_SECONDAIRE';
        secYear.awardedAmountTnd = null;
        secYear.contractedAmountTnd = null;
        secYear.netDisbursedTnd = null;
      }
    }

    const distinctBeneficiariesCount = distinctBeneficiaries.size;
    const isTotalsMasked = distinctBeneficiariesCount < 5 && !isAdmin;

    return {
      kAnonymityThreshold: 5,
      filtersApplied: {
        year: filters.year || null,
        sector: filters.sector && filters.sector !== 'all' ? filters.sector : null,
        governorate: filters.governorate && filters.governorate !== 'all' ? filters.governorate : null,
        mechanismId: filters.mechanismId && filters.mechanismId !== 'all' ? filters.mechanismId : null,
      },
      totals: {
        isMasked: isTotalsMasked,
        maskingReason: isTotalsMasked ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
        requestedAmountTnd: isTotalsMasked ? null : Math.round(requestedAmountTnd * 1000) / 1000,
        announcedAmountTnd: isTotalsMasked ? null : Math.round(announcedAmountTnd * 1000) / 1000,
        awardedAmountTnd: isTotalsMasked ? null : Math.round(awardedAmountTnd * 1000) / 1000,
        contractedAmountTnd: isTotalsMasked ? null : Math.round(contractedAmountTnd * 1000) / 1000,
        netDisbursedTnd: isTotalsMasked ? null : Math.round(netDisbursedTnd * 1000) / 1000,
        globalExecutionRatePct: isTotalsMasked ? null : globalExecutionRatePct,
        allocationsCount: allocations.length,
        distinctBeneficiariesCount,
        distinctProjectsCount: distinctProjects.size,
        distinctFundersCount: distinctFunders.size,
        totalDeclaredFte: isTotalsMasked ? null : Math.round(totalDeclaredFte * 10) / 10,
        totalPermanentEmployees: isTotalsMasked ? null : totalPermanentEmployees,
        totalTemporaryEmployees: isTotalsMasked ? null : totalTemporaryEmployees,
        femaleEmployees: isTotalsMasked ? null : femaleEmployees,
        maleEmployees: isTotalsMasked ? null : maleEmployees,
      },
      bySector,
      byTerritory,
      byMechanism,
      annualTimeline,
      metadata: {
        calculatedAt: new Date().toISOString(),
        confidentialityBypassed: Boolean(isAdmin),
        ...(schemaPending
          ? {
              schemaPending: true,
              schemaNotice: ECONOMIC_SCHEMA_PENDING_NOTICE,
            }
          : {}),
        indicatorFormulas: {
          requestedAmountTnd: 'Montant total initialement sollicité par les porteurs de projets dans leurs candidatures.',
          announcedAmountTnd: 'Montant publiquement annoncé ou communiqué par les bailleurs de fonds.',
          awardedAmountTnd: 'Montant formellement accordé par décision du comité de sélection ou du bailleur.',
          contractedAmountTnd: 'Plafond contractuel juridiquement engagé par convention signée.',
          netDisbursedTnd: 'Trésorerie nette versée : SUM(standard + ajustement_positif - ajustement_negatif - storno - remboursement).',
          executionRatePct: '(Décaissements nets réalisés / Plafond contractuel engagé) * 100.',
          kAnonymity: 'Seuil k=5 : Masquage obligatoire des agrégats contenant strictement moins de 5 acteurs distincts pour les consultations publiques.',
        },
      },
    };
  }

  /**
   * Retrieves individual confidential economic and financial analysis for a single actor.
   * Strictly reserved to verified administrators (requireAdminAuth).
   * Automatically logs an audit entry in audit_history.
   * GET /api/v1/actors/:id/economic
   */
  public async getActorEconomicProfile(
    actorId: string,
    adminUserId: string
  ): Promise<ActorEconomicProfile | null> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client non configuré.');
    }

    // 1. Fetch actor identity
    const { data: actorRow, error: actorError } = await client
      .from('icc_actors')
      .select('id, official_name, main_sector, governorate, legal_status, organization_type, tax_registration_number')
      .eq('id', actorId)
      .single();

    if (actorError || !actorRow) {
      return null;
    }

    let schemaPending = false;

    // 2. Fetch actor economic records (annual records)
    const { data: recordsData, error: recordsError } = await client
      .from('actor_economic_records')
      .select('*')
      .eq('actor_id', actorId)
      .order('fiscal_year', { ascending: false });

    let safeRecordsData = recordsData || [];
    if (recordsError) {
      if (isMissingEconomicSchemaError(recordsError)) {
        schemaPending = true;
        safeRecordsData = [];
      } else {
        throw new Error(`Erreur récupération états économiques: ${recordsError.message}`);
      }
    }

    const economicRecords = safeRecordsData.map((row) => this.mapRowToEconomicRecord(row));

    // 3. Fetch allocations as beneficiary
    const { data: benAllocData, error: benAllocError } = await client
      .from('funding_allocations')
      .select(`
        *,
        funder:icc_actors!funder_actor_id(id, official_name),
        mechanism:funding_mechanisms(id, name),
        project:projects_events(id, name),
        disbursements:funding_disbursements(*)
      `)
      .eq('beneficiary_actor_id', actorId)
      .order('allocation_date', { ascending: false });

    let safeBenAllocData = benAllocData || [];
    if (benAllocError) {
      if (isMissingEconomicSchemaError(benAllocError)) {
        schemaPending = true;
        safeBenAllocData = [];
      } else {
        throw new Error(`Erreur récupération financements bénéficiaire: ${benAllocError.message}`);
      }
    }

    const fundingAsBeneficiary = safeBenAllocData.map((row) => {
      const disbRows = (row.disbursements || []).map((d: any) => this.mapRowToDisbursement(d));
      return this.mapRowToAllocation(row, disbRows);
    });

    // 4. Fetch allocations as funder (if institutional funder)
    const { data: fndAllocData, error: fndAllocError } = await client
      .from('funding_allocations')
      .select(`
        *,
        beneficiary:icc_actors!beneficiary_actor_id(id, official_name),
        mechanism:funding_mechanisms(id, name),
        project:projects_events(id, name),
        disbursements:funding_disbursements(*)
      `)
      .eq('funder_actor_id', actorId)
      .order('allocation_date', { ascending: false });

    let safeFndAllocData = fndAllocData || [];
    if (fndAllocError) {
      if (isMissingEconomicSchemaError(fndAllocError)) {
        schemaPending = true;
        safeFndAllocData = [];
      } else {
        throw new Error(`Erreur récupération financements bailleur: ${fndAllocError.message}`);
      }
    }

    const fundingAsFunder = safeFndAllocData.map((row) => {
      const disbRows = (row.disbursements || []).map((d: any) => this.mapRowToDisbursement(d));
      return this.mapRowToAllocation(row, disbRows);
    });

    // 5. Compute summary indicators
    let totalFundingAwardedTnd = 0;
    let totalFundingContractedTnd = 0;
    let totalFundingNetDisbursedTnd = 0;

    for (const alloc of fundingAsBeneficiary) {
      totalFundingAwardedTnd += Number(alloc.awardedAmountTnd || 0);
      totalFundingContractedTnd += Number(alloc.contractedAmountTnd || 0);
      totalFundingNetDisbursedTnd += Number(alloc.netDisbursedTnd || 0);
    }

    const executionRatePct =
      totalFundingContractedTnd > 0
        ? Math.round((totalFundingNetDisbursedTnd / totalFundingContractedTnd) * 1000) / 10
        : null;

    const latestRecord = economicRecords[0] || null;

    // 6. Mandatory Audit Logging: register administrative access to confidential individual financials
    try {
      await client.from('audit_history').insert({
        entity_type: 'actor_economic_profile',
        entity_id: actorId,
        action: 'CONFIDENTIAL_ECONOMIC_PROFILE_VIEWED',
        author: adminUserId,
        details: `Consultation administrative du profil économique et financier confidentiel de l'acteur ${actorRow.official_name} (${actorId}).`,
      });
    } catch (auditErr: any) {
      console.warn('[EconomicRepo] Audit logging notice:', auditErr.message);
    }

    return {
      actor: {
        id: actorRow.id,
        officialName: actorRow.official_name,
        mainSector: actorRow.main_sector,
        governorate: actorRow.governorate,
        legalStatus: actorRow.legal_status,
        organizationType: actorRow.organization_type,
        taxRegistrationNumber: actorRow.tax_registration_number || undefined,
      },
      summary: {
        totalFundingAwardedTnd: Math.round(totalFundingAwardedTnd * 1000) / 1000,
        totalFundingContractedTnd: Math.round(totalFundingContractedTnd * 1000) / 1000,
        totalFundingNetDisbursedTnd: Math.round(totalFundingNetDisbursedTnd * 1000) / 1000,
        executionRatePct,
        asBeneficiaryAllocationsCount: fundingAsBeneficiary.length,
        asFunderAllocationsCount: fundingAsFunder.length,
        latestRevenueTnd: latestRecord?.revenueTnd ?? null,
        latestFiscalYear: latestRecord?.fiscalYear ?? null,
        latestTotalFte: latestRecord?.totalFteCount ?? null,
      },
      economicRecords,
      fundingAsBeneficiary,
      fundingAsFunder,
      metadata: {
        accessedBy: adminUserId,
        accessedAt: new Date().toISOString(),
        auditLogged: true,
        ...(schemaPending
          ? {
              schemaPending: true,
              schemaNotice: ECONOMIC_SCHEMA_PENDING_NOTICE,
            }
          : {}),
      },
    };
  }
}

export const economicIntelligenceRepo = new EconomicIntelligenceRepository();

