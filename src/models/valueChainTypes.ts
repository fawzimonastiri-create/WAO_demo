/**
 * Modèles TypeScript du Template ICC VALUE CHAIN & SYNERGIES ANALYSIS
 * et de l'Agent de Collecte Internet + Chat Admin.
 *
 * Respecte strictement les règles d'analyse :
 * - Traçabilité des sources (document, URL, page/section)
 * - Qualification obligatoire de chaque information
 * - Rigueur économique (séparation stricte des natures de flux, unités, périodes, observé vs estimé)
 */

export type EvidenceStatus =
  | 'Fait documenté'
  | "Déclaration d'acteur"
  | 'Interprétation analytique'
  | 'Hypothèse à vérifier'
  | 'Information absente';

export type RelationEvidenceStatus =
  | 'Documentée'
  | 'Déclarée par un acteur'
  | "Déduite de l'analyse"
  | 'Hypothétique ou à vérifier';

export interface QualifiedEntry<T = string> {
  value: T;
  status: EvidenceStatus;
  sources: string[];
  note?: string;
}

export interface ContradictionSignal {
  id: string;
  section: string;
  description: string;
  claimA: string;
  sourceA: string;
  claimB: string;
  sourceB: string;
  detectedAt: string;
  resolved: boolean;
  resolutionNote?: string;
}

export interface CollectedSourceDocument {
  id: string;
  title: string;
  url?: string;
  sourceType: 'web_search' | 'web_page' | 'observatory_db' | 'admin_chat' | 'uploaded_document';
  retrievedAt: string;
  excerpt: string;
  reliability: 'haute' | 'moyenne' | 'a_verifier';
  citationsCount: number;
  tags?: string[];
}

export interface AgentGapItem {
  id: string;
  section: string;
  partNumber: number;
  title: string;
  description: string;
  priority: 'haute' | 'moyenne' | 'basse';
  suggestedWebQuery: string;
  adminQuestion: string;
  resolved: boolean;
}

export interface AgentChatMessage {
  id: string;
  sender: 'admin' | 'agent' | 'system';
  text: string;
  timestamp: string;
  evidenceStatus?: EvidenceStatus;
  sources?: string[];
  appliedUpdatesSummary?: string[];
  suggestedQuestions?: string[];
  webQueriesExecuted?: string[];
}

export interface WebCollectionRun {
  id: string;
  startedAt: string;
  completedAt: string;
  queries: string[];
  urlsAttempted: string[];
  urlsSucceeded: string[];
  urlsFailed: Array<{ url: string; reason: string }>;
  engine: 'gemini_google_search' | 'direct_http_fetch' | 'hybrid';
  itemsExtracted: number;
  contradictionsFound: number;
  summary: string;
  error?: string;
}

// ============================================================================
// PARTIE 1 — CADRAGE DE LA FILIÈRE
// ============================================================================
export interface ValueChainPart1 {
  identification: {
    filiereEtudiee: string;
    territoire: string;
    periodeReference: string;
    perimetreGeographique: string;
    perimetreEconomique: string;
    documentsAnalyses: string[];
    dateAnalyse: string;
  };
  definition: {
    definitionFiliere: QualifiedEntry<string>;
    principalesActivites: QualifiedEntry<string[]>;
    produitsServicesExperiences: QualifiedEntry<string[]>;
    specificitesEconomiquesCreatives: QualifiedEntry<string>;
    relationsAutresFilieresICC: QualifiedEntry<string[]>;
  };
  caracteristiques: {
    organisationGenerale: QualifiedEntry<string>;
    niveauStructuration: QualifiedEntry<string>;
    diversiteActeurs: QualifiedEntry<string>;
    modesProduction: QualifiedEntry<string>;
    principauxMarches: QualifiedEntry<string>;
    specificitesTerritoriales: QualifiedEntry<string>;
    contraintesReglementaires: QualifiedEntry<string>;
  };
}

// ============================================================================
// PARTIE 2 — STRUCTURE DE LA CHAÎNE DE VALEUR
// ============================================================================
export interface ValueChainStage {
  id: string;
  order: number;
  etape: string;
  fonctionPrincipale: string;
  activites: string[];
  acteursConcernes: string[];
  valeurCreee: string;
  produitOuResultat: string;
  ressourcesNecessaires: string[];
  competencesMobilisees: string[];
  coutsOuInvestissementsConnus: string;
  revenusOuValorisationsPossibles: string;
  dependancesAutresEtapes: string[];
  maillonsManquants: string[];
  evidenceStatus: EvidenceStatus;
  sources: string[];
}

