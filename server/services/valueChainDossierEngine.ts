import {
  ActorChainCategory,
  AgentGapItem,
  AgentPatchPayload,
  CollectedSourceDocument,
  ContradictionSignal,
  EvidenceStatus,
  FinancialFlowCategory,
  FinancialFlowRow,
  InteractionMatrixRow,
  PriorityIssueRow,
  QualifiedEntry,
  RelationEvidenceStatus,
  StrategicRecommendation,
  SuccessModelSheet,
  SynergyAnalysisSheet,
  SynergySuccessCase,
  TransversalFunctionItem,
  ValueChainActorSheet,
  ValueChainDossier,
  ValueChainStage,
} from '../../src/models/valueChainTypes';
import type {
  ActorRelationship,
  FundingMechanism,
  ICCActor,
  Infrastructure,
  ProjectEvent,
  WebSource,
} from '../../src/models/types';

const VALID_EVIDENCE_STATUSES: EvidenceStatus[] = [
  'Fait documenté',
  "Déclaration d'acteur",
  'Interprétation analytique',
  'Hypothèse à vérifier',
  'Information absente',
];

const VALID_RELATION_STATUSES: RelationEvidenceStatus[] = [
  'Documentée',
  'Déclarée par un acteur',
  "Déduite de l'analyse",
  'Hypothétique ou à vérifier',
];

export function normalizeEvidenceStatus(status?: string, fallback: EvidenceStatus = 'Hypothèse à vérifier'): EvidenceStatus {
  if (!status) return fallback;
  const found = VALID_EVIDENCE_STATUSES.find((s) => s.toLowerCase() === status.trim().toLowerCase());
  return found || fallback;
}

export function normalizeRelationStatus(
  status?: string,
  fallback: RelationEvidenceStatus = 'Hypothétique ou à vérifier'
): RelationEvidenceStatus {
  if (!status) return fallback;
  const found = VALID_RELATION_STATUSES.find((s) => s.toLowerCase() === status.trim().toLowerCase());
  return found || fallback;
}

function emptyQualifiedString(note?: string): QualifiedEntry<string> {
  return {
    value: '',
    status: 'Information absente',
    sources: [],
    note,
  };
}

function emptyQualifiedList(): QualifiedEntry<string[]> {
  return {
    value: [],
    status: 'Information absente',
    sources: [],
  };
}

export function createInitialDossier(params: {
  id?: string;
  filiere: string;
  territoire?: string;
  periodeReference?: string;
  perimetreGeographique?: string;
  perimetreEconomique?: string;
  title?: string;
}): ValueChainDossier {
  const now = new Date().toISOString();
  const id = params.id || `vc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const territoire = params.territoire || 'Tunisie';
  const periodeReference = params.periodeReference || String(new Date().getFullYear());

  const dossier: ValueChainDossier = {
    id,
    title: params.title || `${params.filiere} — ${territoire}`,
    createdAt: now,
    updatedAt: now,
    completenessScore: 0,
    partie1: {
      identification: {
        filiereEtudiee: params.filiere,
        territoire,
        periodeReference,
        perimetreGeographique: params.perimetreGeographique || territoire,
        perimetreEconomique: params.perimetreEconomique || 'Acteurs marchands, associatifs et publics de la filière',
        documentsAnalyses: [],
        dateAnalyse: now.slice(0, 10),
      },
      definition: {
        definitionFiliere: emptyQualifiedString(),
        principalesActivites: emptyQualifiedList(),
        produitsServicesExperiences: emptyQualifiedList(),
        specificitesEconomiquesCreatives: emptyQualifiedString(),
        relationsAutresFilieresICC: emptyQualifiedList(),
      },
      caracteristiques: {
        organisationGenerale: emptyQualifiedString(),
        niveauStructuration: emptyQualifiedString(),
        diversiteActeurs: emptyQualifiedString(),
        modesProduction: emptyQualifiedString(),
        principauxMarches: emptyQualifiedString(),
        specificitesTerritoriales: emptyQualifiedString(),
        contraintesReglementaires: emptyQualifiedString(),
      },
    },
    partie2: {
      etapes: [],
      fonctionsTransversales: [],
    },
    partie3: {
      categoriesIdentifiees: [],
      fichesActeurs: [],
      synthesePositionnement: {
        acteursDominants: [],
        acteursIntermediaires: [],
        acteursEmergents: [],
        acteursIndispensablesPeuVisibles: [],
        fonctionsInsuffisammentRepresentees: [],
      },
    },
    partie4: {
      analyseRelations: emptyQualifiedString(),
      matriceInteractions: [],
      analyseDependances: {
        acteursClesFiliere: emptyQualifiedList(),
        relationsSansAlternative: emptyQualifiedList(),
        dependancesEconomiquesTech: emptyQualifiedList(),
        situationsConcentration: emptyQualifiedList(),
        relationsFragilisantes: emptyQualifiedList(),
        possibilitesCooperation: emptyQualifiedList(),
      },
    },
    partie5: {
      typologieFlux: {
        fluxFinancement: emptyQualifiedList(),
        fluxRevenus: emptyQualifiedList(),
        fluxRessources: emptyQualifiedList(),
        fluxValeurImmaterielle: emptyQualifiedList(),
      },
      matriceFluxFinanciers: [],
      circulationValeur: {
        ouValeurEstCreee: emptyQualifiedString(),
        ouValeurEstTransformee: emptyQualifiedString(),
        quiCapteValeur: emptyQualifiedString(),
        quiSupporteCoutsEtRisques: emptyQualifiedString(),
        pouvoirNegociation: emptyQualifiedString(),
        retentionFiliereVsFuite: emptyQualifiedString(),
        desequilibresContributionRemuneration: emptyQualifiedString(),
        analyseQuantitativeNote: 'Données quantitatives insuffisantes à ce stade (aucun chiffre artificiel produit).',
        analyseQualitativeNote: '',
      },
    },
    partie6: {
      fichesSynergies: [],
      modelesReussite: [],
    },
    partie7: {
      forces: emptyQualifiedList(),
      faiblessesRuptures: {
        maillonsSousDeveloppes: [],
        problemesCoordination: [],
        difficultesFinancement: [],
        coutsExcessifs: [],
        deficitsCompetences: [],
        problemesAccesMarches: [],
        dependancesCritiques: [],
        evidenceStatus: 'Information absente',
        sources: [],
      },
      opportunitesSynergies: emptyQualifiedList(),
      risquesVulnerabilites: {
        economiques: [],
        organisationnels: [],
        technologiques: [],
        institutionnels: [],
        evidenceStatus: 'Information absente',
        sources: [],
      },
      enjeuxPrioritaires: [],
    },
    partie8: {
      modelesCooperationPertinents: [],
      fichesModelesSucces: [],
      recommandations: [],
    },
    partie9: {
      q1FonctionnementReel: '',
      q2ActeursStructurants: '',
      q3PrincipalesInteractions: '',
      q4CirculationFinancementsRevenus: '',
      q5CreationEtCaptationValeur: '',
      q6SynergiesPerformance: '',
      q7ModelesReussite: '',
      q8PrincipauxBlocages: '',
      q9OpportunitesCooperation: '',
      q10ActionsRenforcementDurable: '',
      representationSynthetique: '',
      evidenceStatus: 'Information absente',
    },
    sourcesDocumentaires: [],
    contradictions: [],
    donneesManquantes: [],
    gaps: [],
    chatHistory: [
      {
        id: `msg-init-${Date.now()}`,
        sender: 'agent',
        timestamp: now,
        text:
          `Dossier initialisé pour la filière « ${params.filiere} » (${territoire}, période ${periodeReference}).\n\n` +
          `Je peux maintenant :\n` +
          `1. Lancer une collecte automatisée sur Internet (recherche web ciblée + extraction d'URLs) pour documenter la chaîne de valeur, les acteurs, les relations et les flux financiers.\n` +
          `2. Importer les acteurs et sources déjà présents dans l'Observatoire.\n` +
          `3. Vous poser des questions ciblées dans ce chat admin pour combler les maillons manquants et qualifier chaque information.`,
        suggestedQuestions: [
          `Quels sont les documents de référence ou sites clés pour ${params.filiere} ?`,
          `Quelles étapes concrètes constituent la chaîne de valeur de cette filière sur le territoire ${territoire} ?`,
          `Quels acteurs dominants ou intermédiaires sont déjà connus ?`,
        ],
      },
    ],
    collectionRuns: [],
  };

  return refreshDossierMetrics(dossier);
}

/**
 * Calcule les lacunes (gaps) et le score de complétude (0-100) selon les 9 parties du template.
 */
