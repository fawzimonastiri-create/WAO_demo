/**
 * Express REST API Routes for ICC Mapping Intelligence
 * API Version: v1
 * Provides endpoints for health, actors, spatial search, audit, and IndexedDB-to-Supabase migration.
 * Security: Action 09 — Strict Server-Side Authentication & Authorization Middleware.
 */

import { Router, Request, Response } from 'express';
import { supabaseManager } from '../supabaseClient';
import { centralActorRepo } from '../repositories/centralActorRepository';
import { economicIntelligenceRepo } from '../repositories/economicIntelligenceRepository';
import { requireAdminAuth, requireNominativeAdminAuth, optionalAdminAuth } from '../middleware/auth';
import { ICCActor, DisbursementInput, DisbursementEntryType } from '../../src/models/types';
import { agentRouter } from './agentRoutes';
import { strategyRouter } from './strategyRoutes';
import { webWatchRouter } from './webWatchRoutes';
import { importEnrichmentRouter } from '../services/importEnrichmentService';
import { openBudgetRouter } from './openBudgetRoutes';
import { geocodeRouter } from './geocodeRoutes';
import { computeLocalEconomicOverview } from '../services/localEconomicFallback';

export const apiRouter = Router();

// Mount Value Chain & Synergies AI Agent routes
apiRouter.use('/agent/value-chain', agentRouter);
// Mount National Strategic Reference & GAR routes
apiRouter.use('/strategy', strategyRouter);
// Mount Economic Web Watch & Cross-Pillar Feeding routes
apiRouter.use('/web-watch', webWatchRouter);
// Mount Smart Excel/CSV Import Cross-Enrichment routes
apiRouter.use('/import', importEnrichmentRouter);
// Mount Open Budget Tunisia Ingestion & Analytics routes
apiRouter.use('/open-budget', openBudgetRouter);
// Mount Keyless OpenStreetMap Nominatim Geocoding Proxy
apiRouter.use('/geocode', geocodeRouter);

/**
 * GET /api/v1/health
 * Public health check: Distinguishes backend operational status and Supabase connection state.
 */
apiRouter.get('/health', async (req: Request, res: Response) => {
  try {
    const supabaseTest = await supabaseManager.testConnection();

    const responsePayload = {
      status: 'ok',
      serverTime: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
      version: '0.2.0',
      supabase: {
        configured: supabaseTest.configured,
        status: supabaseTest.status,
        message: supabaseTest.message,
        errorDetails: supabaseTest.errorDetails,
        latencyMs: supabaseTest.latencyMs,
        projectUrl: supabaseTest.projectUrl,
        actorCount: supabaseTest.actorCount,
      },
      capabilities: [
        'indexeddb_offline_fallback',
        'supabase_postgresql',
        'postgis_spatial',
        'batch_migration',
        'jwt_and_admin_key_rbac',
      ],
    };

    res.json(responsePayload);
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      serverTime: new Date().toISOString(),
      message: 'Erreur inattendue lors de la vérification de santé backend',
      error: err.message,
    });
  }
});

/**
 * GET /api/v1/actors
 * Public read route with optional admin privileges.
 * Public users ONLY receive actors with validation_status = 'Validé'.
 * Administrators with verified credentials can inspect any status.
 */
apiRouter.get('/actors', optionalAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée. L\'application fonctionne sur IndexedDB local.',
    });
  }

  try {
    const { governorate, sector, status, search, limit, offset } = req.query;
    const isAdmin = Boolean(req.isAdmin);

    const result = await centralActorRepo.getActors({
      governorate: governorate ? String(governorate) : undefined,
      mainSector: sector ? String(sector) : undefined,
      validationStatus: status ? String(status) : undefined,
      search: search ? String(search) : undefined,
      limit: limit ? parseInt(String(limit), 10) : 50,
      offset: offset ? parseInt(String(offset), 10) : 0,
      isAdmin,
    });

    res.json({
      success: true,
      total: result.total,
      count: result.actors.length,
      data: result.actors,
    });
  } catch (err: any) {
    console.error('[API /actors] Error:', err.message);
    res.status(500).json({
      error: 'FETCH_ACTORS_FAILED',
      message: err.message,
    });
  }
});

/**
 * GET /api/v1/actors/:id
 * Public read route with optional admin privileges.
 * Returns 404 for unvalidated actors unless caller is a verified administrator.
 */
