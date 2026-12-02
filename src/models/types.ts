/**
 * Consolidated Types and Relational Data Models
 * ICC Mapping Intelligence — Tunisia (Consolidated Data Architecture V1)
 */

export type ICCSector =
  | 'Arts visuels & Plastiques'
  | 'Patrimoine culturel & Musées'
  | 'Cinéma, Audiovisuel & Animation'
  | 'Musique, Spectacle vivant & Théâtre'
  | 'Jeux vidéo, e-Sport & XR'
  | 'Design, Mode & Métiers d\'art'
  | 'Édition, Presse & Littérature'
  | 'Médias numériques & Podcast'
  | 'Architecture & Urbanisme culturel'
  | 'Tiers-lieux & Fablabs culturels';

export type Governorate =
  | 'Ariana'
  | 'Béja'
  | 'Ben Arous'
  | 'Bizerte'
  | 'Gabès'
  | 'Gafsa'
  | 'Jendouba'
  | 'Kairouan'
  | 'Kasserine'
  | 'Kébili'
  | 'Le Kef'
  | 'Mahdia'
  | 'Manouba'
  | 'Médenine'
  | 'Monastir'
  | 'Nabeul'
  | 'Sfax'
  | 'Sidi Bouzid'
  | 'Siliana'
  | 'Sousse'
  | 'Tataouine'
  | 'Tozeur'
  | 'Tunis'
  | 'Zaghouan';

export type OrganizationType =
  | 'Institutions financières internationales et coopération'
  | 'Agences onusiennes et organisations internationales'
  | 'Acteurs nationaux, capital-risque et impact'
  | 'Structure de financement et accompagnement'
  | 'Structure de financement participatif'
  | 'Entreprise privée / Société commerciale'
  | 'Établissement public / Institution étatique'
  | "Collectif d'artistes / Tiers-lieu indépendant"
  // Legacy aliases preserved for seed data & backwards compatibility
  | 'Entreprise privée (SARL, SUARL, SA)'
  | 'Start-up ICC / Tech créative'
  | 'Association culturelle / ONG'
  | 'Établissement public / Ministère / Centre'
  | 'Collectif d\'artistes / Tiers-lieu'
  | 'Université / École / Recherche'
  | 'Indépendant / Freelance / Artisan';

export type LegalStatus =
  | 'Organisation non gouvernementale / Association'
  | 'Initiative culturelle'
  | 'SARL / SUARL / SA'
  | 'Personne physique / Auto-entrepreneur'
  | 'Établissement public (EPIC/EPA)'
  // Legacy aliases preserved for seed data & backwards compatibility
  | 'SARL / SUARL'
  | 'Société Anonyme (SA)'
  | 'Personne physique / Patente'
  | 'Établissement public (EPA / EPIC)'
  | 'Société coopérative'
  | 'En cours de constitution'
  | 'Autre';

export type BusinessModel =
  | 'Vente directe de biens & créations'
  | 'Prestations de services créatifs (B2B)'
  | 'Billetterie & Événementiel'
  | 'Subventions publiques & Coopération'
  | 'Mécénat privé & Sponsoring'
  | 'Modèle hybride / Mixte'
  | 'Abonnement / Adhésions';

export type ValidationStatus =
  | 'Validé'
  | 'Consolidé'
  | 'En attente'
  | 'Rejeté'
  | 'Nouveau'
  | 'Révision demandée';

export type ConfidenceLevel =
  | 'Faible'
  | 'Moyen'
  | 'Élevé'
  | 'Vérifié sur le terrain';

/**
 * Geographic precision category
 * Prevents assigning governorate centroids as exact organization coordinates.
 */
export type GeographicPrecision =
  | 'exact_address'       // Verified door-to-door or cadastral coordinate
  | 'approximate_locality'// Locality, street, or delegation centroid
  | 'governorate_centroid'// Only governorate is known; centroid kept separate
  | 'unknown';            // No valid geodata available

/**
 * Data provenance and traceability
 */
export type DataProvenance =
  | 'demonstration'       // Initial seed dataset for testing/prototyping
  | 'contributed'         // User field contribution awaiting verification
  | 'verified_field';     // Audited and corroborated with documentary evidence

export type AcquisitionMethod =
  | 'manual_contribution'
  | 'file_import'
  | 'web_scraping'
  | 'field_survey'
  | 'institutional_archive';

