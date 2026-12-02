import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import {
  ICCActor,
  Infrastructure,
  ProjectEvent,
  FundingMechanism,
  ActorRelationship,
  WebSource,
  EcosystemNews,
  QualityIssue,
  DuplicateCandidatePair,
  ValidationStatus,
  GeographicPrecision,
  BackendHealthStatus,
  CentralSyncStatus,
  MigrationReport,
} from '../models/types';
import { actorRepo } from '../database/actorRepository';
import { computeActorQualityScore, isWithinTunisiaBoundingBox } from '../utils/qualityScore';
import {
  mapPartnershipToRelationshipType,
  mapSpaceTypeToInfrastructureType,
  normalizeCanonicalLegalStatus,
  normalizeCanonicalOrganizationType,
  normalizeCanonicalSourceAcquisition,
  normalizeCanonicalStatus,
} from '../models/actorCanonical';

export type NavTab =
  | 'dashboard'
  | 'map'
  | 'actors'
  | 'collect'
  | 'import'
  | 'sources'
  | 'sectors'
  | 'strategy'
  | 'open-budget'
  | 'reports'
  | 'news'
  | 'ai-assistant'
  | 'admin';

interface AppContextType {
  actors: ICCActor[];
  infrastructures: Infrastructure[];
  projectsEvents: ProjectEvent[];
  fundingMechanisms: FundingMechanism[];
  relationships: ActorRelationship[];
  sources: WebSource[];
  news: EcosystemNews[];
  loading: boolean;
  filterDemo: 'all' | 'real-only' | 'demo-only';
  setFilterDemo: (val: 'all' | 'real-only' | 'demo-only') => void;
  filteredActors: ICCActor[];
  qualityIssues: QualityIssue[];
  duplicateCandidates: DuplicateCandidatePair[];
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedActorForDetail: ICCActor | null;
  setSelectedActorForDetail: (actor: ICCActor | null) => void;
  backendHealth: BackendHealthStatus | null;
  centralSyncStatus: CentralSyncStatus;
  adminJwtToken: string;
  setAdminJwtToken: (token: string) => void;
  clearAdminJwtToken: () => void;
  checkBackendHealth: () => Promise<BackendHealthStatus>;
  migrateLocalToCentral: (options?: { forceDuplicateNames?: boolean }) => Promise<MigrationReport>;
  refreshData: () => Promise<void>;
  createActor: (actorData: Partial<ICCActor>, authorName?: string) => Promise<ICCActor>;
  updateActor: (id: string, updates: Partial<ICCActor>, authorName?: string, reason?: string) => Promise<void>;
  deleteActor: (id: string) => Promise<void>;
  setValidationStatus: (id: string, status: ValidationStatus, notes?: string) => Promise<void>;
  mergeActors: (primaryId: string, candidateId: string) => Promise<void>;
  dismissDuplicatePair: (pairKey: string) => Promise<void>;
  createInfrastructure: (infra: Infrastructure) => Promise<void>;
  deleteInfrastructure: (id: string) => Promise<void>;
  createProjectEvent: (proj: ProjectEvent) => Promise<void>;
  updateProjectEvent: (id: string, updates: Partial<ProjectEvent>, authorName?: string, reason?: string) => Promise<void>;
  deleteProjectEvent: (id: string) => Promise<void>;
  createFundingMechanism: (fund: FundingMechanism) => Promise<void>;
  deleteFundingMechanism: (id: string) => Promise<void>;
  createRelationship: (rel: ActorRelationship) => Promise<void>;
  deleteRelationship: (id: string) => Promise<void>;
  createSource: (source: WebSource) => Promise<void>;
  updateSource: (id: string, updates: Partial<WebSource>) => Promise<void>;
  deleteSource: (id: string) => Promise<void>;
  createNews: (item: EcosystemNews) => Promise<void>;
  deleteNews: (id: string) => Promise<void>;
  resetToDemo: () => Promise<void>;
  exportBackup: () => Promise<string>;
  importBackup: (json: string) => Promise<{
    actorCount: number;
    infraCount: number;
    projectCount: number;
    fundingCount: number;
    relationshipCount: number;
  }>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [actors, setActors] = useState<ICCActor[]>([]);
  const [infrastructures, setInfrastructures] = useState<Infrastructure[]>([]);
  const [projectsEvents, setProjectsEvents] = useState<ProjectEvent[]>([]);
  const [fundingMechanisms, setFundingMechanisms] = useState<FundingMechanism[]>([]);
  const [relationships, setRelationships] = useState<ActorRelationship[]>([]);
  const [sources, setSources] = useState<WebSource[]>([]);
  const [news, setNews] = useState<EcosystemNews[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterDemo, setFilterDemo] = useState<'all' | 'real-only' | 'demo-only'>('all');
  const [qualityIssues, setQualityIssues] = useState<QualityIssue[]>([]);
  const [duplicateCandidates, setDuplicateCandidates] = useState<DuplicateCandidatePair[]>([]);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedActorForDetail, setSelectedActorForDetail] = useState<ICCActor | null>(null);

  // Central Supabase & Backend Health State
  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus | null>(null);
  const [centralSyncStatus, setCentralSyncStatus] = useState<CentralSyncStatus>({
    mode: 'local',
    isSupabaseConfigured: false,
    isConnected: false,
    localActorCount: 0,
    centralActorCount: 0,
  });

  // Strict volatile RAM admin JWT session shared across economic & reporting views
  // Never persisted to localStorage, sessionStorage, or IndexedDB
  const [adminJwtToken, setAdminJwtTokenState] = useState<string>('');

  const setAdminJwtToken = useCallback((token: string) => {
    const clean = token ? token.trim() : '';
    setAdminJwtTokenState(clean);
  }, []);

  const clearAdminJwtToken = useCallback(() => {
    setAdminJwtTokenState('');
  }, []);

  // One-time startup purge of legacy icc_admin_key_cache without reading, transmitting, or reusing its value
  useEffect(() => {
    try {
      window.localStorage.removeItem('icc_admin_key_cache');
    } catch {
      // Ignore storage access errors in restricted contexts
    }
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [
        allActors,
        allInfras,
        allProjects,
        allFunds,
        allRels,
        allSources,
        allNews,
      ] = await Promise.all([
        actorRepo.getAll(),
        actorRepo.getAllInfrastructures(),
        actorRepo.getAllProjectsEvents(),
        actorRepo.getAllFundingMechanisms(),
        actorRepo.getAllRelationships(),
        actorRepo.getAllSources(),
        actorRepo.getAllNews(),
      ]);

      setActors(allActors);
      setInfrastructures(allInfras);
      setProjectsEvents(allProjects);
      setFundingMechanisms(allFunds);
      setRelationships(allRels);
      setSources(allSources);
      setNews(allNews);

      // Run quality and duplicate audits
      const [audit, duplicates] = await Promise.all([
        actorRepo.runQualityAudit(allActors),
        actorRepo.findDuplicateCandidates(allActors),
      ]);
      setQualityIssues(audit);
      setDuplicateCandidates(duplicates);

      setCentralSyncStatus((prev) => ({
        ...prev,
        localActorCount: allActors.length,
      }));
    } catch (err) {
      console.error('Failed to load data from IndexedDB:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Check backend and Supabase connectivity
  const checkBackendHealth = useCallback(async (): Promise<BackendHealthStatus> => {
    try {
      const res = await fetch('/api/v1/health');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: BackendHealthStatus = await res.json();
      setBackendHealth(data);

      setCentralSyncStatus((prev) => ({
        ...prev,
        isSupabaseConfigured: data.supabase.configured,
        isConnected: data.supabase.status === 'connected',
        mode: data.supabase.status === 'connected' ? 'central' : 'local',
        lastCheckTimestamp: new Date().toISOString(),
        centralActorCount: data.supabase.actorCount ?? 0,
        latencyMs: data.supabase.latencyMs,
        lastError: data.supabase.status === 'connection_error' ? data.supabase.message : undefined,
      }));

      return data;
    } catch (err: any) {
      const fallback: BackendHealthStatus = {
        status: 'error',
        serverTime: new Date().toISOString(),
        environment: 'offline',
        supabase: {
          configured: false,
          status: 'connection_error',
          message: `Backend inaccessible: ${err.message}`,
        },
        version: '0.2.0',
      };
      setBackendHealth(fallback);
      setCentralSyncStatus((prev) => ({
        ...prev,
        isSupabaseConfigured: false,
        isConnected: false,
        mode: 'local',
        lastCheckTimestamp: new Date().toISOString(),
        lastError: err.message,
      }));
      return fallback;
    }
  }, []);

  // Batch migration from IndexedDB to Supabase
  const migrateLocalToCentral = useCallback(async (options?: { forceDuplicateNames?: boolean }): Promise<MigrationReport> => {
    const allLocalActors = await actorRepo.getAll();
    const res = await fetch('/api/v1/migration/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-author': 'Administrateur ICC',
      },
      body: JSON.stringify({
        actors: allLocalActors,
        options,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `Échec de la migration (HTTP ${res.status})`);
    }

    const report: MigrationReport = await res.json();
    setCentralSyncStatus((prev) => ({
      ...prev,
      lastSyncTimestamp: report.timestamp,
      centralActorCount: (prev.centralActorCount || 0) + report.migrated,
    }));

    return report;
  }, []);

  useEffect(() => {
    refreshData();
    checkBackendHealth();
  }, [refreshData, checkBackendHealth]);

  const filteredActors = useMemo(() => {
    if (filterDemo === 'real-only') {
      return actors.filter((a) => !a.isDemoData);
    }
    if (filterDemo === 'demo-only') {
      return actors.filter((a) => a.isDemoData);
    }
    return actors;
  }, [actors, filterDemo]);

  const syncActorRelationsInRepo = async (savedActor: ICCActor) => {
    // 1. Sync Infrastructures & Lieux Gérés
    if (Array.isArray(savedActor.managedInfrastructures)) {
      const existingOwned = infrastructures.filter(
        (inf) => inf.actorId === savedActor.id && inf.id.startsWith(`infra-${savedActor.id}-`)
      );
      const keepIds = new Set(savedActor.managedInfrastructures.map((i) => i.id));
      for (const oldInf of existingOwned) {
        if (!keepIds.has(oldInf.id)) {
          await actorRepo.deleteInfrastructure(oldInf.id);
        }
      }
      for (const item of savedActor.managedInfrastructures) {
        if (!item.nom_lieu.trim()) continue;
        const infraId = item.id.startsWith('infra-') ? item.id : `infra-${savedActor.id}-${item.id}`;
        await actorRepo.saveInfrastructure({
          id: infraId,
          actorId: savedActor.id,
          actorName: savedActor.officialName,
          name: item.nom_lieu.trim(),
          infrastructureType: mapSpaceTypeToInfrastructureType(item.type_espace),
          capacity: item.capacite_accueil,
          governorate: savedActor.governorate,
          delegation: savedActor.delegation,
          locality: savedActor.locality,
          address: item.adresse_specifique?.trim() || savedActor.address,
          latitude: savedActor.latitude,
          longitude: savedActor.longitude,
          geoPrecision: savedActor.geoPrecision,
          publicAccess: true,
          equipment: [],
          status: 'Opérationnel',
        });
      }
    }

    // 2. Sync Projets, Événements & Festivals Associés
    if (Array.isArray(savedActor.linkedInitiatives)) {
      for (const linked of savedActor.linkedInitiatives) {
        const proj = projectsEvents.find((p) => p.id === linked.initiative_id);
        if (proj && (linked.role === 'Organisateur principal' || !proj.organizerActorId)) {
          await actorRepo.saveProjectEvent({
            ...proj,
            organizerActorId: savedActor.id,
            organizerName: savedActor.officialName,
          });
        }
      }
    }

    // 3. Sync Relations & Partenariats
    if (Array.isArray(savedActor.linkedPartnerships)) {
      const existingManagedRels = relationships.filter(
        (r) => r.sourceActorId === savedActor.id && r.id.startsWith(`rel-${savedActor.id}-`)
      );
      const keepRelIds = new Set(
        savedActor.linkedPartnerships.map((p) =>
          p.id && p.id.startsWith(`rel-${savedActor.id}-`)
            ? p.id
            : `rel-${savedActor.id}-${p.target_actor_id}`
        )
      );
      for (const oldRel of existingManagedRels) {
        if (!keepRelIds.has(oldRel.id)) {
          await actorRepo.deleteRelationship(oldRel.id);
        }
      }
      for (const partner of savedActor.linkedPartnerships) {
        if (!partner.target_actor_id) continue;
        const relId =
          partner.id && partner.id.startsWith(`rel-${savedActor.id}-`)
            ? partner.id
            : `rel-${savedActor.id}-${partner.target_actor_id}`;
        await actorRepo.saveRelationship({
          id: relId,
          sourceActorId: savedActor.id,
          sourceActorName: savedActor.officialName,
          targetActorId: partner.target_actor_id,
          targetActorName: partner.target_actor_name,
          relationshipType: mapPartnershipToRelationshipType(partner.type_lien),
          description: partner.description || partner.type_lien,
          isCurrent: true,
        });
      }
    }
  };

  const createActor = async (actorData: Partial<ICCActor>, authorName = 'Contributeur'): Promise<ICCActor> => {
    const newId = `actor-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    // Rigorous geographic precision determination
    const hasCoordinates =
      typeof actorData.latitude === 'number' &&
      typeof actorData.longitude === 'number' &&
      !isNaN(actorData.latitude) &&
      !isNaN(actorData.longitude);

    const geoPrecision: GeographicPrecision =
      actorData.geoPrecision || (hasCoordinates ? 'exact_address' : 'unknown');

    const sourceAcquisition = normalizeCanonicalSourceAcquisition(actorData);
    const isCsvBatchImport =
      sourceAcquisition === 'csv_import' || actorData.acquisitionMethod === 'file_import';

    const fullActor: ICCActor = {
      id: newId,
      officialName: actorData.officialName || 'Nouvel acteur',
      alternativeName: actorData.alternativeName || '',
      taxRegistrationNumber: actorData.taxRegistrationNumber || '',
      description: actorData.description || '',
      website: actorData.website || '',
      publicEmail: actorData.publicEmail || '',
      publicPhone: actorData.publicPhone || '',
      socialLinks: actorData.socialLinks || {},
      organizationType: normalizeCanonicalOrganizationType(actorData.organizationType),
      legalStatus: normalizeCanonicalLegalStatus(actorData.legalStatus),
      mainSector: actorData.mainSector || 'Arts visuels & Plastiques',
      subsector: actorData.subsector || '',
      secondarySectors: actorData.secondarySectors || [],
      activities: actorData.activities || [],
      businessModel: actorData.businessModel || 'Modèle hybride / Mixte',
      governorate: actorData.governorate || 'Tunis',
      delegation: actorData.delegation || '',
      locality: actorData.locality || '',
      postalCode: actorData.postalCode || '',
      address: actorData.address || '',
      latitude: hasCoordinates && isWithinTunisiaBoundingBox(actorData.latitude, actorData.longitude) ? actorData.latitude : undefined,
      longitude: hasCoordinates && isWithinTunisiaBoundingBox(actorData.latitude, actorData.longitude) ? actorData.longitude : undefined,
      geoPrecision:
        hasCoordinates && isWithinTunisiaBoundingBox(actorData.latitude, actorData.longitude)
          ? geoPrecision
          : actorData.geoPrecision === 'governorate_centroid'
          ? 'governorate_centroid'
          : 'unknown',
      geocodingPrecision: actorData.geocodingPrecision,
      approximateLatitude: actorData.approximateLatitude,
      approximateLongitude: actorData.approximateLongitude,
      sourceUrl: actorData.sourceUrl || '',
      sourceReference: actorData.sourceReference || '',
      isSourceVerified: Boolean(actorData.sourceUrl || actorData.sourceReference),
      collectionDate: new Date().toISOString(),
      publicationDate: actorData.publicationDate,
      lastVerificationDate: new Date().toISOString(),
      acquisitionMethod: actorData.acquisitionMethod || (isCsvBatchImport ? 'file_import' : 'manual_contribution'),
      sourceAcquisition,
      canonicalStatus: isCsvBatchImport
        ? 'needs_review'
        : normalizeCanonicalStatus(actorData),
      confidenceLevel: actorData.confidenceLevel || 'Moyen',
      validationStatus: isCsvBatchImport
        ? 'En attente'
        : actorData.validationStatus || 'En attente',
      dataProvenance: actorData.isDemoData ? 'demonstration' : 'contributed',
      isDemoData: Boolean(actorData.isDemoData),
      tags: actorData.tags || [],
      managedInfrastructures: (actorData.managedInfrastructures || []).map((inf, idx) => ({
        ...inf,
        id: inf.id.startsWith('infra-') ? inf.id : `infra-${newId}-${idx + 1}-${Date.now()}`,
      })),
      linkedInitiatives: actorData.linkedInitiatives || [],
      linkedPartnerships: actorData.linkedPartnerships || [],
      history: [
        {
          id: `h-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: isCsvBatchImport ? 'import' : 'creation',
          author: authorName,
          details: isCsvBatchImport
            ? 'Ingestion CSV/Excel canonique (en attente de révision cartographique)'
            : 'Création initiale de la fiche acteur dans le référentiel consolidé',
        },
      ],
    };

    const qualityEval = computeActorQualityScore(fullActor);
    fullActor.qualityScore = qualityEval.score;

    // Zero-Touch Validation rule: >= 80% + valid geolocation -> Validé automatically
    // Note: CSV/Excel batch imports stay 'needs_review' ('En attente') per Pipeline Spec §4.2
    if (
      !isCsvBatchImport &&
      qualityEval.qualifiesForZeroTouchValidation &&
      fullActor.validationStatus !== 'Rejeté' &&
      fullActor.validationStatus !== 'Révision demandée'
    ) {
      fullActor.validationStatus = 'Validé';
      fullActor.canonicalStatus = 'validated';
      fullActor.confidenceLevel = 'Élevé';
      fullActor.history.push({
        id: `h-zt-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: 'validation',
        author: 'Automate Qualité ICC (Zero-Touch)',
        details: `Validation automatique : score de complétude ${qualityEval.score}% (>= 80%) et géolocalisation valide.`,
      });
    }

    await actorRepo.save(fullActor);
    await syncActorRelationsInRepo(fullActor);
    await refreshData();
    return fullActor;
  };

  const updateActor = async (
    id: string,
    updates: Partial<ICCActor>,
    authorName = 'Administrateur',
    reason = 'Mise à jour des informations'
  ) => {
    const existing = actors.find((a) => a.id === id);
    if (!existing) return;

    // Guard against accidental coordinate overwrite (e.g. undefined, NaN, or (0,0) outside Tunisia)
    const hasIncomingValidCoords =
      typeof updates.latitude === 'number' &&
      typeof updates.longitude === 'number' &&
      isWithinTunisiaBoundingBox(updates.latitude, updates.longitude);

    const preservedLatitude = hasIncomingValidCoords ? updates.latitude : existing.latitude;
    const preservedLongitude = hasIncomingValidCoords ? updates.longitude : existing.longitude;
    const preservedPrecision = hasIncomingValidCoords
      ? updates.geoPrecision || existing.geoPrecision
      : updates.geoPrecision && updates.geoPrecision !== 'unknown'
      ? updates.geoPrecision
      : existing.geoPrecision;

    const merged: ICCActor = {
      ...existing,
      ...updates,
      organizationType: updates.organizationType
        ? normalizeCanonicalOrganizationType(updates.organizationType)
        : existing.organizationType,
      legalStatus: updates.legalStatus
        ? normalizeCanonicalLegalStatus(updates.legalStatus)
        : existing.legalStatus,
      latitude: preservedLatitude,
      longitude: preservedLongitude,
      geoPrecision: preservedPrecision,
      canonicalStatus:
        updates.validationStatus === 'Validé' || updates.validationStatus === 'Consolidé'
          ? 'validated'
          : updates.validationStatus === 'Révision demandée' || updates.validationStatus === 'Rejeté'
          ? 'needs_review'
          : updates.canonicalStatus || existing.canonicalStatus || 'pending',
      lastVerificationDate: new Date().toISOString(),
      history: [
        ...(existing.history || []),
        {
          id: `h-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: updates.validationStatus === 'Validé' ? 'validation' : updates.validationStatus === 'Rejeté' ? 'rejection' : 'update',
          author: authorName,
          details: reason,
        },
      ],
    };

    const qualityEval = computeActorQualityScore(merged);
    merged.qualityScore = qualityEval.score;

    // Zero-Touch promotion after consolidation if not explicitly rejected or flagged for revision
    if (
      !updates.validationStatus &&
      merged.validationStatus !== 'Validé' &&
      merged.validationStatus !== 'Rejeté' &&
      merged.validationStatus !== 'Révision demandée' &&
      qualityEval.qualifiesForZeroTouchValidation
    ) {
      merged.validationStatus = 'Validé';
      merged.canonicalStatus = 'validated';
      merged.confidenceLevel = 'Élevé';
    }

    await actorRepo.save(merged);
    await syncActorRelationsInRepo(merged);
    if (selectedActorForDetail?.id === id) {
      setSelectedActorForDetail(merged);
    }
    await refreshData();
  };

  const deleteActor = async (id: string) => {
    await actorRepo.delete(id);
    if (selectedActorForDetail?.id === id) {
      setSelectedActorForDetail(null);
    }
    await refreshData();
  };

  const setValidationStatus = async (id: string, status: ValidationStatus, notes?: string) => {
    const existing = actors.find((a) => a.id === id);
    if (!existing) return;

    const actionType =
      status === 'Validé' || status === 'Consolidé'
        ? 'validation'
        : status === 'Rejeté'
        ? 'rejection'
        : 'update';

    const updatedActor: ICCActor = {
      ...existing,
      latitude: existing.latitude,
      longitude: existing.longitude,
      geoPrecision: existing.geoPrecision,
      validationStatus: status,
      confidenceLevel: status === 'Validé' ? 'Élevé' : existing.confidenceLevel,
      lastVerificationDate: new Date().toISOString(),
      history: [
        ...(existing.history || []),
        {
          id: `h-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: actionType,
          author: 'Comité de Validation ICC',
          details: notes || `Changement de statut vers "${status}"`,
        },
      ],
    };

    updatedActor.qualityScore = computeActorQualityScore(updatedActor).score;

    await actorRepo.save(updatedActor);
    if (selectedActorForDetail?.id === id) {
      setSelectedActorForDetail(updatedActor);
    }
    await refreshData();
  };

  const mergeActors = async (primaryId: string, candidateId: string) => {
    const merged = await actorRepo.mergeActors(primaryId, candidateId, 'Administrateur');
    if (selectedActorForDetail?.id === primaryId || selectedActorForDetail?.id === candidateId) {
      setSelectedActorForDetail(merged);
    }
    await refreshData();
  };

  const dismissDuplicatePair = async (pairKey: string) => {
    await actorRepo.markDuplicatesSeparated(pairKey);
    await refreshData();
  };

  // Infrastructure CRUD
  const createInfrastructure = async (infra: Infrastructure) => {
    await actorRepo.saveInfrastructure(infra);
    await refreshData();
  };

  const deleteInfrastructure = async (id: string) => {
    await actorRepo.deleteInfrastructure(id);
    await refreshData();
  };

  // Projects & Initiatives CRUD
  const createProjectEvent = async (proj: ProjectEvent) => {
    await actorRepo.saveProjectEvent(proj);
    await refreshData();
  };

  const updateProjectEvent = async (
    id: string,
    updates: Partial<ProjectEvent>,
    authorName = 'Modérateur Cartographie',
    reason = 'Mise à jour de l’initiative culturelle'
  ) => {
    const existing = projectsEvents.find((p) => p.id === id);
    if (!existing) return;
    const updated: ProjectEvent = {
      ...existing,
      ...updates,
      history: [
        ...(existing.history || []),
        {
          id: `hp-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: updates.validationStatus === 'Validé' ? 'validation' : updates.validationStatus === 'Rejeté' ? 'rejection' : 'update',
          author: authorName,
          details: reason,
        },
      ],
    };
    await actorRepo.saveProjectEvent(updated);
    await refreshData();
  };

  const deleteProjectEvent = async (id: string) => {
    await actorRepo.deleteProjectEvent(id);
    await refreshData();
  };

  // Funding Mechanisms CRUD
  const createFundingMechanism = async (fund: FundingMechanism) => {
    await actorRepo.saveFundingMechanism(fund);
    await refreshData();
  };

  const deleteFundingMechanism = async (id: string) => {
    await actorRepo.deleteFundingMechanism(id);
    await refreshData();
  };

  // Actor Relationships CRUD
  const createRelationship = async (rel: ActorRelationship) => {
    await actorRepo.saveRelationship(rel);
    await refreshData();
  };

  const deleteRelationship = async (id: string) => {
    await actorRepo.deleteRelationship(id);
    await refreshData();
  };

  // Web Sources & News
  const createSource = async (source: WebSource) => {
    await actorRepo.saveSource(source);
    await refreshData();
  };

  const updateSource = async (id: string, updates: Partial<WebSource>) => {
    const existing = sources.find((s) => s.id === id);
    if (!existing) return;
    await actorRepo.saveSource({ ...existing, ...updates });
    await refreshData();
  };

  const deleteSource = async (id: string) => {
    await actorRepo.deleteSource(id);
    await refreshData();
  };

  const createNews = async (item: EcosystemNews) => {
    await actorRepo.saveNews(item);
    await refreshData();
  };

  const deleteNews = async (id: string) => {
    await actorRepo.deleteNews(id);
    await refreshData();
  };

  const resetToDemo = async () => {
    await actorRepo.resetToDemo();
    await refreshData();
  };

  const exportBackup = async () => {
    return await actorRepo.exportFullDatabase();
  };

  const importBackup = async (json: string) => {
    const res = await actorRepo.importFullDatabase(json);
    await refreshData();
    return res;
  };

  return (
    <AppContext.Provider
      value={{
        actors,
        infrastructures,
        projectsEvents,
        fundingMechanisms,
        relationships,
        sources,
        news,
        loading,
        filterDemo,
        setFilterDemo,
        filteredActors,
        qualityIssues,
        duplicateCandidates,
        activeTab,
        setActiveTab,
        selectedActorForDetail,
        setSelectedActorForDetail,
        backendHealth,
        centralSyncStatus,
        adminJwtToken,
        setAdminJwtToken,
        clearAdminJwtToken,
        checkBackendHealth,
        migrateLocalToCentral,
        refreshData,
        createActor,
        updateActor,
        deleteActor,
        setValidationStatus,
        mergeActors,
        dismissDuplicatePair,
        createInfrastructure,
        deleteInfrastructure,
        createProjectEvent,
        updateProjectEvent,
        deleteProjectEvent,
        createFundingMechanism,
        deleteFundingMechanism,
        createRelationship,
        deleteRelationship,
        createSource,
        updateSource,
        deleteSource,
        createNews,
        deleteNews,
        resetToDemo,
        exportBackup,
        importBackup,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