apiRouter.get('/actors/:id', optionalAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée.',
    });
  }

  const { id } = req.params;
  const isAdmin = Boolean(req.isAdmin);

  try {
    const actor = await centralActorRepo.getActorById(id, isAdmin);
    if (!actor) {
      return res.status(404).json({
        error: 'ACTOR_NOT_FOUND',
        message: `Acteur introuvable avec l'identifiant ${id}`,
      });
    }

    res.json({
      success: true,
      data: actor,
    });
  } catch (err: any) {
    console.error(`[API GET /actors/${id}] Error:`, err.message);
    res.status(500).json({
      error: 'FETCH_ACTOR_FAILED',
      message: err.message,
    });
  }
});

/**
 * POST /api/v1/actors
 * Protected Route: Requires verified administrator authorization.
 * Validates and creates a new actor in the central database.
 */
apiRouter.post('/actors', requireAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée. Veuillez enregistrer la fiche localement.',
    });
  }

  try {
    const body: Partial<ICCActor> = req.body;

    // Validate required fields
    if (!body.officialName || typeof body.officialName !== 'string' || !body.officialName.trim()) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Le nom officiel de l\'acteur est obligatoire.' });
    }
    if (!body.mainSector) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Le secteur ICC principal est obligatoire.' });
    }
    if (!body.governorate) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Le gouvernorat est obligatoire.' });
    }

    // Author identity strictly from verified credentials (never trust client x-author header)
    const author = req.user?.email || req.user?.id || 'Administrateur ICC';

    const created = await centralActorRepo.createActor(body, author);
    res.status(201).json({
      success: true,
      data: created,
    });
  } catch (err: any) {
    console.error('[API POST /actors] Error:', err.message);
    res.status(500).json({
      error: 'CREATE_ACTOR_FAILED',
      message: err.message,
    });
  }
});

/**
 * PUT /api/v1/actors/:id
 * Protected Route: Requires verified administrator authorization.
 * Updates an actor in the central database with audit tracking.
 */
apiRouter.put('/actors/:id', requireAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée.',
    });
  }

  const { id } = req.params;
  try {
    const updates: Partial<ICCActor> = req.body;
    const author = req.user?.email || req.user?.id || 'Administrateur ICC';
    const reason = (req.headers['x-reason'] as string) || 'Mise à jour via API d\'administration';

    const updated = await centralActorRepo.updateActor(id, updates, author, reason);
    res.json({
      success: true,
      data: updated,
    });
  } catch (err: any) {
    console.error(`[API PUT /actors/${id}] Error:`, err.message);
    res.status(500).json({
      error: 'UPDATE_ACTOR_FAILED',
      message: err.message,
    });
  }
});

/**
 * DELETE /api/v1/actors/:id
 * Protected Route: Requires verified administrator authorization.
 * Deletes an actor from the central database with immutable audit log.
 */
apiRouter.delete('/actors/:id', requireAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée.',
    });
  }

  const { id } = req.params;
  try {
    const author = req.user?.email || req.user?.id || 'Administrateur ICC';
    const reason = (req.headers['x-reason'] as string) || 'Suppression via API d\'administration';

    const deleted = await centralActorRepo.deleteActor(id, author, reason);
    if (!deleted) {
      return res.status(404).json({
        error: 'ACTOR_NOT_FOUND',
        message: `Acteur introuvable avec l'identifiant ${id}`,
      });
    }

    res.json({
      success: true,
      message: `Acteur ${id} supprimé avec succès`,
    });
  } catch (err: any) {
    console.error(`[API DELETE /actors/${id}] Error:`, err.message);
    res.status(500).json({
      error: 'DELETE_ACTOR_FAILED',
      message: err.message,
    });
  }
});

/**
 * GET /api/v1/spatial/actors
 * Public spatial query with optional admin privileges.
 * Public users ONLY receive actors with validation_status = 'Validé'.
 */
apiRouter.get('/spatial/actors', optionalAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée.',
    });
  }

  try {
    const { lat, lng, radiusKm, governorate } = req.query;
    const isAdmin = Boolean(req.isAdmin);

    const actors = await centralActorRepo.getSpatialActors({
      lat: lat ? parseFloat(String(lat)) : undefined,
      lng: lng ? parseFloat(String(lng)) : undefined,
      radiusKm: radiusKm ? parseFloat(String(radiusKm)) : undefined,
      governorate: governorate ? String(governorate) : undefined,
      isAdmin,
    });

    res.json({
      success: true,
      count: actors.length,
      data: actors,
    });
  } catch (err: any) {
    console.error('[API /spatial/actors] Error:', err.message);
    res.status(500).json({
      error: 'SPATIAL_QUERY_FAILED',
      message: err.message,
    });
  }
});