export type RelationshipType =
  | 'partner'
  | 'member_of'
  | 'funded_by'
  | 'incubated_by'
  | 'subsidiary_of'
  | 'parent_of'
  | 'network_member'
  | 'collaborator';

export interface HistoryEntry {
  id: string;
  timestamp: string;
  action: 'creation' | 'import' | 'update' | 'validation' | 'rejection' | 'merge';
  author: string;
  details: string;
  previousValues?: Record<string, any>;
}

export type CanonicalGeocodingPrecision =
  | 'exact_address'
  | 'city_centroid'
  | 'manual_drag';

export type CanonicalActorStatus =
  | 'pending'
  | 'needs_review'
  | 'validated';

export type CanonicalAcquisitionSource =
  | 'manual_creation'
  | 'csv_import'
  | 'open_budget'
  | 'external_contribution';

export interface SocialLinks {
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  youtube?: string;
}

export type ManagedSpaceType =
  | 'Salle de spectacle'
  | 'Galerie d\'exposition'
  | 'Studio d\'enregistrement'
  | 'Atelier'
  | 'Espace polyvalent';

export interface ManagedInfrastructureItem {
  id: string;
  nom_lieu: string;
  type_espace: ManagedSpaceType;
  capacite_accueil?: number;
  adresse_specifique?: string;
}

export type InitiativeRole =
  | 'Organisateur principal'
  | 'Coproducteur'
  | 'Partenaire technique'
  | 'Lieu d\'accueil';

export interface LinkedInitiativeItem {
  initiative_id: string;
  initiative_title: string;
  role: InitiativeRole;
}

export type PartnershipLinkType =
  | 'Financement / Bailleur'
  | 'Coproduction'
  | 'Réseau professionnel'
  | 'Fédération'
  | 'Partenariat institutionnel';

export interface ActorPartnershipItem {
  id?: string;
  target_actor_id: string;
  target_actor_name: string;
  type_lien: PartnershipLinkType;
  description?: string;
}

/**
 * Single Source of Truth — Modèle Canonique Unique ActorICC
 */
export interface ActorICC {
  id: string;
  nom: string;
  sigle_acronyme?: string;
  matricule_fiscal?: string;
  description?: string;
  typologie_organisation: OrganizationType;
  statut_juridique: LegalStatus;
  filiere_icc_principale: ICCSector;
  filieres_secondaires: ICCSector[];
  email?: string;
  telephone?: string;
  site_web?: string;
  reseaux_sociaux: SocialLinks;
  adresse_physique?: string;
  code_postal?: string;
  delegation?: string;
  gouvernorat: Governorate;
  latitude?: number;
  longitude?: number;
  geocoding_precision: CanonicalGeocodingPrecision;
  status: CanonicalActorStatus;
  source_acquisition: CanonicalAcquisitionSource;
  quality_score: number;
  infrastructures: ManagedInfrastructureItem[];
  initiatives_associees: LinkedInitiativeItem[];
  relations_partenariats: ActorPartnershipItem[];
}

/**
 * Core Actor Entity
 */
export interface ICCActor {
  id: string;
  officialName: string;
  alternativeName?: string;
  taxRegistrationNumber?: string; // Matricule fiscal / RNE
  description: string;
  website?: string;
  publicEmail?: string;
  publicPhone?: string;
  socialLinks?: SocialLinks;
  organizationType: OrganizationType;
  legalStatus: LegalStatus;
  mainSector: ICCSector;
  subsector?: string;
  secondarySectors?: ICCSector[];
  activities: string[];
  businessModel?: BusinessModel;
  governorate: Governorate;
  delegation?: string;
  locality?: string;
  postalCode?: string; // Code postal tunisien (4 chiffres)
  address?: string;
  latitude?: number;
  longitude?: number;
  geoPrecision: GeographicPrecision;
  geocodingPrecision?: 'exact_address' | 'city_level' | 'city_centroid' | 'manual_drag' | 'governorate_centroid' | 'unknown';
  approximateLatitude?: number;
  approximateLongitude?: number;
  qualityScore?: number;
  sourceUrl?: string;
  sourceReference?: string; // Document title, decree, official register citation
  isSourceVerified: boolean;
  collectionDate: string; // ISO string
  publicationDate?: string; // ISO string
  lastVerificationDate: string; // ISO string
  acquisitionMethod: AcquisitionMethod;
  sourceAcquisition?: CanonicalAcquisitionSource;
  canonicalStatus?: CanonicalActorStatus;
  confidenceLevel: ConfidenceLevel;
  validationStatus: ValidationStatus;
  dataProvenance: DataProvenance;
  isDemoData: boolean;
  notes?: string;
  tags?: string[];
  managedInfrastructures?: ManagedInfrastructureItem[];
  linkedInitiatives?: LinkedInitiativeItem[];
  linkedPartnerships?: ActorPartnershipItem[];
  history: HistoryEntry[];
}