export type TransversalFunctionType =
  | 'Formation et développement des compétences'
  | 'Financement et investissement'
  | 'Accompagnement et incubation'
  | 'Technologie et outils numériques'
  | 'Communication et marketing'
  | 'Gestion des droits et propriété intellectuelle'
  | 'Logistique et infrastructures'
  | 'Recherche et développement'
  | 'Institutions et réglementation';

export interface TransversalFunctionItem {
  id: string;
  fonction: TransversalFunctionType | string;
  acteursImpliques: string[];
  contributionChaine: string;
  lacunesIdentifiees: string;
  evidenceStatus: EvidenceStatus;
  sources: string[];
}

export interface ValueChainPart2 {
  etapes: ValueChainStage[];
  fonctionsTransversales: TransversalFunctionItem[];
}

// ============================================================================
// PARTIE 3 — CARTOGRAPHIE DES ACTEURS
// ============================================================================
export type ActorChainCategory =
  | 'Créateurs et auteurs'
  | 'Producteurs et entreprises créatives'
  | 'Fournisseurs et prestataires'
  | 'Intermédiaires et agents'
  | 'Distributeurs et diffuseurs'
  | 'Plateformes et opérateurs numériques'
  | 'Lieux et infrastructures'
  | 'Organismes de formation'
  | 'Financeurs et investisseurs'
  | 'Institutions publiques'
  | "Structures d'accompagnement"
  | 'Publics, clients et communautés';

export interface ValueChainActorSheet {
  id: string;
  linkedObservatoryActorId?: string;
  nomActeur: string;
  categorie: ActorChainCategory | string;
  fonctionDansChaine: string;
  etapePrincipale: string;
  activites: string[];
  ressourcesMobilisees: string[];
  competences: string[];
  produitsOuServices: string[];
  clientsOuBeneficiaires: string[];
  partenaires: string[];
  sourcesRevenusConnues: string[];
  dependances: string[];
  contributionCreationValeur: string;
  roleStructurel:
    | 'Acteur dominant'
    | 'Acteur intermédiaire'
    | 'Acteur émergent'
    | 'Acteur indispensable peu visible'
    | 'Standard';
  evidenceStatus: EvidenceStatus;
  sourcesDocumentaires: string[];
}

export interface ValueChainPart3 {
  categoriesIdentifiees: string[];
  fichesActeurs: ValueChainActorSheet[];
  synthesePositionnement: {
    acteursDominants: string[];
    acteursIntermediaires: string[];
    acteursEmergents: string[];
    acteursIndispensablesPeuVisibles: string[];
    fonctionsInsuffisammentRepresentees: string[];
  };
}

// ============================================================================
// PARTIE 4 — INTERACTIONS ET FLUX ENTRE ACTEURS
// ============================================================================
export type InteractionRelationType =
  | 'Commerciale'
  | 'Sous-traitance'
  | 'Production'
  | 'Partenariat'
  | 'Financement'
  | 'Distribution'
  | 'Formation'
  | 'Institutionnelle'
  | 'Partage de ressources'
  | 'Coopération territoriale';

export interface InteractionMatrixRow {
  id: string;
  acteurEmetteur: string;
  acteurDestinataire: string;
  typeRelation: InteractionRelationType | string;
  ressourceEchangee: string;
  objectif: string;
  frequence: string;
  intensite?: string; // Renseignée uniquement si mesurée ou documentée
  evidenceStatus: RelationEvidenceStatus;
  sources: string[];
}

export interface ValueChainPart4 {
  analyseRelations: QualifiedEntry<string>;
  matriceInteractions: InteractionMatrixRow[];
  analyseDependances: {
    acteursClesFiliere: QualifiedEntry<string[]>;
    relationsSansAlternative: QualifiedEntry<string[]>;
    dependancesEconomiquesTech: QualifiedEntry<string[]>;
    situationsConcentration: QualifiedEntry<string[]>;
    relationsFragilisantes: QualifiedEntry<string[]>;
    possibilitesCooperation: QualifiedEntry<string[]>;
  };
}