/**
 * GET /api/v1/audit/duplicates
 * Protected Route: Requires verified administrator authorization.
 * Identifies duplicate suspect pairs across the central database.
 */
apiRouter.get('/audit/duplicates', requireAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée.',
    });
  }

  try {
    const duplicates = await centralActorRepo.findDuplicates();
    res.json({
      success: true,
      count: duplicates.length,
      data: duplicates,
    });
  } catch (err: any) {
    console.error('[API /audit/duplicates] Error:', err.message);
    res.status(500).json({
      error: 'DUPLICATE_SCAN_FAILED',
      message: err.message,
    });
  }
});

/**
 * POST /api/v1/migration/upload
 * Protected Route: Requires verified administrator authorization.
 * Batch migration from client-side IndexedDB to Supabase PostgreSQL.
 * Preserves original UUIDs, checks for duplicates, and produces a complete audit log.
 */
apiRouter.post('/migration/upload', requireAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Impossible d\'exécuter la migration : connexion Supabase non configurée.',
    });
  }

  const client = supabaseManager.getClient();
  if (!client) {
    return res.status(500).json({
      error: 'CLIENT_INITIALIZATION_ERROR',
      message: 'Erreur d\'initialisation du client Supabase.',
    });
  }

  try {
    const { actors = [], options = {} } = req.body;
    if (!Array.isArray(actors) || actors.length === 0) {
      return res.status(400).json({
        error: 'EMPTY_PAYLOAD',
        message: 'Aucun enregistrement fourni pour la migration.',
      });
    }

    const author = req.user?.email || req.user?.id || 'Administrateur Migration';
    let migratedCount = 0;
    let skippedDuplicates = 0;
    let rejectedErrors = 0;
    const details: any[] = [];

    // Pre-fetch existing IDs and tax registration numbers to avoid duplicates
    const { data: existingRows } = await client
      .from('icc_actors')
      .select('id, official_name, tax_registration_number');

    const existingIdSet = new Set((existingRows || []).map((r: any) => r.id));
    const existingTaxSet = new Set(
      (existingRows || [])
        .filter((r: any) => r.tax_registration_number)
        .map((r: any) => r.tax_registration_number.trim().toLowerCase())
    );
    const existingNameSet = new Set(
      (existingRows || []).map((r: any) =>
        r.official_name.toLowerCase().replace(/[^a-z0-9]/g, '')
      )
    );

    for (const actor of actors) {
      try {
        const normName = (actor.officialName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const taxNum = (actor.taxRegistrationNumber || '').trim().toLowerCase();

        // Check if duplicate exists
        if (existingIdSet.has(actor.id)) {
          skippedDuplicates++;
          details.push({
            id: actor.id,
            name: actor.officialName,
            status: 'skipped',
            reason: 'Identifiant UUID déjà présent dans la base centrale',
          });
          continue;
        }

        if (taxNum && existingTaxSet.has(taxNum)) {
          skippedDuplicates++;
          details.push({
            id: actor.id,
            name: actor.officialName,
            status: 'skipped',
            reason: `Matricule fiscal / RNE déjà enregistré (${actor.taxRegistrationNumber})`,
          });
          continue;
        }

        if (normName && existingNameSet.has(normName) && !options.forceDuplicateNames) {
          skippedDuplicates++;
          details.push({
            id: actor.id,
            name: actor.officialName,
            status: 'skipped',
            reason: 'Acteur portant la même dénomination déjà présent',
          });
          continue;
        }

        // Insert actor
        const row = centralActorRepo.mapActorToRow(actor);
        const { error: insertErr } = await client.from('icc_actors').insert(row);

        if (insertErr) {
          throw insertErr;
        }

        // Secondary sectors
        if (actor.secondarySectors && actor.secondarySectors.length > 0) {
          const secRows = actor.secondarySectors.map((s: string) => ({
            actor_id: actor.id,
            sector: s,
          }));
          await client.from('actor_secondary_sectors').insert(secRows);
        }

        // Activities
        if (actor.activities && actor.activities.length > 0) {
          const actRows = actor.activities.map((a: string) => ({
            actor_id: actor.id,
            activity_name: a,
          }));
          await client.from('actor_activities').insert(actRows);
        }

        // Tags
        if (actor.tags && actor.tags.length > 0) {
          const tagRows = actor.tags.map((t: string) => ({
            actor_id: actor.id,
            tag: t,
          }));
          await client.from('actor_tags').insert(tagRows);
        }

        // Audit entry
        await client.from('audit_history').insert({
          entity_type: 'actor',
          entity_id: actor.id,
          action: 'import',
          author,
          details: `Migration depuis IndexedDB (Source: ${actor.dataProvenance || 'locale'})`,
          previous_values: null,
        });

        // Add to local sets for in-flight duplicate checks
        existingIdSet.add(actor.id);
        if (taxNum) existingTaxSet.add(taxNum);
        if (normName) existingNameSet.add(normName);

        migratedCount++;
        details.push({
          id: actor.id,
          name: actor.officialName,
          status: 'migrated',
        });
      } catch (itemErr: any) {
        rejectedErrors++;
        details.push({
          id: actor.id,
          name: actor.officialName || 'Inconnu',
          status: 'error',
          reason: itemErr.message || 'Erreur d\'insertion SQL',
        });
      }
    }

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      totalLocal: actors.length,
      migrated: migratedCount,
      skippedDuplicates,
      rejectedErrors,
      details,
    });
  } catch (err: any) {
    console.error('[API /migration/upload] Error:', err.message);
    res.status(500).json({
      error: 'MIGRATION_EXECUTION_FAILED',
      message: err.message,
    });
  }
});