/**
 * Cultural and Creative Infrastructure
 */
export interface Infrastructure {
  id: string;
  actorId?: string; // Parent organization
  actorName?: string;
  name: string;
  infrastructureType:
    | 'Salle de spectacle'
    | 'Cinéma'
    | 'Galerie d\'art'
    | 'Musée / Monument'
    | 'Tiers-lieu / Fablab'
    | 'Studio d\'enregistrement'
    | 'Atelier de création'
    | 'Bibliothèque / Médiathèque'
    | 'Centre culturel';
  capacity?: number;
  surfaceM2?: number;
  governorate: Governorate;
  delegation?: string;
  locality?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  geoPrecision: GeographicPrecision;
  publicAccess: boolean;
  equipment: string[];
  status: 'Opérationnel' | 'En rénovation' | 'En projet' | 'Fermé';
}

export type InitiativeTypology =
  | 'Festival'
  | 'Événement récurrent'
  | 'Biennale'
  | 'Exposition temporaire'
  | 'Appel à projets'
  | 'Résidence'
  | 'Autre';

export type InitiativeRecurrence =
  | 'Annuel'
  | 'Ponctuel'
  | 'Permanent'
  | 'Saison';

/**
 * Projects, Cultural Initiatives and Events (Fiche Initiative Culturelle)
 */
export interface ProjectEvent {
  id: string;
  title: string;
  eventType:
    | InitiativeTypology
    | 'Exposition'
    | 'Spectacle / Tournée'
    | 'Colloque / Forum'
    | 'Production';
  organizerActorId?: string;
  organizerName: string;
  sectors: ICCSector[];
  governorates: Governorate[];
  governorate?: Governorate;
  delegation?: string;
  locality?: string;
  address?: string;
  venue?: string;
  latitude?: number;
  longitude?: number;
  geoPrecision?: GeographicPrecision;
  startDate?: string;
  endDate?: string;
  programmingPeriod?: string;
  periodicity?: InitiativeRecurrence | 'Biennal' | 'Saisonnier';
  status: 'Confirmé' | 'En préparation' | 'Terminé' | 'Annulé';
  validationStatus?: ValidationStatus;
  description: string;
  budgetEstimatedTnd?: number;
  sourceUrl?: string;
  history?: HistoryEntry[];
}

export type CulturalInitiative = ProjectEvent;

/**
 * Funding and Support Mechanisms
 */
export interface FundingMechanism {
  id: string;
  name: string;
  fundingType:
    | 'Subvention publique'
    | 'Coopération internationale'
    | 'Fonds d\'amorçage / Capital risque'
    | 'Bourse de création'
    | 'Incubation / Accélération'
    | 'Mécénat privé';
  providerActorId?: string;
  providerName: string;
  targetedSectors: ICCSector[];
  maxAmountTnd?: number;
  eligibilityCriteria: string;
  deadline?: string;
  status: 'Ouvert' | 'En cours' | 'Clôturé' | 'Permanent';
  sourceUrl?: string;
}

/**
 * Relationships Between Actors
 */
export interface ActorRelationship {
  id: string;
  sourceActorId: string;
  sourceActorName: string;
  targetActorId: string;
  targetActorName: string;
  relationshipType: RelationshipType;
  description?: string;
  startDate?: string;
  endDate?: string;
  isCurrent: boolean;
}

/**
 * Training and Skills
 */
export interface TrainingSkill {
  id: string;
  providerActorId?: string;
  providerName: string;
  title: string;
  sector: ICCSector;
  degreeType:
    | 'Diplôme national'
    | 'Certificat professionnel'
    | 'Formation continue'
    | 'Masterclass'
    | 'Atelier pratique';
  durationMonths?: number;
  skillsAcquired: string[];
  targetAudience?: string;
}

/**
 * Data Contribution Record
 */
export interface ContributionRecord {
  id: string;
  actorId?: string;
  contributorName: string;
  contributorEmail?: string;
  contributorAffiliation?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  status: 'En attente' | 'Homologué' | 'Rejeté';
  notes?: string;
}