// ============================================================================
// PARTIE 5 — FLUX ÉCONOMIQUES ET FINANCIERS
// ============================================================================
export type FinancialFlowCategory =
  | 'financement'
  | 'revenu'
  | 'budget_previsionnel'
  | 'depense_realisee'
  | 'investissement'
  | 'chiffre_affaires';

export type FinancialFlowLifecycleStatus =
  | 'sollicité'
  | 'annoncé'
  | 'accordé'
  | 'engagé'
  | 'décaissé'
  | 'investi'
  | 'observé'
  | 'estimé';

export interface FinancialFlowRow {
  id: string;
  financeurOuPayeur: string;
  beneficiaire: string;
  categorieFlux: FinancialFlowCategory;
  natureFlux: string;
  montant: number | null;
  uniteMonetaire: string; // Ex: TND, EUR, USD
  periode: string;
  statut: FinancialFlowLifecycleStatus | string;
  isObservedVsEstimate: 'donnee_observee' | 'estimation';
  evidenceStatus: EvidenceStatus;
  source: string;
  note?: string;
}

export interface ValueChainPart5 {
  typologieFlux: {
    fluxFinancement: QualifiedEntry<string[]>;
    fluxRevenus: QualifiedEntry<string[]>;
    fluxRessources: QualifiedEntry<string[]>;
    fluxValeurImmaterielle: QualifiedEntry<string[]>;
  };
  matriceFluxFinanciers: FinancialFlowRow[];
  circulationValeur: {
    ouValeurEstCreee: QualifiedEntry<string>;
    ouValeurEstTransformee: QualifiedEntry<string>;
    quiCapteValeur: QualifiedEntry<string>;
    quiSupporteCoutsEtRisques: QualifiedEntry<string>;
    pouvoirNegociation: QualifiedEntry<string>;
    retentionFiliereVsFuite: QualifiedEntry<string>;
    desequilibresContributionRemuneration: QualifiedEntry<string>;
    analyseQuantitativeNote: string;
    analyseQualitativeNote: string;
  };
}

// ============================================================================
// PARTIE 6 — SYNERGIES ET FACTEURS DE RÉUSSITE
// ============================================================================
export type SynergyCategory =
  | 'Synergies de ressources'
  | 'Synergies de production'
  | 'Synergies commerciales'
  | 'Synergies de financement'
  | 'Synergies territoriales'
  | 'Synergies créatives';

export interface SynergyAnalysisSheet {
  id: string;
  categorie: SynergyCategory;
  synergieIdentifiee: string;
  estExistante: boolean; // true = existante, false = potentielle
  acteursImpliques: string[];
  besoinInitial: string;
  ressourcesComplementaires: string[];
  formeCooperation: string;
  mecanismeCreationValeur: string;
  beneficesParActeur: string[];
  beneficesCollectifs: string;
  conditionsFonctionnement: string[];
  risques: string[];
  resultatsDocumentes: string;
  potentielReproduction: string;
  evidenceStatus: EvidenceStatus;
  sources: string[];
}

export interface SynergySuccessCase {
  id: string;
  titreCas: string;
  besoinInitial: string;
  acteursAssocies: string[];
  complementariteRessources: string;
  mecanismeCooperation: string;
  modeleEconomique: string;
  repartitionCoutsRevenusRisques: string;
  resultatsObserves: string;
  facteursReussiteDocumentes: string[];
  hypothesesExplicatives: string[];
  conditionsReproduction: string[];
  sources: string[];
}

export interface ValueChainPart6 {
  fichesSynergies: SynergyAnalysisSheet[];
  modelesReussite: SynergySuccessCase[];
}

// ============================================================================
// PARTIE 7 — DIAGNOSTIC STRATÉGIQUE
// ============================================================================
export interface PriorityIssueRow {
  id: string;
  enjeu: string;
  causeIdentifiee: string;
  acteursConcernes: string[];
  consequence: string;
  priorite: 'Critique' | 'Haute' | 'Moyenne' | 'Basse';
  evidenceStatus: EvidenceStatus;
  sources: string[];
}

export interface ValueChainPart7 {
  forces: QualifiedEntry<string[]>;
  faiblessesRuptures: {
    maillonsSousDeveloppes: string[];
    problemesCoordination: string[];
    difficultesFinancement: string[];
    coutsExcessifs: string[];
    deficitsCompetences: string[];
    problemesAccesMarches: string[];
    dependancesCritiques: string[];
    evidenceStatus: EvidenceStatus;
    sources: string[];
  };
  opportunitesSynergies: QualifiedEntry<string[]>;
  risquesVulnerabilites: {
    economiques: string[];
    organisationnels: string[];
    technologiques: string[];
    institutionnels: string[];
    evidenceStatus: EvidenceStatus;
    sources: string[];
  };
  enjeuxPrioritaires: PriorityIssueRow[];
}