/**
 * UUID validation helper regex
 */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_ENTRY_TYPES: DisbursementEntryType[] = [
  'standard',
  'ajustement_positif',
  'ajustement_negatif',
  'storno_annulation',
  'remboursement_trop_percu',
];

/**
 * POST /api/v1/economic/disbursements
 * Protected Financial Route: Requires verified nominative Supabase JWT (rejects x-admin-key).
 * Enforces atomic execution through PostgreSQL RPC fn_record_disbursement_atomic.
 * Guarantees persistent idempotency via operationId.
 */
apiRouter.post('/economic/disbursements', requireNominativeAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée pour les opérations financières.',
    });
  }

  try {
    const body = req.body || {};

    // 1. Validate operationId (mandatory client-generated UUID for persistent idempotency)
    const operationId = String(body.operationId || req.headers['idempotency-key'] || '').trim();
    if (!operationId || !UUID_REGEX.test(operationId)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'L\'identifiant d\'opération operationId (UUID v4) est obligatoire pour garantir l\'idempotence financière.',
      });
    }

    // 2. Validate allocationId
    const allocationId = String(body.allocationId || '').trim();
    if (!allocationId || !UUID_REGEX.test(allocationId)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'L\'identifiant d\'allocation allocationId (UUID v4) est obligatoire.',
      });
    }

    // 3. Validate entryType
    const entryType = body.entryType as DisbursementEntryType;
    if (!entryType || !VALID_ENTRY_TYPES.includes(entryType)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `Type d'écriture entryType invalide. Valeurs autorisées: ${VALID_ENTRY_TYPES.join(', ')}`,
      });
    }

    // 4. Validate amountTnd (strictly positive number)
    const amountTnd = Number(body.amountTnd);
    if (isNaN(amountTnd) || amountTnd <= 0.000) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Le montant amountTnd doit être un nombre strictement positif en Dinars Tunisiens (3 décimales max).',
      });
    }

    // 5. Validate disbursementDate (YYYY-MM-DD)
    const disbursementDate = String(body.disbursementDate || '').trim();
    if (!disbursementDate || !/^\d{4}-\d{2}-\d{2}$/.test(disbursementDate)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'La date d\'effet disbursementDate est obligatoire au format AAAA-MM-JJ.',
      });
    }

    // 6. Validate documentReference
    const documentReference = String(body.documentReference || '').trim();
    if (!documentReference) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'La référence documentaire / bancaire documentReference est obligatoire.',
      });
    }

    // 7. Validate corrective parameters if entryType is not 'standard'
    let reversalOfId: string | null = null;
    let correctionReason: string | null = null;

    if (entryType !== 'standard') {
      reversalOfId = body.reversalOfId ? String(body.reversalOfId).trim() : null;
      if (!reversalOfId || !UUID_REGEX.test(reversalOfId)) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Pour les écritures correctives, l\'identifiant de cible reversalOfId (UUID v4) est obligatoire.',
        });
      }

      correctionReason = body.correctionReason ? String(body.correctionReason).trim() : null;
      if (!correctionReason || correctionReason.length < 5) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Pour les écritures correctives, un motif substantiel correctionReason (au moins 5 caractères) est obligatoire.',
        });
      }
    }

    // 8. Enforce verified technical identity: use req.user.id from validated Supabase JWT
    // Client-provided created_by or author fields are strictly ignored
    const createdBy = req.user!.id;

    // 9. Construct typed input
    const input: DisbursementInput = {
      operationId,
      allocationId,
      entryType,
      amountTnd: Math.round(amountTnd * 1000) / 1000,
      disbursementDate,
      documentReference,
      originalCurrency: body.originalCurrency ? String(body.originalCurrency).trim().toUpperCase() : 'TND',
      originalAmount: body.originalAmount !== undefined && body.originalAmount !== null ? Number(body.originalAmount) : null,
      exchangeRate: body.exchangeRate !== undefined && body.exchangeRate !== null ? Number(body.exchangeRate) : 1.000000,
      exchangeRateDate: body.exchangeRateDate ? String(body.exchangeRateDate).trim() : null,
      exchangeRateSource: body.exchangeRateSource ? String(body.exchangeRateSource).trim() : null,
      reversalOfId,
      correctionReason,
      notes: body.notes ? String(body.notes).trim() : null,
      sourceId: body.sourceId && UUID_REGEX.test(String(body.sourceId).trim()) ? String(body.sourceId).trim() : null,
      dataProvenance: body.dataProvenance || 'contributed',
      confidenceLevel: body.confidenceLevel || 'Moyen',
      verificationStatus: body.verificationStatus || 'en_attente',
    };

    // 10. Execute transaction via RPC
    const receipt = await economicIntelligenceRepo.recordDisbursement(input, createdBy);

    // Return 200 for idempotent replay, 201 for fresh creation
    const statusCode = receipt.idempotentReplay ? 200 : 201;
    res.status(statusCode).json({
      success: true,
      data: receipt,
    });
  } catch (err: any) {
    // Map domain exception codes from the PostgreSQL RPC to HTTP status codes
    const domainCode = err.domainCode || '';
    if (domainCode === 'ECONOMIC_SCHEMA_NOT_DEPLOYED') {
      return res.status(503).json({
        error: 'ECONOMIC_SCHEMA_NOT_DEPLOYED',
        message: err.message,
      });
    }

    console.error('[API POST /economic/disbursements] Error:', err.message);

    if (domainCode === 'IDEMPOTENCY_CONFLICT') {
      return res.status(409).json({
        error: 'IDEMPOTENCY_CONFLICT',
        message: err.message,
      });
    }

    if (
      domainCode === 'CONTRACTUAL_CEILING_EXCEEDED' ||
      domainCode === 'NEGATIVE_NET_BALANCE_PROHIBITED' ||
      domainCode === 'STORNO_ALREADY_EXISTS' ||
      domainCode === 'STORNO_AMOUNT_MISMATCH' ||
      domainCode === 'EXCEEDS_TARGET_ACTIVE_AMOUNT' ||
      domainCode === 'CANNOT_CORRECT_NON_POSITIVE_ENTRY' ||
      domainCode === 'ALLOCATION_NOT_APPROVED' ||
      domainCode === 'ALLOCATION_NOT_CONVENTIONED' ||
      domainCode === 'ALLOCATION_DISBURSEMENT_CANCELLED' ||
      domainCode === 'ALLOCATION_ALREADY_SETTLED'
    ) {
      return res.status(422).json({
        error: domainCode,
        message: err.message,
      });
    }

    if (domainCode === 'ALLOCATION_NOT_FOUND' || domainCode === 'TARGET_DISBURSEMENT_NOT_FOUND') {
      return res.status(404).json({
        error: domainCode,
        message: err.message,
      });
    }

    res.status(500).json({
      error: 'TRANSACTION_EXECUTION_FAILED',
      message: err.message || 'Erreur interne lors de l\'exécution de la transaction financière.',
    });
  }
});