export function computeDossierGaps(dossier: ValueChainDossier): {
  gaps: AgentGapItem[];
  completenessScore: number;
  donneesManquantes: string[];
} {
  const gaps: AgentGapItem[] = [];
  const filiere = dossier.partie1.identification.filiereEtudiee;
  const territoire = dossier.partie1.identification.territoire;

  let earnedPoints = 0;
  const totalPoints = 100;

  // Partie 1 (15 pts)
  if (dossier.partie1.definition.definitionFiliere.value.trim()) {
    earnedPoints += 8;
  } else {
    gaps.push({
      id: 'gap-p1-def',
      partNumber: 1,
      section: '1.2 Définition de la filière',
      title: 'Définition et périmètre de la filière manquants',
      description: 'Aucune définition documentée des activités, produits/services et spécificités créatives.',
      priority: 'haute',
      suggestedWebQuery: `"${filiere}" ${territoire} filière définition activités marché`,
      adminQuestion: `Quelle est la définition opérationnelle de la filière « ${filiere} » sur ${territoire} et quels en sont les principaux produits/services ?`,
      resolved: false,
    });
  }

  if (
    dossier.partie1.caracteristiques.organisationGenerale.value.trim() ||
    dossier.partie1.caracteristiques.contraintesReglementaires.value.trim()
  ) {
    earnedPoints += 7;
  } else {
    gaps.push({
      id: 'gap-p1-carac',
      partNumber: 1,
      section: '1.3 Principales caractéristiques',
      title: 'Caractéristiques structurantes et contraintes réglementaires',
      description: 'Niveau de structuration, modes de production et cadre réglementaire non documentés.',
      priority: 'moyenne',
      suggestedWebQuery: `"${filiere}" ${territoire} cadre réglementaire structuration marché`,
      adminQuestion: `Quelles sont les contraintes réglementaires ou institutionnelles majeures qui pèsent sur « ${filiere} » en ${territoire} ?`,
      resolved: false,
    });
  }

  // Partie 2 (15 pts)
  if (dossier.partie2.etapes.length >= 3) {
    earnedPoints += 10;
  } else {
    gaps.push({
      id: 'gap-p2-etapes',
      partNumber: 2,
      section: '2.2 Tableau de la chaîne de valeur',
      title: `Étapes de la chaîne de valeur incomplètes (${dossier.partie2.etapes.length}/3+ étapes)`,
      description: 'Les maillons (création, production, post-production, distribution, diffusion, publics, droits) doivent être documentés.',
      priority: 'haute',
      suggestedWebQuery: `"${filiere}" chaîne de valeur création production distribution ${territoire}`,
      adminQuestion: `Quelles étapes concrètes (de la création à la diffusion et l'exploitation des droits) sont réellement actives dans « ${filiere} », et où observez-vous des maillons manquants ?`,
      resolved: false,
    });
  }

  if (dossier.partie2.fonctionsTransversales.length >= 2) {
    earnedPoints += 5;
  } else {
    gaps.push({
      id: 'gap-p2-transv',
      partNumber: 2,
      section: '2.3 Fonctions transversales',
      title: 'Fonctions transversales (formation, financement, PI, numérique)',
      description: 'Peu ou pas de fonctions transversales documentées en soutien aux étapes.',
      priority: 'moyenne',
      suggestedWebQuery: `"${filiere}" ${territoire} formation incubation financement propriété intellectuelle`,
      adminQuestion: `Quelles structures assurent la formation, le financement, l'incubation ou la gestion des droits pour « ${filiere} » ?`,
      resolved: false,
    });
  }

  // Partie 3 (15 pts)
  if (dossier.partie3.fichesActeurs.length >= 5) {
    earnedPoints += 15;
  } else {
    if (dossier.partie3.fichesActeurs.length > 0) earnedPoints += 7;
    gaps.push({
      id: 'gap-p3-acteurs',
      partNumber: 3,
      section: '3.2 Cartographie des acteurs',
      title: `Nombre insuffisant de fiches acteurs (${dossier.partie3.fichesActeurs.length} recensés)`,
      description: 'Il manque des fiches détaillant ressources, revenus, dépendances et contribution à la valeur.',
      priority: 'haute',
      suggestedWebQuery: `acteurs entreprises associations institutions "${filiere}" ${territoire}`,
      adminQuestion: `Quels sont les acteurs dominants, intermédiaires et acteurs indispensables peu visibles (prestataires, agents, techniciens) de la filière ?`,
      resolved: false,
    });
  }

  // Partie 4 (12 pts)
  if (dossier.partie4.matriceInteractions.length >= 3) {
    earnedPoints += 12;
  } else {
    if (dossier.partie4.matriceInteractions.length > 0) earnedPoints += 5;
    gaps.push({
      id: 'gap-p4-interactions',
      partNumber: 4,
      section: '4.2 Matrice des interactions & 4.3 Dépendances',
      title: 'Interactions et dépendances entre acteurs non cartographiées',
      description: 'Les échanges (commerciaux, sous-traitance, financement, distribution, partage) ne sont pas encore documentés.',
      priority: 'haute',
      suggestedWebQuery: `"${filiere}" ${territoire} partenariat coproduction distribution financement acteurs`,
      adminQuestion: `Pouvez-vous décrire les relations concrètes entre deux ou trois acteurs clés (qui finance qui, qui sous-traite à qui, qui distribue pour qui) et les dépendances critiques ?`,
      resolved: false,
    });
  }

  // Partie 5 (13 pts)
  if (dossier.partie5.matriceFluxFinanciers.length >= 2) {
    earnedPoints += 8;
  } else {
    gaps.push({
      id: 'gap-p5-flux',
      partNumber: 5,
      section: '5.2 Matrice des flux financiers',
      title: 'Flux économiques et financiers documentés manquants',
      description: 'Aucun ou trop peu de flux (subventions accordées/décaissées, revenus, billetterie, licences, investissements) documentés avec source, montant, devise et période.',
      priority: 'haute',
      suggestedWebQuery: `"${filiere}" ${territoire} budget subvention financement TND EUR chiffre d'affaires`,
      adminQuestion: `Avez-vous des données vérifiables sur les financements accordés/décaissés, budgets ou revenus (avec montant, devise et période) dans cette filière ?`,
      resolved: false,
    });
  }

  if (dossier.partie5.circulationValeur.ouValeurEstCreee.value.trim()) {
    earnedPoints += 5;
  } else {
    gaps.push({
      id: 'gap-p5-circulation',
      partNumber: 5,
      section: '5.3 Circulation de la valeur',
      title: 'Analyse de la captation et circulation de la valeur',
      description: 'Qui crée la valeur, qui la capte et qui supporte les risques reste à préciser.',
      priority: 'moyenne',
      suggestedWebQuery: `"${filiere}" ${territoire} modèle économique répartition valeur marges`,
      adminQuestion: `Dans cette filière, quels acteurs captent l'essentiel de la valeur économique et lesquels supportent le plus de risques financiers ?`,
      resolved: false,
    });
  }

  // Partie 6 (10 pts)
  if (dossier.partie6.fichesSynergies.length >= 2) {
    earnedPoints += 10;
  } else {
    if (dossier.partie6.fichesSynergies.length === 1) earnedPoints += 5;
    gaps.push({
      id: 'gap-p6-synergies',
      partNumber: 6,
      section: '6.1–6.3 Synergies et facteurs de réussite',
      title: 'Synergies existantes/potentielles et cas de réussite à documenter',
      description: 'Les mécanismes de mutualisation, coproduction, circuits locaux ou synergies créatives sont incomplets.',
      priority: 'haute',
      suggestedWebQuery: `"${filiere}" ${territoire} mutualisation coproduction tiers-lieu coopération succès`,
      adminQuestion: `Connaissez-vous un cas concret de coopération ou de mutualisation réussie entre acteurs de « ${filiere} » (besoin initial, acteurs, résultats observés) ?`,
      resolved: false,
    });
  }

  // Partie 7 (7 pts)
  if (
    dossier.partie7.forces.value.length > 0 &&
    dossier.partie7.enjeuxPrioritaires.length > 0
  ) {
    earnedPoints += 7;
  } else {
    gaps.push({
      id: 'gap-p7-diag',
      partNumber: 7,
      section: '7.1–7.5 Diagnostic stratégique',
      title: 'Diagnostic forces/faiblesses et enjeux prioritaires incomplet',
      description: 'Les ruptures de la chaîne et les enjeux priorisés nécessitent synthèse.',
      priority: 'moyenne',
      suggestedWebQuery: `"${filiere}" ${territoire} défis obstacles diagnostic recommandations`,
      adminQuestion: `Quels sont selon vous les 2 ou 3 blocages les plus urgents dans la filière « ${filiere} » ?`,
      resolved: false,
    });
  }

  // Partie 8 (7 pts)
  if (dossier.partie8.recommandations.length >= 3) {
    earnedPoints += 7;
  } else {
    gaps.push({
      id: 'gap-p8-reco',
      partNumber: 8,
      section: '8.1–8.3 Modèles & Recommandations',
      title: 'Modèles de coopération et recommandations à 3 niveaux manquants',
      description: 'Formuler des recommandations aux niveaux Acteur, Filière et Écosystème avec indicateurs.',
      priority: 'basse',
      suggestedWebQuery: `"${filiere}" ${territoire} recommandations politique culturelle coopération modèle`,
      adminQuestion: `Quelles actions prioritaires attendez-vous des institutions/financeurs (niveau écosystème) et des structures de la filière ?`,
      resolved: false,
    });
  }

  // Partie 9 (6 pts)
  if (dossier.partie9.q1FonctionnementReel.trim() && dossier.partie9.representationSynthetique.trim()) {
    earnedPoints += 6;
  } else {
    gaps.push({
      id: 'gap-p9-synthese',
      partNumber: 9,
      section: 'Partie 9 — Synthèse finale',
      title: 'Synthèse finale (10 questions + schéma global) non générée',
      description: 'À générer une fois les parties 1 à 8 suffisamment documentées.',
      priority: 'basse',
      suggestedWebQuery: '',
      adminQuestion: `Souhaitez-vous que je génère la synthèse finale (Partie 9) à partir des preuves actuellement collectées ?`,
      resolved: false,
    });
  }

  const donneesManquantes = Array.from(
    new Set([
      ...dossier.donneesManquantes,
      ...gaps.filter((g) => g.priority !== 'basse').map((g) => `${g.section} : ${g.title}`),
    ])
  );

  return {
    gaps,
    completenessScore: Math.min(100, Math.round((earnedPoints / totalPoints) * 100)),
    donneesManquantes,
  };
}