// ============================================================================
// PARTIE 8 — MODÈLES DE SUCCÈS ET RECOMMANDATIONS
// ============================================================================
export interface SuccessModelSheet {
  id: string;
  nomModele: string;
  typeCooperation:
    | 'Modèle de mutualisation'
    | 'Modèle de co-production'
    | 'Modèle de plateforme'
    | 'Modèle de coopération territoriale'
    | 'Modèle de financement collectif'
    | "Modèle d'intégration verticale"
    | 'Modèle de coopération inter-filières'
    | string;
  filiere: string;
  acteurs: string[];
  besoinAuquelIlRepond: string;
  organisation: string;
  mecanismeCooperation: string;
  modeleEconomique: string;
  sourcesRevenus: string[];
  repartitionValeur: string;
  resultatsDocumentes: string;
  facteursClesSucces: string[];
  limites: string[];
  conditionsTransferabilite: string[];
  evidenceStatus: EvidenceStatus;
  sources: string[];
}

export interface StrategicRecommendation {
  id: string;
  niveau: 'acteur' | 'filiere' | 'ecosysteme';
  problemeCible: string;
  actionProposee: string;
  acteursConcernes: string[];
  synergieRecherchee: string;
  resultatAttendu: string;
  indicateurSuivi: string;
  priorite: 'Haute' | 'Moyenne' | 'Long terme';
  evidenceStatus: EvidenceStatus;
}

export interface ValueChainPart8 {
  modelesCooperationPertinents: string[];
  fichesModelesSucces: SuccessModelSheet[];
  recommandations: StrategicRecommendation[];
}

// ============================================================================
// PARTIE 9 — SYNTHÈSE FINALE
// ============================================================================
export interface ValueChainPart9 {
  q1FonctionnementReel: string;
  q2ActeursStructurants: string;
  q3PrincipalesInteractions: string;
  q4CirculationFinancementsRevenus: string;
  q5CreationEtCaptationValeur: string;
  q6SynergiesPerformance: string;
  q7ModelesReussite: string;
  q8PrincipauxBlocages: string;
  q9OpportunitesCooperation: string;
  q10ActionsRenforcementDurable: string;
  representationSynthetique: string;
  evidenceStatus: EvidenceStatus;
}

// ============================================================================
// DOSSIER COMPLET DE L'AGENT ICC VALUE CHAIN & SYNERGIES
// ============================================================================
export interface ValueChainDossier {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  completenessScore: number; // 0 à 100
  partie1: ValueChainPart1;
  partie2: ValueChainPart2;
  partie3: ValueChainPart3;
  partie4: ValueChainPart4;
  partie5: ValueChainPart5;
  partie6: ValueChainPart6;
  partie7: ValueChainPart7;
  partie8: ValueChainPart8;
  partie9: ValueChainPart9;
  sourcesDocumentaires: CollectedSourceDocument[];
  contradictions: ContradictionSignal[];
  donneesManquantes: string[];
  gaps: AgentGapItem[];
  chatHistory: AgentChatMessage[];
  collectionRuns: WebCollectionRun[];
}

export interface AgentPatchPayload {
  partie1?: Partial<ValueChainPart1>;
  etapes?: ValueChainStage[];
  fonctionsTransversales?: TransversalFunctionItem[];
  fichesActeurs?: ValueChainActorSheet[];
  matriceInteractions?: InteractionMatrixRow[];
  matriceFluxFinanciers?: FinancialFlowRow[];
  fichesSynergies?: SynergyAnalysisSheet[];
  modelesReussite?: SynergySuccessCase[];
  forces?: QualifiedEntry<string[]>;
  opportunitesSynergies?: QualifiedEntry<string[]>;
  enjeuxPrioritaires?: PriorityIssueRow[];
  fichesModelesSucces?: SuccessModelSheet[];
  recommandations?: StrategicRecommendation[];
  partie9?: Partial<ValueChainPart9>;
  contradictions?: ContradictionSignal[];
  donneesManquantes?: string[];
}