/**
 * GET /api/v1/economic/allocations/:id/disbursements
 * Protected Financial Route: Requires verified nominative Supabase JWT (rejects x-admin-key).
 * Retrieves all disbursements rattached to a specific allocation.
 */
apiRouter.get('/economic/allocations/:id/disbursements', requireNominativeAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée.',
    });
  }

  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Identifiant d\'allocation invalide.',
    });
  }

  try {
    const disbursements = await economicIntelligenceRepo.getDisbursementsByAllocation(id);
    res.json({
      success: true,
      count: disbursements.length,
      data: disbursements,
    });
  } catch (err: any) {
    if (err.domainCode === 'ECONOMIC_SCHEMA_NOT_DEPLOYED') {
      return res.status(503).json({
        error: 'ECONOMIC_SCHEMA_NOT_DEPLOYED',
        message: err.message,
      });
    }
    console.error(`[API GET /economic/allocations/${id}/disbursements] Error:`, err.message);
    res.status(500).json({
      error: 'FETCH_DISBURSEMENTS_FAILED',
      message: err.message,
    });
  }
});

/**
 * GET /api/v1/economic/overview
 * Public route with optional admin privileges.
 * Provides macroeconomic indicators with strict k=5 confidentiality protection.
 * Supports filters: year, sector, governorate, mechanismId.
 */
