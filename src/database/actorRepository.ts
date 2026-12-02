import {
  ICCActor,
  QualityIssue,
  WebSource,
  EcosystemNews,
  ImportReport,
  Infrastructure,
  ProjectEvent,
  FundingMechanism,
  ActorRelationship,
  DuplicateCandidatePair,
  GeographicPrecision,
} from '../models/types';
import { dbEngine, STORES } from './indexedDB';
import { GOVERNORATES, INITIAL_PROJECTS_EVENTS } from '../models/constants';

// String normalization helper
function normalizeForComparison(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove diacritics
    .replace(/[^a-z0-9]/g, ''); // alphanumeric only
}

// Domain extractor helper
function extractDomain(url?: string): string {
  if (!url) return '';
  try {
    const cleaned = url.startsWith('http') ? url : `http://${url}`;
    const parsed = new URL(cleaned);
    return parsed.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

// Phone digits normalization
function normalizePhone(phone?: string): string {
  if (!phone) return '';
  return phone.replace(/[^0-9]/g, '');
}

export class ActorRepository {
  // ==========================================
  // 1. Core Actors Operations
  // ==========================================
  async getAll(): Promise<ICCActor[]> {
    const raw = await dbEngine.getAll<ICCActor>(STORES.ACTORS);
    return raw.map((a) => ({
      ...a,
      organizationType:
        (a.organizationType as string) === 'Institut culturel étranger / Bailleur'
          ? 'Institutions financières internationales et coopération'
          : a.organizationType,
      legalStatus:
        (a.legalStatus as string) === 'Association (Loi 2011-88)'
          ? 'Organisation non gouvernementale / Association'
          : a.legalStatus,
    }));
  }

  async getById(id: string): Promise<ICCActor | null> {
    return await dbEngine.getById<ICCActor>(STORES.ACTORS, id);
  }

  async save(actor: ICCActor): Promise<void> {
    await dbEngine.put(STORES.ACTORS, actor);
  }

  async saveBatch(actors: ICCActor[]): Promise<void> {
    await dbEngine.putMany(STORES.ACTORS, actors);
  }

  async delete(id: string): Promise<void> {
    await dbEngine.delete(STORES.ACTORS, id);
  }

  // ==========================================
  // 2. Infrastructures
  // ==========================================
  async getAllInfrastructures(): Promise<Infrastructure[]> {
    return await dbEngine.getAll<Infrastructure>(STORES.INFRASTRUCTURES);
  }

  async saveInfrastructure(infra: Infrastructure): Promise<void> {
    await dbEngine.put(STORES.INFRASTRUCTURES, infra);
  }

  async deleteInfrastructure(id: string): Promise<void> {
    await dbEngine.delete(STORES.INFRASTRUCTURES, id);
  }

  // ==========================================
  // 3. Projects & Events
  // ==========================================
  async getAllProjectsEvents(): Promise<ProjectEvent[]> {
    const raw = await dbEngine.getAll<ProjectEvent>(STORES.PROJECTS_EVENTS);
    return raw.map((proj) => {
      const seedMatch = INITIAL_PROJECTS_EVENTS.find((s) => s.id === proj.id);
      return {
        ...seedMatch,
        ...proj,
        governorate: proj.governorate || proj.governorates?.[0] || seedMatch?.governorate || 'Tunis',
        geoPrecision: proj.geoPrecision || seedMatch?.geoPrecision || (typeof proj.latitude === 'number' ? 'exact_address' : 'governorate_centroid'),
        validationStatus: proj.validationStatus || seedMatch?.validationStatus || 'En attente',
      };
    });
  }

  async saveProjectEvent(proj: ProjectEvent): Promise<void> {
    await dbEngine.put(STORES.PROJECTS_EVENTS, proj);
  }

  async deleteProjectEvent(id: string): Promise<void> {
    await dbEngine.delete(STORES.PROJECTS_EVENTS, id);
  }

  // ==========================================
  // 4. Funding Mechanisms
  // ==========================================
  async getAllFundingMechanisms(): Promise<FundingMechanism[]> {
    return await dbEngine.getAll<FundingMechanism>(STORES.FUNDING_MECHANISMS);
  }

  async saveFundingMechanism(fund: FundingMechanism): Promise<void> {
    await dbEngine.put(STORES.FUNDING_MECHANISMS, fund);
  }

  async deleteFundingMechanism(id: string): Promise<void> {
    await dbEngine.delete(STORES.FUNDING_MECHANISMS, id);
  }

  // ==========================================
  // 5. Actor Relationships
  // ==========================================
  async getAllRelationships(): Promise<ActorRelationship[]> {
    return await dbEngine.getAll<ActorRelationship>(STORES.RELATIONSHIPS);
  }

  async saveRelationship(rel: ActorRelationship): Promise<void> {
    await dbEngine.put(STORES.RELATIONSHIPS, rel);
  }

  async deleteRelationship(id: string): Promise<void> {
    await dbEngine.delete(STORES.RELATIONSHIPS, id);
  }

  // ==========================================
  // 6. Comprehensive Quality & Provenance Auditor
  // ==========================================
  async runQualityAudit(actorsList?: ICCActor[]): Promise<QualityIssue[]> {
    const list = actorsList || (await this.getAll());
    const issues: QualityIssue[] = [];
    const now = new Date();

    for (const actor of list) {
      // 1. Coordinate check respecting precision rules
      const hasCoords =
        typeof actor.latitude === 'number' &&
        typeof actor.longitude === 'number' &&
        !isNaN(actor.latitude) &&
        !isNaN(actor.longitude);

      if (actor.geoPrecision === 'exact_address' && !hasCoords) {
        issues.push({
          id: `qc-coord-missing-${actor.id}`,
          actorId: actor.id,
          actorName: actor.officialName,
          governorate: actor.governorate,
          type: 'missing_coords',
          severity: 'high',
          field: 'latitude/longitude',
          description:
            'Précision déclarée "Adresse exacte" mais coordonnées GPS absentes.',
          detectedAt: now.toISOString(),
        });
      }

      // 2. Geographic boundaries consistency check (Tunisia approx bounds: 30°N - 37.5°N, 7.5°E - 12°E)
      if (hasCoords) {
        const lat = actor.latitude!;
        const lng = actor.longitude!;
        if (lat < 30.0 || lat > 37.6 || lng < 7.4 || lng > 12.0) {
          issues.push({
            id: `qc-geo-bounds-${actor.id}`,
            actorId: actor.id,
            actorName: actor.officialName,
            governorate: actor.governorate,
            type: 'geo_inconsistency',
            severity: 'high',
            field: 'latitude/longitude',
            description: `Coordonnées géographiques (${lat.toFixed(4)}, ${lng.toFixed(4)}) situées hors des frontières tunisiennes.`,
            detectedAt: now.toISOString(),
          });
        }
      }

      // 3. Provenance & Source Reference traceability
      if (!actor.sourceUrl && !actor.sourceReference) {
        issues.push({
          id: `qc-source-missing-${actor.id}`,
          actorId: actor.id,
          actorName: actor.officialName,
          governorate: actor.governorate,
          type: 'missing_source',
          severity: actor.dataProvenance === 'verified_field' ? 'high' : 'medium',
          field: 'sourceUrl/sourceReference',
          description:
            'Aucune source documentaire ou URL de traçabilité renseignée. Fiche non vérifiée.',
          detectedAt: now.toISOString(),
        });
      }

      // 4. Missing public contact points
      if (!actor.publicEmail && !actor.publicPhone && !actor.website) {
        issues.push({
          id: `qc-contact-${actor.id}`,
          actorId: actor.id,
          actorName: actor.officialName,
          governorate: actor.governorate,
          type: 'missing_fields',
          severity: 'medium',
          field: 'contact',
          description:
            'Aucun point de contact public renseigné (ni email, ni téléphone, ni site web).',
          detectedAt: now.toISOString(),
        });
      }

      // 5. Invalid Email check
      if (
        actor.publicEmail &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(actor.publicEmail)
      ) {
        issues.push({
          id: `qc-email-${actor.id}`,
          actorId: actor.id,
          actorName: actor.officialName,
          governorate: actor.governorate,
          type: 'invalid_email',
          severity: 'high',
          field: 'publicEmail',
          description: `Format d'adresse email non conforme : "${actor.publicEmail}".`,
          detectedAt: now.toISOString(),
        });
      }

      // 6. Invalid URL check
      if (actor.website && !/^https?:\/\//i.test(actor.website)) {
        issues.push({
          id: `qc-url-${actor.id}`,
          actorId: actor.id,
          actorName: actor.officialName,
          governorate: actor.governorate,
          type: 'invalid_url',
          severity: 'low',
          field: 'website',
          description: `L'URL du site web doit débuter par http:// ou https:// : "${actor.website}".`,
          detectedAt: now.toISOString(),
        });
      }

      // 7. Outdated verification date (> 180 days)
      if (actor.lastVerificationDate) {
        const lastVerif = new Date(actor.lastVerificationDate);
        const diffDays = Math.floor(
          (now.getTime() - lastVerif.getTime()) / (1000 * 3600 * 24)
        );
        if (diffDays > 180) {
          issues.push({
            id: `qc-verif-${actor.id}`,
            actorId: actor.id,
            actorName: actor.officialName,
            governorate: actor.governorate,
            type: 'outdated_verification',
            severity: 'low',
            field: 'lastVerificationDate',
            description: `Dernière vérification il y a ${diffDays} jours (seuil d'actualisation : 180 jours).`,
            detectedAt: now.toISOString(),
          });
        }
      }
    }

    return issues;
  }

  // ==========================================
  // 7. Multi-Criteria Duplicate Detection Engine
  // ==========================================
  async findDuplicateCandidates(actorsList?: ICCActor[]): Promise<DuplicateCandidatePair[]> {
    const list = actorsList || (await this.getAll());
    const candidates: DuplicateCandidatePair[] = [];
    const resolvedIds = new Set<string>();

    try {
      const resolvedList = await dbEngine.getAll<{ id: string }>(
        STORES.RESOLVED_DUPLICATES
      );
      resolvedList.forEach((r) => resolvedIds.add(r.id));
    } catch {
      // Store might not have items yet
    }

    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];

        const pairKey = [a.id, b.id].sort().join('___');
        if (resolvedIds.has(pairKey)) continue;

        const matchReasons: string[] = [];
        let score = 0;

        // Criterion 1: Tax Registration Number (Exact Match = 100%)
        if (
          a.taxRegistrationNumber &&
          b.taxRegistrationNumber &&
          a.taxRegistrationNumber.trim().toLowerCase() ===
            b.taxRegistrationNumber.trim().toLowerCase()
        ) {
          matchReasons.push(
            `Même matricule fiscal RNE : "${a.taxRegistrationNumber}"`
          );
          score = Math.max(score, 1.0);
        }

        // Criterion 2: Normalized Name Exact or Strong Similarity
        const normA = normalizeForComparison(a.officialName);
        const normB = normalizeForComparison(b.officialName);

        if (normA && normB) {
          if (normA === normB) {
            matchReasons.push('Dénomination officielle identique (normalisée)');
            score = Math.max(score, 0.95);
          } else if (
            (normA.includes(normB) || normB.includes(normA)) &&
            Math.min(normA.length, normB.length) > 6
          ) {
            matchReasons.push('Forte ressemblance lexicale des dénominations');
            score = Math.max(score, 0.85);
          }
        }

        // Criterion 3: Official Website Domain Match
        const domainA = extractDomain(a.website);
        const domainB = extractDomain(b.website);
        if (domainA && domainB && domainA === domainB) {
          matchReasons.push(`Même domaine internet officiel : "${domainA}"`);
          score = Math.max(score, 0.9);
        }

        // Criterion 4: Public Email Exact Match
        if (
          a.publicEmail &&
          b.publicEmail &&
          a.publicEmail.trim().toLowerCase() ===
            b.publicEmail.trim().toLowerCase()
        ) {
          matchReasons.push(`Même adresse email publique : "${a.publicEmail}"`);
          score = Math.max(score, 0.9);
        }

        // Criterion 5: Public Phone Match
        const phoneA = normalizePhone(a.publicPhone);
        const phoneB = normalizePhone(b.publicPhone);
        if (phoneA.length >= 8 && phoneB.length >= 8 && phoneA === phoneB) {
          matchReasons.push(`Même numéro de téléphone : "${a.publicPhone}"`);
          score = Math.max(score, 0.85);
        }

        if (score >= 0.75) {
          candidates.push({
            id: pairKey,
            actorA: a,
            actorB: b,
            similarityScore: Math.min(score, 1.0),
            matchReasons,
            status: 'pending',
            detectedAt: new Date().toISOString(),
          });
        }
      }
    }

    return candidates.sort((a, b) => b.similarityScore - a.similarityScore);
  }

  // ==========================================
  // 8. Safe Duplicate Merge Mechanism
  // ==========================================
  async mergeActors(
    primaryId: string,
    secondaryId: string,
    authorName = 'Administrateur Données'
  ): Promise<ICCActor> {
    const primary = await this.getById(primaryId);
    const secondary = await this.getById(secondaryId);

    if (!primary || !secondary) {
      throw new Error('Impossible de fusionner : un des deux acteurs est introuvable.');
    }

    // Combine secondary sectors (deduplicated)
    const combinedSectors = Array.from(
      new Set([
        ...(primary.secondarySectors || []),
        ...(secondary.secondarySectors || []),
        secondary.mainSector !== primary.mainSector ? secondary.mainSector : null,
      ].filter(Boolean))
    ) as any[];

    // Combine activities
    const combinedActivities = Array.from(
      new Set([...(primary.activities || []), ...(secondary.activities || [])])
    );

    // Combine tags
    const combinedTags = Array.from(
      new Set([...(primary.tags || []), ...(secondary.tags || [])])
    );

    // Best coordinates and precision
    let lat = primary.latitude;
    let lng = primary.longitude;
    let precision = primary.geoPrecision;

    if (!lat && secondary.latitude) {
      lat = secondary.latitude;
      lng = secondary.longitude;
      precision = secondary.geoPrecision;
    }

    // Preservation of source references
    const combinedSourceRef = [
      primary.sourceReference,
      secondary.sourceReference ? `Source secondaire : ${secondary.sourceReference}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    // Preserved audit history
    const mergedHistory = [
      ...(primary.history || []),
      ...(secondary.history || []).map((h) => ({
        ...h,
        details: `[Fusionné depuis ${secondary.officialName}] ${h.details}`,
      })),
      {
        id: `h-merge-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: 'merge' as const,
        author: authorName,
        details: `Fusion de la fiche doublon "${secondary.officialName}" (ID: ${secondary.id}) dans cette fiche principale`,
      },
    ];

    const mergedActor: ICCActor = {
      ...primary,
      alternativeName:
        primary.alternativeName || secondary.alternativeName || secondary.officialName,
      website: primary.website || secondary.website,
      publicEmail: primary.publicEmail || secondary.publicEmail,
      publicPhone: primary.publicPhone || secondary.publicPhone,
      secondarySectors: combinedSectors,
      activities: combinedActivities,
      tags: combinedTags,
      latitude: lat,
      longitude: lng,
      geoPrecision: precision,
      sourceUrl: primary.sourceUrl || secondary.sourceUrl,
      sourceReference: combinedSourceRef,
      isSourceVerified: primary.isSourceVerified || secondary.isSourceVerified,
      history: mergedHistory,
      lastVerificationDate: new Date().toISOString(),
    };

    // Save primary and remove secondary
    await this.save(mergedActor);
    await this.delete(secondaryId);

    // Re-link infrastructures from secondary to primary
    const allInfras = await this.getAllInfrastructures();
    for (const infra of allInfras) {
      if (infra.actorId === secondaryId) {
        await this.saveInfrastructure({
          ...infra,
          actorId: primaryId,
          actorName: mergedActor.officialName,
        });
      }
    }

    // Re-link relationships
    const allRels = await this.getAllRelationships();
    for (const rel of allRels) {
      if (rel.sourceActorId === secondaryId) {
        await this.saveRelationship({
          ...rel,
          sourceActorId: primaryId,
          sourceActorName: mergedActor.officialName,
        });
      } else if (rel.targetActorId === secondaryId) {
        await this.saveRelationship({
          ...rel,
          targetActorId: primaryId,
          targetActorName: mergedActor.officialName,
        });
      }
    }

    // Record resolution key in database
    const pairKey = [primaryId, secondaryId].sort().join('___');
    await dbEngine.put(STORES.RESOLVED_DUPLICATES, {
      id: pairKey,
      resolvedAt: new Date().toISOString(),
      action: 'merged',
      primaryId,
      secondaryId,
    });

    return mergedActor;
  }

  async markDuplicatesSeparated(pairKey: string): Promise<void> {
    await dbEngine.put(STORES.RESOLVED_DUPLICATES, {
      id: pairKey,
      resolvedAt: new Date().toISOString(),
      action: 'kept_separated',
    });
  }

  // ==========================================
  // 9. Web Sources & Ecosystem News
  // ==========================================
  async getAllSources(): Promise<WebSource[]> {
    return await dbEngine.getAll<WebSource>(STORES.SOURCES);
  }

  async saveSource(source: WebSource): Promise<void> {
    await dbEngine.put(STORES.SOURCES, source);
  }

  async deleteSource(id: string): Promise<void> {
    await dbEngine.delete(STORES.SOURCES, id);
  }

  async getAllNews(): Promise<EcosystemNews[]> {
    return await dbEngine.getAll<EcosystemNews>(STORES.NEWS);
  }

  async saveNews(news: EcosystemNews): Promise<void> {
    await dbEngine.put(STORES.NEWS, news);
  }

  async deleteNews(id: string): Promise<void> {
    await dbEngine.delete(STORES.NEWS, id);
  }

  // ==========================================
  // 10. Import Reports
  // ==========================================
  async getImportReports(): Promise<ImportReport[]> {
    return await dbEngine.getAll<ImportReport>(STORES.REPORTS);
  }

  async saveImportReport(report: ImportReport): Promise<void> {
    await dbEngine.put(STORES.REPORTS, report);
  }

  // ==========================================
  // 11. Consolidated Backup & Restore
  // ==========================================
  async exportFullDatabase(): Promise<string> {
    const [
      actors,
      infrastructures,
      projects_events,
      funding_mechanisms,
      relationships,
      sources,
      news,
      reports,
    ] = await Promise.all([
      this.getAll(),
      this.getAllInfrastructures(),
      this.getAllProjectsEvents(),
      this.getAllFundingMechanisms(),
      this.getAllRelationships(),
      this.getAllSources(),
      this.getAllNews(),
      this.getImportReports(),
    ]);

    const backupPayload = {
      meta: {
        platform: 'ICC Mapping Intelligence — Tunisia',
        schemaVersion: '1.0.0',
        exportedAt: new Date().toISOString(),
        entityCounts: {
          actors: actors.length,
          infrastructures: infrastructures.length,
          projects_events: projects_events.length,
          funding_mechanisms: funding_mechanisms.length,
          relationships: relationships.length,
          sources: sources.length,
          news: news.length,
        },
      },
      actors,
      infrastructures,
      projects_events,
      funding_mechanisms,
      relationships,
      sources,
      news,
      reports,
    };

    return JSON.stringify(backupPayload, null, 2);
  }

  async importFullDatabase(
    jsonString: string
  ): Promise<{
    actorCount: number;
    infraCount: number;
    projectCount: number;
    fundingCount: number;
    relationshipCount: number;
  }> {
    const data = JSON.parse(jsonString);

    if (!data.actors || !Array.isArray(data.actors)) {
      throw new Error(
        'Format de sauvegarde JSON invalide : section "actors" manquante ou non conforme.'
      );
    }

    // 1. Restore actors
    await dbEngine.clearStore(STORES.ACTORS);
    await dbEngine.putMany(STORES.ACTORS, data.actors);

    // 2. Restore infrastructures
    let infraCount = 0;
    if (Array.isArray(data.infrastructures)) {
      await dbEngine.clearStore(STORES.INFRASTRUCTURES);
      await dbEngine.putMany(STORES.INFRASTRUCTURES, data.infrastructures);
      infraCount = data.infrastructures.length;
    }

    // 3. Restore projects & events
    let projectCount = 0;
    if (Array.isArray(data.projects_events)) {
      await dbEngine.clearStore(STORES.PROJECTS_EVENTS);
      await dbEngine.putMany(STORES.PROJECTS_EVENTS, data.projects_events);
      projectCount = data.projects_events.length;
    }

    // 4. Restore funding mechanisms
    let fundingCount = 0;
    if (Array.isArray(data.funding_mechanisms)) {
      await dbEngine.clearStore(STORES.FUNDING_MECHANISMS);
      await dbEngine.putMany(STORES.FUNDING_MECHANISMS, data.funding_mechanisms);
      fundingCount = data.funding_mechanisms.length;
    }

    // 5. Restore relationships
    let relationshipCount = 0;
    if (Array.isArray(data.relationships)) {
      await dbEngine.clearStore(STORES.RELATIONSHIPS);
      await dbEngine.putMany(STORES.RELATIONSHIPS, data.relationships);
      relationshipCount = data.relationships.length;
    }

    // 6. Restore sources & news
    if (Array.isArray(data.sources)) {
      await dbEngine.clearStore(STORES.SOURCES);
      await dbEngine.putMany(STORES.SOURCES, data.sources);
    }
    if (Array.isArray(data.news)) {
      await dbEngine.clearStore(STORES.NEWS);
      await dbEngine.putMany(STORES.NEWS, data.news);
    }

    return {
      actorCount: data.actors.length,
      infraCount,
      projectCount,
      fundingCount,
      relationshipCount,
    };
  }

  async resetToDemo(): Promise<void> {
    await dbEngine.resetWithDefaults();
  }
}

export const actorRepo = new ActorRepository();