/**
 * Quality Auditing
 */
export interface QualityIssue {
  id: string;
  actorId: string;
  actorName: string;
  governorate: Governorate;
  type:
    | 'missing_coords'
    | 'missing_fields'
    | 'invalid_email'
    | 'invalid_url'
    | 'outdated_verification'
    | 'duplicate_suspect'
    | 'missing_source'
    | 'geo_inconsistency';
  severity: 'low' | 'medium' | 'high';
  field?: string;
  description: string;
  detectedAt: string;
}

/**
 * Duplicate Review Candidate Pair
 */
export interface DuplicateCandidatePair {
  id: string;
  actorA: ICCActor;
  actorB: ICCActor;
  similarityScore: number; // 0 to 1
  matchReasons: string[];
  status: 'pending' | 'resolved_merged' | 'resolved_separated';
  detectedAt: string;
}

/**
 * External Web and Registry Sources
 */
export interface WebSource {
  id: string;
  name: string;
  url: string;
  sourceType:
    | 'Portail institutionnel'
    | 'Média spécialisé'
    | 'Annuaire / Répertoire'
    | 'Réseau social'
    | 'Flux RSS'
    | 'Plateforme événementielle';
  sectors: ICCSector[];
  frequency: 'Quotidien' | 'Hebdomadaire' | 'Mensuel' | 'Ponctuel';
  lastCollectionDate?: string;
  status: 'Actif' | 'En veille' | 'Erreur de connexion' | 'En attente d extraction';
  extractedCount: number;
  notes?: string;
  keywords?: string[];
  contentHash?: string;
  lastStatusMessage?: string;
  discoveredFrom?: 'seed_2024' | 'catalogue_tfanen' | 'interaction_chat' | 'actor_registry' | 'rss_discovery' | 'manual';
}

export interface EcosystemNews {
  id: string;
  title: string;
  summary: string;
  category:
    | 'Appel à projets'
    | 'Opportunité de financement'
    | 'Événement / Festival'
    | 'Politique culturelle'
    | 'Étude / Rapport';
  sourceName: string;
  sourceUrl?: string;
  date: string;
  sectors: ICCSector[];
  governorates?: Governorate[];
  status: 'Vérifié' | 'En cours de diffusion';
}

export interface ImportPreviewItem {
  rawData: Record<string, any>;
  mappedActor: Partial<ICCActor>;
  isValid: boolean;
  errors: string[];
  warnings: string[];
  duplicateMatches: {
    actor: ICCActor;
    similarity: number;
    reason: string;
  }[];
  selected: boolean;
}

export interface ImportReport {
  id?: string;
  timestamp: string;
  filename: string;
  totalRows: number;
  validRows: number;
  warningRows: number;
  errorRows: number;
  duplicateCount: number;
  importedCount: number;
}

/**
 * Backend & Central Database Health Contracts
 */
export interface BackendHealthStatus {
  status: 'ok' | 'degraded' | 'error';
  serverTime: string;
  environment: string;
  supabase: {
    configured: boolean;
    status: 'connected' | 'not_configured' | 'connection_error';
    message: string;
    errorDetails?: string;
    latencyMs?: number;
    projectUrl?: string;
    actorCount?: number;
  };
  version: string;
}

export interface MigrationItemResult {
  id: string;
  name: string;
  status: 'migrated' | 'skipped' | 'error';
  reason?: string;
}

export interface MigrationReport {
  timestamp: string;
  totalLocal: number;
  migrated: number;
  skippedDuplicates: number;
  rejectedErrors: number;
  details: MigrationItemResult[];
}

export interface CentralSyncStatus {
  mode: 'local' | 'central';
  isSupabaseConfigured: boolean;
  isConnected: boolean;
  lastCheckTimestamp?: string;
  lastSyncTimestamp?: string;
  localActorCount: number;
  centralActorCount: number;
  latencyMs?: number;
  lastError?: string;
}

/**
 * Economic Intelligence : Types de flux financiers et décaissements (EI-05A/B)
 */
export type DisbursementEntryType =
  | 'standard'
  | 'ajustement_positif'
  | 'ajustement_negatif'
  | 'storno_annulation'
  | 'remboursement_trop_percu';