apiRouter.get('/economic/overview', optionalAdminAuth, async (req: Request, res: Response) => {
  try {
    const { year, sector, governorate, mechanismId, fundingProgram } = req.query;
    const isAdmin = Boolean(req.isAdmin);

    const parsedYear = year ? parseInt(String(year), 10) : undefined;
    if (parsedYear && (isNaN(parsedYear) || parsedYear < 1990 || parsedYear > 2100)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Année fiscale invalide (doit être comprise entre 1990 et 2100).',
      });
    }

    const resolvedMechanismId = mechanismId ? String(mechanismId) : fundingProgram ? String(fundingProgram) : null;
    const filters = {
      year: parsedYear || null,
      sector: sector ? String(sector) : null,
      governorate: governorate ? String(governorate) : null,
      mechanismId: resolvedMechanismId,
    };

    if (!supabaseManager.hasConfiguration()) {
      const localOverview = await computeLocalEconomicOverview(filters, isAdmin);
      return res.json({
        success: true,
        data: localOverview,
      });
    }

    try {
      const overview = await economicIntelligenceRepo.getEconomicOverview(filters, isAdmin);
      return res.json({
        success: true,
        data: overview,
      });
    } catch (pgErr: any) {
      const msg = String(pgErr?.message || '').toLowerCase();
      if (msg.includes('fetch failed') || msg.includes('enotfound') || msg.includes('econnrefused')) {
        const localOverview = await computeLocalEconomicOverview(filters, isAdmin);
        return res.json({
          success: true,
          data: localOverview,
        });
      }
      throw pgErr;
    }
  } catch (err: any) {
    console.error('[API GET /economic/overview] Error:', err.message);
    res.status(500).json({
      error: 'FETCH_ECONOMIC_OVERVIEW_FAILED',
      message: err.message || 'Erreur lors du calcul de la vue d\'ensemble économique.',
    });
  }
});

/**
 * GET /api/v1/actors/:id/economic
 * Strictly Protected Administrative Route: Requires verified admin credentials.
 * Provides confidential detailed economic and financial profile of an actor.
 * Enforces automatic audit logging in audit_history.
 */
apiRouter.get('/actors/:id/economic', requireNominativeAdminAuth, async (req: Request, res: Response) => {
  if (!supabaseManager.hasConfiguration()) {
    return res.status(503).json({
      error: 'SUPABASE_NOT_CONFIGURED',
      message: 'Base centrale Supabase non configurée.',
    });
  }

  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Identifiant d\'acteur invalide (UUID attendu).',
    });
  }

  try {
    // Guaranteed nominative user UUID from cryptographically verified Supabase Auth JWT
    const adminUserId = req.user!.id;
    const profile = await economicIntelligenceRepo.getActorEconomicProfile(id, adminUserId);

    if (!profile) {
      return res.status(404).json({
        error: 'ACTOR_NOT_FOUND',
        message: `Acteur introuvable avec l'identifiant ${id}`,
      });
    }

    res.json({
      success: true,
      data: profile,
    });
  } catch (err: any) {
    console.error(`[API GET /actors/${id}/economic] Error:`, err.message);
    res.status(500).json({
      error: 'FETCH_ACTOR_ECONOMIC_FAILED',
      message: err.message || 'Erreur lors de la récupération du profil économique de l\'acteur.',
    });
  }
});