export function refreshDossierMetrics(dossier: ValueChainDossier): ValueChainDossier {
  const { gaps, completenessScore } = computeDossierGaps(dossier);
  return {
    ...dossier,
    gaps,
    completenessScore,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Calcule des agrégats économiques STRICTEMENT séparés par nature de flux, devise, statut et observé vs estimé.
 * Ne JAMAIS additionner des montants de nature différente (Règle économique).
 */
export function summarizeFinancialFlowsSafely(flows: FinancialFlowRow[]): Array<{
  categorieFlux: FinancialFlowCategory;
  uniteMonetaire: string;
  periode: string;
  statut: string;
  isObservedVsEstimate: 'donnee_observee' | 'estimation';
  totalMontant: number;
  count: number;
}> {
  const buckets = new Map<
    string,
    {
      categorieFlux: FinancialFlowCategory;
      uniteMonetaire: string;
      periode: string;
      statut: string;
      isObservedVsEstimate: 'donnee_observee' | 'estimation';
      totalMontant: number;
      count: number;
    }
  >();

  for (const row of flows) {
    if (typeof row.montant !== 'number' || Number.isNaN(row.montant)) continue;
    const key = [
      row.categorieFlux,
      row.uniteMonetaire || 'N/A',
      row.periode || 'N/A',
      row.statut || 'N/A',
      row.isObservedVsEstimate,
    ].join('|');

    const existing = buckets.get(key);
    if (existing) {
      existing.totalMontant += row.montant;
      existing.count += 1;
    } else {
      buckets.set(key, {
        categorieFlux: row.categorieFlux,
        uniteMonetaire: row.uniteMonetaire || 'N/A',
        periode: row.periode || 'N/A',
        statut: row.statut || 'N/A',
        isObservedVsEstimate: row.isObservedVsEstimate,
        totalMontant: row.montant,
        count: 1,
      });
    }
  }

  return Array.from(buckets.values());
}

/**
 * Pré-remplit un dossier à partir des données réelles déjà stockées dans l'Observatoire ICC.
 */
export function seedDossierFromObservatory(
  dossier: ValueChainDossier,
  data: {
    actors?: ICCActor[];
    relationships?: ActorRelationship[];
    fundingMechanisms?: FundingMechanism[];
    projectsEvents?: ProjectEvent[];
    infrastructures?: Infrastructure[];
    webSources?: WebSource[];
  }
): { dossier: ValueChainDossier; addedCounts: Record<string, number> } {
  const filiereLower = dossier.partie1.identification.filiereEtudiee.toLowerCase();
  const filiereKeywords = filiereLower
    .split(/[,&/\s]+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 3);

  const matchesSector = (sectorName?: string, extraText?: string): boolean => {
    const s = (sectorName || '').toLowerCase();
    const t = (extraText || '').toLowerCase();
    if (!filiereLower || filiereLower === 'toutes filières icc') return true;
    if (s.includes(filiereLower) || filiereLower.includes(s)) return true;
    return filiereKeywords.some((kw) => s.includes(kw) || t.includes(kw));
  };

  const matchedActors = (data.actors || []).filter(
    (a) =>
      matchesSector(a.mainSector, `${a.subsector || ''} ${a.description || ''}`) ||
      (a.secondarySectors || []).some((sec) => matchesSector(sec))
  );

  const existingActorNames = new Set(
    dossier.partie3.fichesActeurs.map((a) => a.nomActeur.trim().toLowerCase())
  );

  const mapOrgTypeToChainCategory = (orgType: string): ActorChainCategory => {
    const lower = orgType.toLowerCase();
    if (lower.includes('public') || lower.includes('ministère')) return 'Institutions publiques';
    if (lower.includes('bailleur') || lower.includes('institut culturel')) return 'Financeurs et investisseurs';
    if (lower.includes('université') || lower.includes('école')) return 'Organismes de formation';
    if (lower.includes('tiers-lieu')) return 'Lieux et infrastructures';
    if (lower.includes('indépendant') || lower.includes('artisan')) return 'Créateurs et auteurs';
    if (lower.includes('association')) return "Structures d'accompagnement";
    return 'Producteurs et entreprises créatives';
  };

  let actorsAdded = 0;
  const newActorSheets: ValueChainActorSheet[] = [];
  for (const a of matchedActors) {
    const key = a.officialName.trim().toLowerCase();
    if (existingActorNames.has(key)) continue;
    existingActorNames.add(key);
    actorsAdded++;
    newActorSheets.push({
      id: `vca-${a.id}`,
      linkedObservatoryActorId: a.id,
      nomActeur: a.officialName,
      categorie: mapOrgTypeToChainCategory(a.organizationType),
      fonctionDansChaine: a.subsector || a.activities[0] || a.organizationType,
      etapePrincipale: a.activities[0] || 'Création / Production (à préciser)',
      activites: a.activities || [],
      ressourcesMobilisees: [a.governorate, ...(a.tags || [])].filter(Boolean),
      competences: [],
      produitsOuServices: a.activities || [],
      clientsOuBeneficiaires: [],
      partenaires: [],
      sourcesRevenusConnues: a.businessModel ? [a.businessModel] : [],
      dependances: [],
      contributionCreationValeur: a.description || 'Répertorié dans la base Observatoire ICC',
      roleStructurel: 'Standard',
      evidenceStatus:
        a.dataProvenance === 'verified_field' || a.isSourceVerified
          ? 'Fait documenté'
          : "Déclaration d'acteur",
      sourcesDocumentaires: [
        a.sourceReference || '',
        a.sourceUrl || '',
        `Observatoire ICC (fiche ${a.id}, provenance: ${a.dataProvenance})`,
      ].filter(Boolean),
    });
  }

  // Relations matching imported/existing actors
  const actorIdsSet = new Set(matchedActors.map((a) => a.id));
  const existingRelKeys = new Set(
    dossier.partie4.matriceInteractions.map(
      (r) => `${r.acteurEmetteur.toLowerCase()}|${r.acteurDestinataire.toLowerCase()}|${r.typeRelation.toLowerCase()}`
    )
  );
  let relsAdded = 0;
  const newRelations: InteractionMatrixRow[] = [];
  for (const rel of data.relationships || []) {
    if (!actorIdsSet.has(rel.sourceActorId) && !actorIdsSet.has(rel.targetActorId)) continue;
    const relKey = `${rel.sourceActorName.toLowerCase()}|${rel.targetActorName.toLowerCase()}|${rel.relationshipType.toLowerCase()}`;
    if (existingRelKeys.has(relKey)) continue;
    existingRelKeys.add(relKey);
    relsAdded++;
    newRelations.push({
      id: `vcr-${rel.id}`,
      acteurEmetteur: rel.sourceActorName,
      acteurDestinataire: rel.targetActorName,
      typeRelation: rel.relationshipType,
      ressourceEchangee: rel.description || rel.relationshipType,
      objectif: rel.description || 'Relation observatoire',
      frequence: rel.isCurrent ? 'Continue / Active' : 'Passée',
      evidenceStatus: 'Documentée',
      sources: [`Observatoire ICC — Relation #${rel.id}`],
    });
  }

  // Funding Mechanisms -> Partie 5 (strictement marqués "annoncé" / plafond ou mécanisme, pas décaissé!)
  const existingFlowIds = new Set(dossier.partie5.matriceFluxFinanciers.map((f) => f.id));
  const existingFlowKeys = new Set(
    dossier.partie5.matriceFluxFinanciers.map(
      (f) => `${f.financeurOuPayeur.toLowerCase()}|${f.natureFlux.toLowerCase()}|${f.periode}`
    )
  );
  let fundsAdded = 0;
  const newFlows: FinancialFlowRow[] = [];
  for (const fund of data.fundingMechanisms || []) {
    if (!fund.targetedSectors.some((s) => matchesSector(s))) continue;
    const flowId = `vcf-${fund.id}`;
    const natureFlux = `${fund.fundingType} — ${fund.name} (plafond indicatif dispositif)`;
    const periode = fund.deadline || 'Dispositif permanent / en cours';
    const fKey = `${fund.providerName.toLowerCase()}|${natureFlux.toLowerCase()}|${periode}`;
    if (existingFlowIds.has(flowId) || existingFlowKeys.has(fKey)) continue;
    existingFlowIds.add(flowId);
    existingFlowKeys.add(fKey);
    fundsAdded++;
    newFlows.push({
      id: flowId,
      financeurOuPayeur: fund.providerName,
      beneficiaire: `Acteurs éligibles (${fund.targetedSectors.join(', ')})`,
      categorieFlux: 'financement',
      natureFlux,
      montant: typeof fund.maxAmountTnd === 'number' ? fund.maxAmountTnd : null,
      uniteMonetaire: 'TND',
      periode,
      statut: 'annoncé',
      isObservedVsEstimate: 'donnee_observee',
      evidenceStatus: 'Fait documenté',
      source: fund.sourceUrl || `Observatoire ICC — Mécanisme ${fund.name}`,
      note: 'Montant plafond du dispositif (ne pas confondre avec un décaissement réalisé).',
    });
  }

  // Sources documentaires
  const existingDocTitles = new Set(dossier.sourcesDocumentaires.map((d) => d.title.toLowerCase()));
  const newDocs: CollectedSourceDocument[] = [];
  for (const ws of data.webSources || []) {
    if (!ws.sectors.some((s) => matchesSector(s))) continue;
    if (existingDocTitles.has(ws.name.toLowerCase())) continue;
    existingDocTitles.add(ws.name.toLowerCase());
    newDocs.push({
      id: `doc-ws-${ws.id}`,
      title: ws.name,
      url: ws.url,
      sourceType: 'observatory_db',
      retrievedAt: new Date().toISOString(),
      excerpt: ws.notes || `Source web enregistrée (${ws.sourceType})`,
      reliability: 'moyenne',
      citationsCount: 1,
      tags: ws.sectors,
    });
  }

  const allCategories = Array.from(
    new Set([
      ...dossier.partie3.categoriesIdentifiees,
      ...newActorSheets.map((a) => String(a.categorie)),
    ])
  );

  const updated = refreshDossierMetrics({
    ...dossier,
    partie1: {
      ...dossier.partie1,
      identification: {
        ...dossier.partie1.identification,
        documentsAnalyses: Array.from(
          new Set([
            ...dossier.partie1.identification.documentsAnalyses,
            `Référentiel Observatoire ICC (${matchedActors.length} acteurs, ${relsAdded} relations, ${fundsAdded} dispositifs)`,
          ])
        ),
      },
    },
    partie3: {
      ...dossier.partie3,
      categoriesIdentifiees: allCategories,
      fichesActeurs: [...dossier.partie3.fichesActeurs, ...newActorSheets],
    },
    partie4: {
      ...dossier.partie4,
      matriceInteractions: [...dossier.partie4.matriceInteractions, ...newRelations],
    },
    partie5: {
      ...dossier.partie5,
      matriceFluxFinanciers: [...dossier.partie5.matriceFluxFinanciers, ...newFlows],
    },
    sourcesDocumentaires: [...dossier.sourcesDocumentaires, ...newDocs],
  });

  return {
    dossier: updated,
    addedCounts: {
      actors: actorsAdded,
      relationships: relsAdded,
      fundingMechanisms: fundsAdded,
      sources: newDocs.length,
    },
  };
}

function mergeQualifiedString(
  existing: QualifiedEntry<string>,
  incoming?: Partial<QualifiedEntry<string>>
): QualifiedEntry<string> {
  if (!incoming || !incoming.value || !String(incoming.value).trim()) return existing;
  const incomingVal = String(incoming.value).trim();
  const mergedSources = Array.from(new Set([...existing.sources, ...(incoming.sources || [])].filter(Boolean)));
  const status = normalizeEvidenceStatus(incoming.status, existing.status === 'Information absente' ? 'Hypothèse à vérifier' : existing.status);

  if (!existing.value.trim()) {
    return { value: incomingVal, status, sources: mergedSources, note: incoming.note || existing.note };
  }
  if (existing.value.toLowerCase().includes(incomingVal.toLowerCase())) {
    return { ...existing, sources: mergedSources };
  }
  return {
    value: `${existing.value}\n\n${incomingVal}`,
    status: status === 'Fait documenté' || existing.status === 'Fait documenté' ? 'Fait documenté' : status,
    sources: mergedSources,
    note: incoming.note || existing.note,
  };
}

function mergeQualifiedList(
  existing: QualifiedEntry<string[]>,
  incoming?: Partial<QualifiedEntry<string[]>>
): QualifiedEntry<string[]> {
  if (!incoming || !Array.isArray(incoming.value) || incoming.value.length === 0) return existing;
  const mergedVals = Array.from(
    new Set([...existing.value, ...incoming.value.map((v) => String(v).trim()).filter(Boolean)])
  );
  const mergedSources = Array.from(new Set([...existing.sources, ...(incoming.sources || [])].filter(Boolean)));
  return {
    value: mergedVals,
    status: normalizeEvidenceStatus(
      incoming.status,
      existing.status === 'Information absente' ? 'Hypothèse à vérifier' : existing.status
    ),
    sources: mergedSources,
    note: incoming.note || existing.note,
  };
}

/**
 * Fusionne proprement un patch structuré produit par l'agent (Web ou Chat Admin) dans le dossier.
 * Déduplique les entités et préserve la qualification des preuves.
 */
export function applyAgentPatchToDossier(
  dossier: ValueChainDossier,
  patch: AgentPatchPayload,
  newDocs: CollectedSourceDocument[] = []
): { dossier: ValueChainDossier; summary: string[] } {
  const summary: string[] = [];
  let next = { ...dossier };

  // Partie 1
  if (patch.partie1) {
    const p1 = patch.partie1;
    if (p1.identification) {
      next.partie1 = {
        ...next.partie1,
        identification: {
          ...next.partie1.identification,
          ...p1.identification,
          documentsAnalyses: Array.from(
            new Set([
              ...next.partie1.identification.documentsAnalyses,
              ...(p1.identification.documentsAnalyses || []),
            ])
          ),
        },
      };
      summary.push('Partie 1.1 Identification mise à jour');
    }
    if (p1.definition) {
      next.partie1 = {
        ...next.partie1,
        definition: {
          definitionFiliere: mergeQualifiedString(next.partie1.definition.definitionFiliere, p1.definition.definitionFiliere),
          principalesActivites: mergeQualifiedList(next.partie1.definition.principalesActivites, p1.definition.principalesActivites),
          produitsServicesExperiences: mergeQualifiedList(next.partie1.definition.produitsServicesExperiences, p1.definition.produitsServicesExperiences),
          specificitesEconomiquesCreatives: mergeQualifiedString(next.partie1.definition.specificitesEconomiquesCreatives, p1.definition.specificitesEconomiquesCreatives),
          relationsAutresFilieresICC: mergeQualifiedList(next.partie1.definition.relationsAutresFilieresICC, p1.definition.relationsAutresFilieresICC),
        },
      };
      summary.push('Partie 1.2 Définition enrichie');
    }
    if (p1.caracteristiques) {
      next.partie1 = {
        ...next.partie1,
        caracteristiques: {
          organisationGenerale: mergeQualifiedString(next.partie1.caracteristiques.organisationGenerale, p1.caracteristiques.organisationGenerale),
          niveauStructuration: mergeQualifiedString(next.partie1.caracteristiques.niveauStructuration, p1.caracteristiques.niveauStructuration),
          diversiteActeurs: mergeQualifiedString(next.partie1.caracteristiques.diversiteActeurs, p1.caracteristiques.diversiteActeurs),
          modesProduction: mergeQualifiedString(next.partie1.caracteristiques.modesProduction, p1.caracteristiques.modesProduction),
          principauxMarches: mergeQualifiedString(next.partie1.caracteristiques.principauxMarches, p1.caracteristiques.principauxMarches),
          specificitesTerritoriales: mergeQualifiedString(next.partie1.caracteristiques.specificitesTerritoriales, p1.caracteristiques.specificitesTerritoriales),
          contraintesReglementaires: mergeQualifiedString(next.partie1.caracteristiques.contraintesReglementaires, p1.caracteristiques.contraintesReglementaires),
        },
      };
      summary.push('Partie 1.3 Caractéristiques enrichies');
    }
  }

  // Partie 2 — Étapes
  if (Array.isArray(patch.etapes) && patch.etapes.length > 0) {
    const existingByName = new Map<string, ValueChainStage>(
      next.partie2.etapes.map((e) => [e.etape.trim().toLowerCase(), e])
    );
    let added = 0;
    for (const st of patch.etapes) {
      if (!st.etape) continue;
      const key = st.etape.trim().toLowerCase();
      const prev = existingByName.get(key);
      if (prev) {
        existingByName.set(key, {
          ...prev,
          fonctionPrincipale: st.fonctionPrincipale || prev.fonctionPrincipale,
          activites: Array.from(new Set([...prev.activites, ...(st.activites || [])])),
          acteursConcernes: Array.from(new Set([...prev.acteursConcernes, ...(st.acteursConcernes || [])])),
          valeurCreee: st.valeurCreee || prev.valeurCreee,
          produitOuResultat: st.produitOuResultat || prev.produitOuResultat,
          ressourcesNecessaires: Array.from(new Set([...prev.ressourcesNecessaires, ...(st.ressourcesNecessaires || [])])),
          competencesMobilisees: Array.from(new Set([...prev.competencesMobilisees, ...(st.competencesMobilisees || [])])),
          coutsOuInvestissementsConnus: st.coutsOuInvestissementsConnus || prev.coutsOuInvestissementsConnus,
          revenusOuValorisationsPossibles: st.revenusOuValorisationsPossibles || prev.revenusOuValorisationsPossibles,
          dependancesAutresEtapes: Array.from(new Set([...prev.dependancesAutresEtapes, ...(st.dependancesAutresEtapes || [])])),
          maillonsManquants: Array.from(new Set([...prev.maillonsManquants, ...(st.maillonsManquants || [])])),
          evidenceStatus: normalizeEvidenceStatus(st.evidenceStatus, prev.evidenceStatus),
          sources: Array.from(new Set([...prev.sources, ...(st.sources || [])])),
        });
      } else {
        added++;
        existingByName.set(key, {
          id: st.id || `stage-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          order: st.order || existingByName.size + 1,
          etape: st.etape.trim(),
          fonctionPrincipale: st.fonctionPrincipale || '',
          activites: st.activites || [],
          acteursConcernes: st.acteursConcernes || [],
          valeurCreee: st.valeurCreee || '',
          produitOuResultat: st.produitOuResultat || '',
          ressourcesNecessaires: st.ressourcesNecessaires || [],
          competencesMobilisees: st.competencesMobilisees || [],
          coutsOuInvestissementsConnus: st.coutsOuInvestissementsConnus || '',
          revenusOuValorisationsPossibles: st.revenusOuValorisationsPossibles || '',
          dependancesAutresEtapes: st.dependancesAutresEtapes || [],
          maillonsManquants: st.maillonsManquants || [],
          evidenceStatus: normalizeEvidenceStatus(st.evidenceStatus),
          sources: st.sources || [],
        });
      }
    }
    next.partie2 = {
      ...next.partie2,
      etapes: Array.from(existingByName.values()).sort((a, b) => a.order - b.order),
    };
    summary.push(`${patch.etapes.length} étape(s) de chaîne de valeur traitée(s) (${added} nouvelle(s))`);
  }

  // Partie 2 — Fonctions transversales
  if (Array.isArray(patch.fonctionsTransversales) && patch.fonctionsTransversales.length > 0) {
    const map = new Map<string, TransversalFunctionItem>(
      next.partie2.fonctionsTransversales.map((f) => [f.fonction.trim().toLowerCase(), f])
    );
    for (const ft of patch.fonctionsTransversales) {
      if (!ft.fonction) continue;
      const key = ft.fonction.trim().toLowerCase();
      const prev = map.get(key);
      if (prev) {
        map.set(key, {
          ...prev,
          acteursImpliques: Array.from(new Set([...prev.acteursImpliques, ...(ft.acteursImpliques || [])])),
          contributionChaine: ft.contributionChaine || prev.contributionChaine,
          lacunesIdentifiees: ft.lacunesIdentifiees || prev.lacunesIdentifiees,
          evidenceStatus: normalizeEvidenceStatus(ft.evidenceStatus, prev.evidenceStatus),
          sources: Array.from(new Set([...prev.sources, ...(ft.sources || [])])),
        });
      } else {
        map.set(key, {
          id: ft.id || `tf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fonction: ft.fonction,
          acteursImpliques: ft.acteursImpliques || [],
          contributionChaine: ft.contributionChaine || '',
          lacunesIdentifiees: ft.lacunesIdentifiees || '',
          evidenceStatus: normalizeEvidenceStatus(ft.evidenceStatus),
          sources: ft.sources || [],
        });
      }
    }
    next.partie2 = { ...next.partie2, fonctionsTransversales: Array.from(map.values()) };
    summary.push(`${patch.fonctionsTransversales.length} fonction(s) transversale(s) mise(s) à jour`);
  }

  // Partie 3 — Fiches acteurs
  if (Array.isArray(patch.fichesActeurs) && patch.fichesActeurs.length > 0) {
    const map = new Map<string, ValueChainActorSheet>(
      next.partie3.fichesActeurs.map((a) => [a.nomActeur.trim().toLowerCase(), a])
    );
    let added = 0;
    for (const act of patch.fichesActeurs) {
      if (!act.nomActeur) continue;
      const key = act.nomActeur.trim().toLowerCase();
      const prev = map.get(key);
      if (prev) {
        map.set(key, {
          ...prev,
          categorie: act.categorie || prev.categorie,
          fonctionDansChaine: act.fonctionDansChaine || prev.fonctionDansChaine,
          etapePrincipale: act.etapePrincipale || prev.etapePrincipale,
          activites: Array.from(new Set([...prev.activites, ...(act.activites || [])])),
          ressourcesMobilisees: Array.from(new Set([...prev.ressourcesMobilisees, ...(act.ressourcesMobilisees || [])])),
          competences: Array.from(new Set([...prev.competences, ...(act.competences || [])])),
          produitsOuServices: Array.from(new Set([...prev.produitsOuServices, ...(act.produitsOuServices || [])])),
          clientsOuBeneficiaires: Array.from(new Set([...prev.clientsOuBeneficiaires, ...(act.clientsOuBeneficiaires || [])])),
          partenaires: Array.from(new Set([...prev.partenaires, ...(act.partenaires || [])])),
          sourcesRevenusConnues: Array.from(new Set([...prev.sourcesRevenusConnues, ...(act.sourcesRevenusConnues || [])])),
          dependances: Array.from(new Set([...prev.dependances, ...(act.dependances || [])])),
          contributionCreationValeur: act.contributionCreationValeur || prev.contributionCreationValeur,
          roleStructurel: act.roleStructurel || prev.roleStructurel,
          evidenceStatus: normalizeEvidenceStatus(act.evidenceStatus, prev.evidenceStatus),
          sourcesDocumentaires: Array.from(new Set([...prev.sourcesDocumentaires, ...(act.sourcesDocumentaires || [])])),
        });
      } else {
        added++;
        map.set(key, {
          id: act.id || `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          nomActeur: act.nomActeur.trim(),
          categorie: act.categorie || 'Producteurs et entreprises créatives',
          fonctionDansChaine: act.fonctionDansChaine || '',
          etapePrincipale: act.etapePrincipale || '',
          activites: act.activites || [],
          ressourcesMobilisees: act.ressourcesMobilisees || [],
          competences: act.competences || [],
          produitsOuServices: act.produitsOuServices || [],
          clientsOuBeneficiaires: act.clientsOuBeneficiaires || [],
          partenaires: act.partenaires || [],
          sourcesRevenusConnues: act.sourcesRevenusConnues || [],
          dependances: act.dependances || [],
          contributionCreationValeur: act.contributionCreationValeur || '',
          roleStructurel: act.roleStructurel || 'Standard',
          evidenceStatus: normalizeEvidenceStatus(act.evidenceStatus),
          sourcesDocumentaires: act.sourcesDocumentaires || [],
        });
      }
    }
    const fiches = Array.from(map.values());
    next.partie3 = {
      ...next.partie3,
      categoriesIdentifiees: Array.from(new Set(fiches.map((f) => String(f.categorie)))),
      fichesActeurs: fiches,
      synthesePositionnement: {
        acteursDominants: fiches.filter((f) => f.roleStructurel === 'Acteur dominant').map((f) => f.nomActeur),
        acteursIntermediaires: fiches.filter((f) => f.roleStructurel === 'Acteur intermédiaire').map((f) => f.nomActeur),
        acteursEmergents: fiches.filter((f) => f.roleStructurel === 'Acteur émergent').map((f) => f.nomActeur),
        acteursIndispensablesPeuVisibles: fiches
          .filter((f) => f.roleStructurel === 'Acteur indispensable peu visible')
          .map((f) => f.nomActeur),
        fonctionsInsuffisammentRepresentees: next.partie3.synthesePositionnement.fonctionsInsuffisammentRepresentees,
      },
    };
    summary.push(`${patch.fichesActeurs.length} fiche(s) acteur traitée(s) (${added} ajoutée(s))`);
  }

  // Partie 4 — Matrice des interactions
  if (Array.isArray(patch.matriceInteractions) && patch.matriceInteractions.length > 0) {
    const existingKeys = new Set(
      next.partie4.matriceInteractions.map(
        (r) => `${r.acteurEmetteur.toLowerCase()}|${r.acteurDestinataire.toLowerCase()}|${r.typeRelation.toLowerCase()}`
      )
    );
    let added = 0;
    const toAdd: InteractionMatrixRow[] = [];
    for (const rel of patch.matriceInteractions) {
      if (!rel.acteurEmetteur || !rel.acteurDestinataire) continue;
      const key = `${rel.acteurEmetteur.trim().toLowerCase()}|${rel.acteurDestinataire.trim().toLowerCase()}|${(rel.typeRelation || '').trim().toLowerCase()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      added++;
      toAdd.push({
        id: rel.id || `rel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        acteurEmetteur: rel.acteurEmetteur.trim(),
        acteurDestinataire: rel.acteurDestinataire.trim(),
        typeRelation: rel.typeRelation || 'Partenariat',
        ressourceEchangee: rel.ressourceEchangee || '',
        objectif: rel.objectif || '',
        frequence: rel.frequence || 'Non documentée',
        intensite: rel.intensite,
        evidenceStatus: normalizeRelationStatus(rel.evidenceStatus),
        sources: rel.sources || [],
      });
    }
    if (added > 0) {
      next.partie4 = {
        ...next.partie4,
        matriceInteractions: [...next.partie4.matriceInteractions, ...toAdd],
      };
      summary.push(`${added} nouvelle(s) interaction(s) ajoutée(s) à la matrice`);
    }
  }

  // Partie 5 — Matrice des flux financiers
  if (Array.isArray(patch.matriceFluxFinanciers) && patch.matriceFluxFinanciers.length > 0) {
    const existingKeys = new Set(
      next.partie5.matriceFluxFinanciers.map(
        (f) => `${f.financeurOuPayeur.toLowerCase()}|${f.beneficiaire.toLowerCase()}|${f.natureFlux.toLowerCase()}|${f.periode}`
      )
    );
    let added = 0;
    const toAdd: FinancialFlowRow[] = [];
    for (const flow of patch.matriceFluxFinanciers) {
      if (!flow.financeurOuPayeur || !flow.natureFlux) continue;
      const key = `${flow.financeurOuPayeur.trim().toLowerCase()}|${(flow.beneficiaire || '').trim().toLowerCase()}|${flow.natureFlux.trim().toLowerCase()}|${flow.periode || ''}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      added++;
      toAdd.push({
        id: flow.id || `flow-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        financeurOuPayeur: flow.financeurOuPayeur.trim(),
        beneficiaire: flow.beneficiaire || 'Non précisé',
        categorieFlux: flow.categorieFlux || 'financement',
        natureFlux: flow.natureFlux.trim(),
        montant: typeof flow.montant === 'number' && !Number.isNaN(flow.montant) ? flow.montant : null,
        uniteMonetaire: flow.uniteMonetaire || 'TND',
        periode: flow.periode || 'Période non précisée',
        statut: flow.statut || 'annoncé',
        isObservedVsEstimate: flow.isObservedVsEstimate === 'donnee_observee' ? 'donnee_observee' : 'estimation',
        evidenceStatus: normalizeEvidenceStatus(flow.evidenceStatus),
        source: flow.source || 'Source à préciser',
        note: flow.note,
      });
    }
    if (added > 0) {
      next.partie5 = {
        ...next.partie5,
        matriceFluxFinanciers: [...next.partie5.matriceFluxFinanciers, ...toAdd],
      };
      summary.push(`${added} flux financier(s) documenté(s)`);
    }
  }

  // Partie 6 — Synergies & Cas de réussite
  if (Array.isArray(patch.fichesSynergies) && patch.fichesSynergies.length > 0) {
    const existingNames = new Set(next.partie6.fichesSynergies.map((s) => s.synergieIdentifiee.toLowerCase()));
    const toAdd: SynergyAnalysisSheet[] = [];
    for (const syn of patch.fichesSynergies) {
      if (!syn.synergieIdentifiee || existingNames.has(syn.synergieIdentifiee.toLowerCase())) continue;
      existingNames.add(syn.synergieIdentifiee.toLowerCase());
      toAdd.push({
        ...syn,
        id: syn.id || `syn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        evidenceStatus: normalizeEvidenceStatus(syn.evidenceStatus),
        sources: syn.sources || [],
      });
    }
    if (toAdd.length > 0) {
      next.partie6 = { ...next.partie6, fichesSynergies: [...next.partie6.fichesSynergies, ...toAdd] };
      summary.push(`${toAdd.length} synergie(s) ajoutée(s)`);
    }
  }

  if (Array.isArray(patch.modelesReussite) && patch.modelesReussite.length > 0) {
    const existingTitles = new Set(next.partie6.modelesReussite.map((m) => m.titreCas.toLowerCase()));
    const toAdd: SynergySuccessCase[] = [];
    for (const cas of patch.modelesReussite) {
      if (!cas.titreCas || existingTitles.has(cas.titreCas.toLowerCase())) continue;
      existingTitles.add(cas.titreCas.toLowerCase());
      toAdd.push({ ...cas, id: cas.id || `cas-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` });
    }
    if (toAdd.length > 0) {
      next.partie6 = { ...next.partie6, modelesReussite: [...next.partie6.modelesReussite, ...toAdd] };
      summary.push(`${toAdd.length} cas de réussite documenté(s)`);
    }
  }

  // Partie 7
  if (patch.forces) {
    next.partie7 = { ...next.partie7, forces: mergeQualifiedList(next.partie7.forces, patch.forces) };
    summary.push('Forces stratégiques mises à jour');
  }
  if (patch.opportunitesSynergies) {
    next.partie7 = {
      ...next.partie7,
      opportunitesSynergies: mergeQualifiedList(next.partie7.opportunitesSynergies, patch.opportunitesSynergies),
    };
    summary.push('Opportunités de synergies mises à jour');
  }
  if (Array.isArray(patch.enjeuxPrioritaires) && patch.enjeuxPrioritaires.length > 0) {
    const existing = new Set(next.partie7.enjeuxPrioritaires.map((e) => e.enjeu.toLowerCase()));
    const toAdd: PriorityIssueRow[] = patch.enjeuxPrioritaires
      .filter((e) => e.enjeu && !existing.has(e.enjeu.toLowerCase()))
      .map((e) => ({
        ...e,
        id: e.id || `enj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        evidenceStatus: normalizeEvidenceStatus(e.evidenceStatus),
      }));
    if (toAdd.length > 0) {
      next.partie7 = { ...next.partie7, enjeuxPrioritaires: [...next.partie7.enjeuxPrioritaires, ...toAdd] };
      summary.push(`${toAdd.length} enjeu(x) prioritaire(s) ajouté(s)`);
    }
  }

  // Partie 8
  if (Array.isArray(patch.fichesModelesSucces) && patch.fichesModelesSucces.length > 0) {
    const existing = new Set(next.partie8.fichesModelesSucces.map((m) => m.nomModele.toLowerCase()));
    const toAdd: SuccessModelSheet[] = patch.fichesModelesSucces
      .filter((m) => m.nomModele && !existing.has(m.nomModele.toLowerCase()))
      .map((m) => ({
        ...m,
        id: m.id || `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        evidenceStatus: normalizeEvidenceStatus(m.evidenceStatus),
      }));
    if (toAdd.length > 0) {
      next.partie8 = {
        ...next.partie8,
        fichesModelesSucces: [...next.partie8.fichesModelesSucces, ...toAdd],
        modelesCooperationPertinents: Array.from(
          new Set([...next.partie8.modelesCooperationPertinents, ...toAdd.map((m) => m.typeCooperation)])
        ),
      };
      summary.push(`${toAdd.length} modèle(s) de succès ajouté(s)`);
    }
  }

  if (Array.isArray(patch.recommandations) && patch.recommandations.length > 0) {
    const existing = new Set(next.partie8.recommandations.map((r) => r.actionProposee.toLowerCase()));
    const toAdd: StrategicRecommendation[] = patch.recommandations
      .filter((r) => r.actionProposee && !existing.has(r.actionProposee.toLowerCase()))
      .map((r) => ({
        ...r,
        id: r.id || `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        evidenceStatus: normalizeEvidenceStatus(r.evidenceStatus, 'Interprétation analytique'),
      }));
    if (toAdd.length > 0) {
      next.partie8 = { ...next.partie8, recommandations: [...next.partie8.recommandations, ...toAdd] };
      summary.push(`${toAdd.length} recommandation(s) stratégique(s) ajoutée(s)`);
    }
  }

  // Partie 9
  if (patch.partie9) {
    next.partie9 = {
      ...next.partie9,
      ...patch.partie9,
      evidenceStatus: normalizeEvidenceStatus(patch.partie9.evidenceStatus, 'Interprétation analytique'),
    };
    summary.push('Partie 9 Synthèse finale mise à jour');
  }

  // Contradictions
  if (Array.isArray(patch.contradictions) && patch.contradictions.length > 0) {
    const existing = new Set(next.contradictions.map((c) => c.description.toLowerCase()));
    const toAdd: ContradictionSignal[] = patch.contradictions
      .filter((c) => c.description && !existing.has(c.description.toLowerCase()))
      .map((c) => ({
        ...c,
        id: c.id || `ctr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        detectedAt: c.detectedAt || new Date().toISOString(),
        resolved: Boolean(c.resolved),
      }));
    if (toAdd.length > 0) {
      next.contradictions = [...next.contradictions, ...toAdd];
      summary.push(`${toAdd.length} contradiction(s) signalée(s)`);
    }
  }

  // Données manquantes
  if (Array.isArray(patch.donneesManquantes) && patch.donneesManquantes.length > 0) {
    next.donneesManquantes = Array.from(new Set([...next.donneesManquantes, ...patch.donneesManquantes]));
  }

  // Nouvelles sources documentaires
  if (newDocs.length > 0) {
    const existingUrls = new Set(next.sourcesDocumentaires.map((d) => (d.url || d.title).toLowerCase()));
    const uniqueDocs = newDocs.filter((d) => !existingUrls.has((d.url || d.title).toLowerCase()));
    if (uniqueDocs.length > 0) {
      next.sourcesDocumentaires = [...next.sourcesDocumentaires, ...uniqueDocs];
      next.partie1 = {
        ...next.partie1,
        identification: {
          ...next.partie1.identification,
          documentsAnalyses: Array.from(
            new Set([
              ...next.partie1.identification.documentsAnalyses,
              ...uniqueDocs.map((d) => (d.url ? `${d.title} (${d.url})` : d.title)),
            ])
          ),
        },
      };
    }
  }

  return { dossier: refreshDossierMetrics(next), summary };
}

/**
 * Génère le rapport complet en Markdown fidèle aux 9 parties du template ICC.
 */
export function renderDossierMarkdown(dossier: ValueChainDossier): string {
  const q = (entry: QualifiedEntry<string>) =>
    entry.value.trim()
      ? `${entry.value} _[${entry.status}${entry.sources.length ? ` — Sources : ${entry.sources.join(', ')}` : ''}]_`
      : '_Information absente_';

  const qList = (entry: QualifiedEntry<string[]>) =>
    entry.value.length > 0
      ? entry.value.map((v) => `- ${v}`).join('\n') +
        `\n\n> Statut : **${entry.status}**${entry.sources.length ? ` | Sources : ${entry.sources.join(', ')}` : ''}`
      : '_Information absente_';

  const id = dossier.partie1.identification;
  const lines: string[] = [
    `# ICC VALUE CHAIN & SYNERGIES ANALYSIS — ${dossier.title}`,
    `_Complétude estimée : ${dossier.completenessScore}% | Dernière mise à jour : ${dossier.updatedAt.slice(0, 10)}_`,
    '',
    '---',
    '',
    '# PARTIE 1 — CADRAGE DE LA FILIÈRE',
    '## 1.1 Identification',
    `- **Filière étudiée :** ${id.filiereEtudiee}`,
    `- **Territoire :** ${id.territoire}`,
    `- **Période de référence :** ${id.periodeReference}`,
    `- **Périmètre géographique :** ${id.perimetreGeographique}`,
    `- **Périmètre économique :** ${id.perimetreEconomique}`,
    `- **Date de l'analyse :** ${id.dateAnalyse}`,
    `- **Documents analysés :** ${id.documentsAnalyses.length ? id.documentsAnalyses.join(' ; ') : '_Aucun document renseigné_'}`,
    '',
    '## 1.2 Définition de la filière',
    `### Définition`,
    q(dossier.partie1.definition.definitionFiliere),
    `### Principales activités`,
    qList(dossier.partie1.definition.principalesActivites),
    `### Produits, services et expériences culturelles`,
    qList(dossier.partie1.definition.produitsServicesExperiences),
    `### Spécificités économiques et créatives`,
    q(dossier.partie1.definition.specificitesEconomiquesCreatives),
    `### Relations avec d'autres filières ICC`,
    qList(dossier.partie1.definition.relationsAutresFilieresICC),
    '',
    '## 1.3 Principales caractéristiques',
    `- **Organisation générale :** ${q(dossier.partie1.caracteristiques.organisationGenerale)}`,
    `- **Niveau de structuration :** ${q(dossier.partie1.caracteristiques.niveauStructuration)}`,
    `- **Diversité des acteurs :** ${q(dossier.partie1.caracteristiques.diversiteActeurs)}`,
    `- **Modes de production :** ${q(dossier.partie1.caracteristiques.modesProduction)}`,
    `- **Principaux marchés :** ${q(dossier.partie1.caracteristiques.principauxMarches)}`,
    `- **Spécificités territoriales :** ${q(dossier.partie1.caracteristiques.specificitesTerritoriales)}`,
    `- **Contraintes réglementaires ou institutionnelles :** ${q(dossier.partie1.caracteristiques.contraintesReglementaires)}`,
    '',
    '---',
    '',
    '# PARTIE 2 — STRUCTURE DE LA CHAÎNE DE VALEUR',
    '## 2.2 Tableau de la chaîne de valeur',
    '| Étape | Fonction principale | Activités | Acteurs concernés | Valeur créée | Produit ou résultat | Qualification |',
    '|---|---|---|---|---|---|---|',
    ...(dossier.partie2.etapes.length > 0
      ? dossier.partie2.etapes.map(
          (e) =>
            `| ${e.etape} | ${e.fonctionPrincipale} | ${e.activites.join(', ')} | ${e.acteursConcernes.join(', ')} | ${e.valeurCreee} | ${e.produitOuResultat} | ${e.evidenceStatus} |`
        )
      : ['| _Information absente_ | | | | | | |']),
    '',
    ...dossier.partie2.etapes.flatMap((e) => [
      `### Détails — ${e.etape}`,
      `- **Ressources nécessaires :** ${e.ressourcesNecessaires.join(', ') || '_Information absente_'}`,
      `- **Compétences mobilisées :** ${e.competencesMobilisees.join(', ') || '_Information absente_'}`,
      `- **Coûts ou investissements connus :** ${e.coutsOuInvestissementsConnus || '_Information absente_'}`,
      `- **Revenus ou valorisations possibles :** ${e.revenusOuValorisationsPossibles || '_Information absente_'}`,
      `- **Dépendances :** ${e.dependancesAutresEtapes.join(', ') || '_Information absente_'}`,
      `- **Maillons manquants :** ${e.maillonsManquants.join(', ') || 'Aucun signalé'}`,
      `- **Sources :** ${e.sources.join(', ') || '_Non sourcé_'}`,
      '',
    ]),
    '## 2.3 Fonctions transversales',
    ...(dossier.partie2.fonctionsTransversales.length > 0
      ? dossier.partie2.fonctionsTransversales.map(
          (f) =>
            `- **${f.fonction}** _(${f.evidenceStatus})_ : ${f.contributionChaine} (Acteurs : ${f.acteursImpliques.join(', ') || 'N/A'})`
        )
      : ['_Information absente_']),
    '',
    '---',
    '',
    '# PARTIE 3 — CARTOGRAPHIE DES ACTEURS',
    '## 3.3 Tableau synthétique des acteurs',
    '| Acteur | Catégorie | Rôle structurel | Étape | Ressources clés | Contribution | Statut |',
    '|---|---|---|---|---|---|---|',
    ...(dossier.partie3.fichesActeurs.length > 0
      ? dossier.partie3.fichesActeurs.map(
          (a) =>
            `| ${a.nomActeur} | ${a.categorie} | ${a.roleStructurel} | ${a.etapePrincipale} | ${a.ressourcesMobilisees.join(', ')} | ${a.contributionCreationValeur} | ${a.evidenceStatus} |`
        )
      : ['| _Information absente_ | | | | | | |']),
    '',
    '---',
    '',
    '# PARTIE 4 — INTERACTIONS ET FLUX ENTRE ACTEURS',
    '## 4.2 Matrice des interactions',
    '| Acteur émetteur | Acteur destinataire | Type de relation | Ressource échangée | Objectif | Fréquence | Qualification |',
    '|---|---|---|---|---|---|---|',
    ...(dossier.partie4.matriceInteractions.length > 0
      ? dossier.partie4.matriceInteractions.map(
          (r) =>
            `| ${r.acteurEmetteur} | ${r.acteurDestinataire} | ${r.typeRelation} | ${r.ressourceEchangee} | ${r.objectif} | ${r.frequence} | ${r.evidenceStatus} |`
        )
      : ['| _Information absente_ | | | | | | |']),
    '',
    '---',
    '',
    '# PARTIE 5 — FLUX ÉCONOMIQUES ET FINANCIERS',
    '## 5.2 Matrice des flux financiers',
    '| Financeur / payeur | Bénéficiaire | Catégorie | Nature du flux | Montant | Période | Statut | Nature donnée | Source |',
    '|---|---|---|---|---|---|---|---|---|',
    ...(dossier.partie5.matriceFluxFinanciers.length > 0
      ? dossier.partie5.matriceFluxFinanciers.map(
          (f) =>
            `| ${f.financeurOuPayeur} | ${f.beneficiaire} | ${f.categorieFlux} | ${f.natureFlux} | ${
              f.montant !== null ? `${f.montant} ${f.uniteMonetaire}` : 'Non communiqué'
            } | ${f.periode} | ${f.statut} | ${f.isObservedVsEstimate} (${f.evidenceStatus}) | ${f.source} |`
        )
      : ['| _Information absente_ | | | | | | | | |']),
    '',
    '## 5.3 Analyse de la circulation de la valeur',
    `- **Où la valeur est créée :** ${q(dossier.partie5.circulationValeur.ouValeurEstCreee)}`,
    `- **Qui capte la valeur :** ${q(dossier.partie5.circulationValeur.quiCapteValeur)}`,
    `- **Qui supporte coûts et risques :** ${q(dossier.partie5.circulationValeur.quiSupporteCoutsEtRisques)}`,
    `- **Note quantitative :** ${dossier.partie5.circulationValeur.analyseQuantitativeNote}`,
    '',
    '---',
    '',
    '# PARTIE 6 — SYNERGIES ET FACTEURS DE RÉUSSITE',
    ...(dossier.partie6.fichesSynergies.length > 0
      ? dossier.partie6.fichesSynergies.map(
          (s) =>
            `### ${s.synergieIdentifiee} (${s.estExistante ? 'Existante' : 'Potentielle'} — ${s.categorie})\n` +
            `- **Acteurs :** ${s.acteursImpliques.join(', ')}\n` +
            `- **Mécanisme :** ${s.mecanismeCreationValeur}\n` +
            `- **Résultats documentés :** ${s.resultatsDocumentes || '_Information absente_'}\n` +
            `- **Statut :** ${s.evidenceStatus}\n`
        )
      : ['_Aucune synergie documentée à ce stade._']),
    '',
    '---',
    '',
    '# PARTIE 7 — DIAGNOSTIC STRATÉGIQUE',
    '## 7.1 Forces',
    qList(dossier.partie7.forces),
    '## 7.3 Opportunités de synergies',
    qList(dossier.partie7.opportunitesSynergies),
    '## 7.5 Synthèse des enjeux prioritaires',
    '| Enjeu | Cause identifiée | Acteurs concernés | Conséquence | Priorité |',
    '|---|---|---|---|---|',
    ...(dossier.partie7.enjeuxPrioritaires.length > 0
      ? dossier.partie7.enjeuxPrioritaires.map(
          (e) =>
            `| ${e.enjeu} | ${e.causeIdentifiee} | ${e.acteursConcernes.join(', ')} | ${e.consequence} | ${e.priorite} |`
        )
      : ['| _Information absente_ | | | | |']),
    '',
    '---',
    '',
    '# PARTIE 8 — MODÈLES DE SUCCÈS ET RECOMMANDATIONS',
    ...(dossier.partie8.recommandations.length > 0
      ? dossier.partie8.recommandations.map(
          (r) =>
            `- **[Niveau ${r.niveau.toUpperCase()} | Priorité ${r.priorite}]** ${r.actionProposee} _(Cible : ${r.problemeCible} | Indicateur : ${r.indicateurSuivi})_`
        )
      : ['_Aucune recommandation générée à ce stade._']),
    '',
    '---',
    '',
    '# PARTIE 9 — SYNTHÈSE FINALE',
    `1. **Fonctionnement réel :** ${dossier.partie9.q1FonctionnementReel || '_Information absente_'}`,
    `2. **Acteurs structurants :** ${dossier.partie9.q2ActeursStructurants || '_Information absente_'}`,
    `3. **Principales interactions :** ${dossier.partie9.q3PrincipalesInteractions || '_Information absente_'}`,
    `4. **Circulation financements & revenus :** ${dossier.partie9.q4CirculationFinancementsRevenus || '_Information absente_'}`,
    `5. **Création & captation de valeur :** ${dossier.partie9.q5CreationEtCaptationValeur || '_Information absente_'}`,
    `6. **Synergies améliorant la performance :** ${dossier.partie9.q6SynergiesPerformance || '_Information absente_'}`,
    `7. **Modèles de réussite :** ${dossier.partie9.q7ModelesReussite || '_Information absente_'}`,
    `8. **Principaux blocages :** ${dossier.partie9.q8PrincipauxBlocages || '_Information absente_'}`,
    `9. **Opportunités de coopération :** ${dossier.partie9.q9OpportunitesCooperation || '_Information absente_'}`,
    `10. **Actions de renforcement durable :** ${dossier.partie9.q10ActionsRenforcementDurable || '_Information absente_'}`,
    '',
    '### Représentation synthétique',
    dossier.partie9.representationSynthetique || '_À générer_',
    '',
    '---',
    '',
    '## CONTRADICTIONS & DONNÉES MANQUANTES',
    ...(dossier.contradictions.length > 0
      ? dossier.contradictions.map(
          (c) => `- **Contradiction (${c.section}) :** ${c.description} [${c.sourceA} vs ${c.sourceB}]`
        )
      : ['- Aucune contradiction détectée.']),
    ...(dossier.gaps.filter((g) => !g.resolved).length > 0
      ? dossier.gaps.filter((g) => !g.resolved).map((g) => `- **Donnée manquante (${g.section}) :** ${g.title}`)
      : ['- Aucune donnée manquante critique.']),
  ];

  return lines.join('\n');
}