export interface DisbursementInput {
  operationId: string;
  allocationId: string;
  entryType: DisbursementEntryType;
  amountTnd: number;
  disbursementDate: string;
  documentReference: string;
  originalCurrency?: string;
  originalAmount?: number | null;
  exchangeRate?: number;
  exchangeRateDate?: string | null;
  exchangeRateSource?: string | null;
  reversalOfId?: string | null;
  correctionReason?: string | null;
  notes?: string | null;
  sourceId?: string | null;
  dataProvenance?: 'contributed' | 'verified_field' | 'official_archive';
  confidenceLevel?: 'Faible' | 'Moyen' | 'Élevé' | 'Certifié';
  verificationStatus?: 'en_attente' | 'verifie' | 'rejete';
}

export interface DisbursementReceipt {
  success: boolean;
  idempotentReplay?: boolean;
  disbursementId: string;
  allocationId: string;
  entryType: DisbursementEntryType;
  amountTnd: number;
  previousNetTnd: number;
  newNetTnd: number;
  ceilingTnd: number;
  disbursementState: 'non_decaisse' | 'en_cours' | 'solde' | 'annule';
  auditId?: string;
  message?: string;
}

/**
 * Economic Intelligence : Enregistrement annuel d'un acteur (003 actor_economic_records)
 */
export interface ActorEconomicRecord {
  id: string;
  actorId: string;
  fiscalYear: number;
  calendarYear: number;
  periodStartDate: string;
  periodEndDate: string;
  revenueTnd: number | null;
  exportRevenueTnd: number | null;
  addedValueTnd: number | null;
  addedValueType: 'observed' | 'declared' | 'calculated' | null;
  operatingBudgetTnd: number | null;
  investmentBudgetTnd: number | null;
  permanentEmployeesCount: number | null;
  temporaryEmployeesCount: number | null;
  femaleEmployeesCount: number | null;
  maleEmployeesCount: number | null;
  totalFteCount: number | null;
  currencyConversionType: 'native_tnd' | 'converted_documented' | 'historical_archive_rate_unknown';
  originalCurrency: string;
  originalRevenue: number | null;
  exchangeRate: number | null;
  exchangeRateDate: string | null;
  sourceId: string | null;
  documentReference: string;
  verificationStatus: 'en_attente' | 'verifie' | 'rejete';
  confidenceLevel: 'Faible' | 'Moyen' | 'Élevé' | 'Certifié';
  dataProvenance: 'contributed' | 'verified_field' | 'official_archive';
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Economic Intelligence : Ligne de décaissement (003/004 funding_disbursements)
 */
export interface FundingDisbursementRow {
  id: string;
  allocationId: string;
  disbursementDate: string;
  fiscalYear: number;
  calendarYear: number;
  entryType: DisbursementEntryType;
  reversalOfId: string | null;
  correctionReason: string | null;
  amountTnd: number;
  originalCurrency: string;
  originalAmount: number | null;
  exchangeRate: number;
  exchangeRateDate: string | null;
  exchangeRateSource: string | null;
  sourceId: string | null;
  documentReference: string;
  collectionDate: string;
  createdBy: string;
  verificationStatus: 'en_attente' | 'verifie' | 'rejete';
  confidenceLevel: 'Faible' | 'Moyen' | 'Élevé' | 'Certifié';
  dataProvenance: 'contributed' | 'verified_field' | 'official_archive';
  notes: string | null;
  createdAt: string;
}

/**
 * Economic Intelligence : Convention de financement (003 funding_allocations)
 */
export interface FundingAllocation {
  id: string;
  funderActorId: string;
  funderName?: string;
  fundingMechanismId: string | null;
  fundingMechanismName?: string | null;
  beneficiaryActorId: string | null;
  beneficiaryActorName?: string | null;
  beneficiaryProjectId: string | null;
  beneficiaryProjectName?: string | null;
  externalBeneficiaryName: string | null;
  filiereSector: string | null;
  territoryGovernorate: string | null;
  requestedAmountTnd: number | null;
  announcedAmountTnd: number | null;
  awardedAmountTnd: number | null;
  contractedAmountTnd: number | null;
  originalCurrency: string;
  originalAmount: number | null;
  exchangeRate: number;
  exchangeRateDate: string | null;
  exchangeRateSource: string | null;
  allocationDate: string;
  fiscalYear: number;
  calendarYear: number;
  administrativeStatus: 'depose' | 'en_instruction' | 'approuve' | 'rejete';
  contractualStatus: 'en_attente_signature' | 'conventionne' | 'avenant_en_cours';
  disbursementState: 'non_decaisse' | 'en_cours' | 'solde' | 'annule';
  varianceReason: string | null;
  sourceId: string | null;
  documentReference: string;
  verificationStatus: 'en_attente' | 'verifie' | 'rejete';
  confidenceLevel: 'Faible' | 'Moyen' | 'Élevé' | 'Certifié';
  dataProvenance: 'contributed' | 'verified_field' | 'official_archive';
  disbursements?: FundingDisbursementRow[];
  netDisbursedTnd?: number;
  executionRatePct?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Paramètres de filtrage pour les analyses économiques
 */
export interface EconomicFilterParams {
  year?: number | null;
  sector?: string | null;
  governorate?: string | null;
  mechanismId?: string | null;
}

/**
 * Vue d'ensemble macro-économique des ICC (GET /api/v1/economic/overview)
 */
export interface EconomicOverview {
  kAnonymityThreshold: number;
  filtersApplied: {
    year: number | null;
    sector: string | null;
    governorate: string | null;
    mechanismId: string | null;
  };
  totals: {
    requestedAmountTnd: number | null;
    announcedAmountTnd: number | null;
    awardedAmountTnd: number | null;
    contractedAmountTnd: number | null;
    netDisbursedTnd: number | null;
    globalExecutionRatePct: number | null;
    allocationsCount: number;
    distinctBeneficiariesCount: number;
    distinctProjectsCount: number;
    distinctFundersCount: number;
    totalDeclaredFte: number | null;
    totalPermanentEmployees: number | null;
    totalTemporaryEmployees: number | null;
    femaleEmployees: number | null;
    maleEmployees: number | null;
    isMasked?: boolean;
    maskingReason?: string;
  };
  bySector: Array<{
    sector: string;
    allocationsCount: number;
    distinctBeneficiariesCount: number;
    awardedAmountTnd: number | null;
    contractedAmountTnd: number | null;
    netDisbursedTnd: number | null;
    executionRatePct: number | null;
    declaredFte: number | null;
    isMasked: boolean;
    maskingReason?: string;
  }>;
  byTerritory: Array<{
    governorate: string;
    allocationsCount: number;
    distinctBeneficiariesCount: number;
    awardedAmountTnd: number | null;
    contractedAmountTnd: number | null;
    netDisbursedTnd: number | null;
    executionRatePct: number | null;
    isMasked: boolean;
    maskingReason?: string;
  }>;
  byMechanism: Array<{
    mechanismId: string;
    mechanismName: string;
    allocationsCount: number;
    distinctBeneficiariesCount?: number;
    awardedAmountTnd: number | null;
    contractedAmountTnd: number | null;
    netDisbursedTnd: number | null;
    executionRatePct: number | null;
    isMasked?: boolean;
    maskingReason?: string;
  }>;
  annualTimeline: Array<{
    year: number;
    distinctBeneficiariesCount?: number;
    isFundingMasked?: boolean;
    maskingReason?: string;
    awardedAmountTnd: number | null;
    contractedAmountTnd: number | null;
    netDisbursedTnd: number | null;
    cumulativeRevenueTnd: number | null;
    observedActorsWithRevenueCount: number;
    isRevenueMasked: boolean;
    allocationsCount: number;
  }>;
  metadata: {
    calculatedAt: string;
    confidentialityBypassed: boolean;
    schemaPending?: boolean;
    schemaNotice?: string;
    localFallback?: boolean;
    localNotice?: string;
    indicatorFormulas: Record<string, string>;
  };
}

/**
 * Profil économique confidentiel d'un acteur (GET /api/v1/actors/:id/economic)
 */
export interface ActorEconomicProfile {
  actor: {
    id: string;
    officialName: string;
    mainSector: string;
    governorate: string;
    legalStatus: string;
    organizationType: string;
    taxRegistrationNumber?: string;
  };
  summary: {
    totalFundingAwardedTnd: number;
    totalFundingContractedTnd: number;
    totalFundingNetDisbursedTnd: number;
    executionRatePct: number | null;
    asBeneficiaryAllocationsCount: number;
    asFunderAllocationsCount: number;
    latestRevenueTnd: number | null;
    latestFiscalYear: number | null;
    latestTotalFte: number | null;
  };
  economicRecords: ActorEconomicRecord[];
  fundingAsBeneficiary: FundingAllocation[];
  fundingAsFunder: FundingAllocation[];
  metadata: {
    accessedBy: string;
    accessedAt: string;
    auditLogged: boolean;
    schemaPending?: boolean;
    schemaNotice?: string;
  };
}

