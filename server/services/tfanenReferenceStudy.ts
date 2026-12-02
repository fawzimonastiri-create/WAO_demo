import { NationalReferenceStudy } from '../../src/models/nationalStrategyTypes';
import {
  ActorRelationship,
  FundingMechanism,
  ICCActor,
  ICCSector,
} from '../../src/models/types';
import {
  AgentPatchPayload,
  ValueChainDossier,
} from '../../src/models/valueChainTypes';
import {
  createInitialDossier,
  refreshDossierMetrics,
} from './valueChainDossierEngine';

export const TFANEN_SOURCE_CITATION =
  'Étude stratégique : Feuille de Route pour le Développement des ICC en Tunisie (Projet Tfanen – Tunisie Créative, UE / MAC / Matine Consulting)';

export const TFANEN_REFERENCE_STUDY: NationalReferenceStudy = {
  id: 'study-tfanen-icc-tunisie-2022-2030',
  title:
    'Analyse Stratégique et Opérationnelle de la Feuille de Route pour le Développement des Industries Culturelles et Créatives en Tunisie',
  shortName: 'Feuille de Route ICC Tunisie (Tfanen / MAC)',
  territory: 'Tunisie',
  referencePeriod: '2019–2030 (Enquête 2021, Subventions 2019, Chronogramme GAR 2022–2030)',
  frameworkProgram:
    'Projet Tfanen – Tunisie Créative (Union Européenne, Ministère des Affaires Culturelles, exécution méthodologique Matine Consulting)',
  partners: [
    'Ministère des Affaires Culturelles (MAC)',
    'Union Européenne (Programme Tfanen – Tunisie Créative)',
    'Matine Consulting',
    'APII & INS (Nomenclature et statistiques)',
  ],
  visionGlobale: 'Ériger les ICC en véritable vecteur de développement et de relance économique en Tunisie.',
  officialIccDefinition:
    "Toute industrie trouvant son origine dans la créativité individuelle, l'habileté et le talent, et qui possède le potentiel de produire de la richesse et de l'emploi à travers la création et l'exploitation de la propriété intellectuelle.",
  theoreticalModelsBenchmarked: [
    'DCMS (Department for Culture, Media and Sport — Royaume-Uni)',
    'Modèle en cercles concentriques de David Throsby',
    "Modèle fondé sur le droit d'auteur de l'OMPI",
    'Modèle des textes symboliques',
    "Cadre pour les statistiques culturelles de l'UNESCO",
    'Méthodologie Americans for the Arts',
  ],
  countriesBenchmarked: [
    'France',
    'Royaume-Uni',
    'Espagne',
    'Italie',
    'Autriche',
    'Finlande',
    'Allemagne',
    'Suisse',
    'Pologne',
    'Corée du Sud',
    'Jordanie',
    'Australie',
  ],
  explicitExclusions: [
    {
      domain: 'Artisanat',
      governingAuthority: "Ministère du Tourisme et de l'Artisanat",
      rationale:
        "Explicitement exclu du cadre conceptuel national des ICC car relevant d'une tutelle ministérielle distincte (bien qu'hybridé avec le design dans d'autres benchmarks internationaux).",
    },
    {
      domain: 'Architecture & Design (activités réduites dans la feuille de route)',
      governingAuthority: 'Ordres professionnels autonomes et autres tutelles ministérielles',
      rationale:
        'Intégrés à la nomenclature des 11 filières, mais avec un nombre réduit d’activités dédiées en raison de leur dépendance à des ordres professionnels et tutelles externes au MAC.',
    },
  ],
  empiricalSurvey: {
    year: 2021,
    respondentsCount: 722,
    inadequateLegalFrameworkPct: 64,
    inadequateLegalBreakdown: {
      stronglyAgreePct: 42,
      moderatelyAgreePct: 22,
    },
    dysfunctionalSubsidiesPct: 72,
    annualStateBudgetApproxMillionTnd: 50,
    analyzedDisbursedEnvelope2019MillionTnd: 46.3,
    phase1SourcesSummary: [
      'Environ 70 entretiens approfondis avec 8 experts sectoriels',
      '22 entretiens bilatéraux (structures publiques MAC + opérateurs privés des 11 filières)',
      '43 rapports diagnostiques et études sectorielles tunisiennes et internationales',
      'Questionnaire national en ligne (720 à 722 réponses exploitables)',
      'Cartographies des chaînes de valeur et matrices SWOT par filière',
    ],
  },
  scoringMethodology: {
    impactCriteria: [
      'Amélioration de l’employabilité des professionnels',
      'Augmentation prévisionnelle du chiffre d’affaires sectoriel',
      'Stimulation de la création de nouvelles entreprises formelles',
    ],
    impactRange: '3 à 15 (3 sous-indicateurs notés de 1 à 5)',
    feasibilityCriteria: [
      'Soutenabilité de l’enveloppe budgétaire requise',
      'Rapidité d’exécution temporelle',
      'Niveau de dépendance vis-à-vis d’autres ministères partenaires',
    ],
    feasibilityRange: '3 à 15 (3 sous-indicateurs notés de 1 à 5)',
    priorityThresholds: [
      {
        code: 'P1',
        label: 'Priorité 1 — Vital / Urgent',
        rule: 'Score Total (Impact + Faisabilité) ≥ 20',
        count: 22,
      },
      {
        code: 'P2',
        label: 'Priorité 2 — Structurel (moyen terme)',
        rule: 'Score Total entre 14 et 19',
        count: 73,
      },
      {
        code: 'P3',
        label: 'Priorité 3 — Long terme / Secondaire',
        rule: 'Score Total ≤ 13',
        count: 13,
      },
    ],
  },
  officialSectors: [
    {
      id: 'sec-off-festivals',
      officialName: 'Festivals et événements culturels',
      perimeterDescription:
        "Conception, programmation artistique, organisation logistique, billetterie et accueil des manifestations et festivals d'envergure.",
      mappedObservatorySectors: ['Musique, Spectacle vivant & Théâtre', 'Tiers-lieux & Fablabs culturels'],
      nat2009Codes: ['NAT 90 (classe mixte)'],
      statisticalBlindSpots: 'Regroupement statistique empêchant d’isoler l’emploi permanent vs saisonnier.',
      publicFunding2019MillionTnd: 11.4,
      publicFunding2019SharePct: 25,
      roadmapIntensity: 'Forte',
      keyRoadmapMeasures: [
        'Contrats d’objectifs 3 ans pour les directeurs de grands festivals',
        'Plafonnement des invitations gratuites à 10 % max de la jauge (ENPFMCA)',
        'Revalorisation tarifaire pour accroître l’autofinancement',
      ],
    },
    {
      id: 'sec-off-patrimoine',
      officialName: 'Patrimoine',
      perimeterDescription:
        'Gestion, conservation, restauration et valorisation des sites archéologiques, monuments historiques, musées et réserves naturelles.',
      mappedObservatorySectors: ['Patrimoine culturel & Musées'],
      nat2009Codes: ['NAT 91'],
      statisticalBlindSpots: 'Divergences de périmètre entre bases INP/AMVPPC, INS et RNE.',
      publicFunding2019MillionTnd: 8.5,
      publicFunding2019SharePct: 18,
      roadmapIntensity: 'Forte',
      keyRoadmapMeasures: [
        'Modernisation du code du patrimoine pour autoriser les PPP',
        'Assouplissement des marchés publics pour la restauration et le matériel d’art',
        'Numérisation du patrimoine et plateforme numérique dédiée (Produit 3.3)',
      ],
    },
    {
      id: 'sec-off-cinema',
      officialName: 'Cinéma et vidéo',
      perimeterDescription:
        'Production de longs et courts métrages, post-production (VFX, mixage, étalonnage), distribution, exploitation en salle et vidéo à la demande.',
      mappedObservatorySectors: ['Cinéma, Audiovisuel & Animation'],
      nat2009Codes: ['NAT 59.1'],
      statisticalBlindSpots: 'Sous-représentation de la VOD et des prestations numériques.',
      publicFunding2019MillionTnd: 7.2,
      publicFunding2019SharePct: 16,
      roadmapIntensity: 'Forte',
      keyRoadmapMeasures: [
        'Digitalisation immédiate des autorisations de tournage sous l’égide du CNCI',
        'Système de billetterie électronique centralisée et interconnectée géré par le CNCI',
        'Réhabilitation des salles de cinéma de proximité et numérisation des archives',
      ],
    },
    {
      id: 'sec-off-scene',
      officialName: 'Arts de la scène',
      perimeterDescription:
        'Théâtre, danse, arts du cirque, spectacles vivants et structures de production scénique professionnelles et associatives.',
      mappedObservatorySectors: ['Musique, Spectacle vivant & Théâtre'],
      nat2009Codes: ['NAT 90 (classe mixte avec musique et arts visuels)'],
      statisticalBlindSpots: 'Le code NAT 90 ne sépare pas arts de la scène, musique et arts visuels.',
      publicFunding2019MillionTnd: 6.2,
      publicFunding2019SharePct: 13,
      roadmapIntensity: 'Forte',
      keyRoadmapMeasures: [
        'Statut juridique du créateur / artiste avec couverture sociale et médicale (Produit 1.4)',
        'Contrats d’objectifs 3 ans pour les EPNA',
        'Professionnalisation des régisseurs son/lumière, tourneurs et agents de diffusion',
      ],
    },
    {
      id: 'sec-off-edition',
      officialName: 'Édition',
      perimeterDescription:
        "Édition de livres imprimés et numériques, presse écrite d'information, revues spécialisées, publications savantes et services de licence.",
      mappedObservatorySectors: ['Édition, Presse & Littérature'],
      nat2009Codes: ['NAT 58.1'],
      statisticalBlindSpots: 'Données de tirages, ventes réelles et licences numériques lacunaires.',
      publicFunding2019MillionTnd: 5.5,
      publicFunding2019SharePct: 12,
      roadmapIntensity: 'Forte',
      keyRoadmapMeasures: [
        'Refonte de la politique nationale du livre via la coédition public-privé (Produit 5.1)',
        'Application coercitive des lois sur le droit d’auteur et lutte contre le piratage',
        'Chèque Culture pour stimuler la fréquentation des librairies par les jeunes',
      ],
    },
    {
      id: 'sec-off-musique',
      officialName: 'Musique',
      perimeterDescription:
        'Création musicale, interprétation, enregistrement sonore en studio, édition phonographique, fabrication d’instruments et distribution audio.',
      mappedObservatorySectors: ['Musique, Spectacle vivant & Théâtre'],
      nat2009Codes: ['NAT 90 (classe mixte)'],
      statisticalBlindSpots: 'Revenus streaming, droits phonographiques et micro-structures invisibles dans NAT 2009.',
      publicFunding2019MillionTnd: 5.5,
      publicFunding2019SharePct: 12,
      roadmapIntensity: 'Forte',
      keyRoadmapMeasures: [
        'Élargissement de la redevance pour copie privée aux supports numériques (USB, mémoires, smartphones)',
        'Renforcement de l’OTDAV et accords bilatéraux de réciprocité',
        'Statut juridique et protection sociale de l’artiste',
      ],
    },
    {
      id: 'sec-off-arts-visuels',
      officialName: 'Arts visuels',
      perimeterDescription:
        'Peinture, sculpture, gravure, photographie d’art, installations contemporaines et exploitation de galeries d’exposition.',
      mappedObservatorySectors: ['Arts visuels & Plastiques'],
      nat2009Codes: ['NAT 90 (classe mixte avec musique et spectacle vivant)'],
      statisticalBlindSpots:
        'Le code NAT 90 amalgame arts visuels, musique et spectacle vivant ; absence de ventilation de la valeur ajoutée propre.',
      publicFunding2019MillionTnd: 2.0,
      publicFunding2019SharePct: 4,
      roadmapIntensity: 'Moyenne',
      keyRoadmapMeasures: [
        'Aménagement d’ateliers d’artistes et de résidences de création sur le territoire (Produit 3.2)',
        'Vulgarisation de la loi sur le mécénat culturel auprès du patronat et réactivation du FGIC (SOTUGAR)',
        'Statut juridique du créateur (Produit 1.4) et assouplissement des achats publics d’œuvres/matériel d’art',
      ],
    },
    {
      id: 'sec-off-medias',
      officialName: 'Médias audiovisuels',
      perimeterDescription:
        'Services de télévision, radiodiffusion hertzienne et par satellite, télédiffusion en ligne, services délinéarisés et podcasting.',
      mappedObservatorySectors: ['Médias numériques & Podcast', 'Cinéma, Audiovisuel & Animation'],
      nat2009Codes: ['NAT 60'],
      statisticalBlindSpots: 'Nouveaux médias natifs (podcasts, webTV, streaming) peu captés par les nomenclatures anciennes.',
      publicFunding2019MillionTnd: null,
      publicFunding2019SharePct: null,
      roadmapIntensity: 'Moyenne',
      keyRoadmapMeasures: [
        'Soutien au développement de plateformes de streaming et médias délinéarisés tunisiens (Produit 3.3)',
        'Numérisation des archives audiovisuelles nationales',
        'Application des droits voisins et droits numériques via OTDAV',
      ],
    },
    {
      id: 'sec-off-jeux-video',
      officialName: 'Jeux vidéo et interactivité',
      perimeterDescription:
        'Conception, développement de logiciels de jeux, production graphique et sonore, édition, distribution physique et jeux en ligne.',
      mappedObservatorySectors: ['Jeux vidéo, e-Sport & XR'],
      nat2009Codes: ['NAT 58.21 (restreint à l’édition électronique)'],
      statisticalBlindSpots:
        'Le code 58.21 restreint le jeu vidéo à l’édition électronique, occultant la programmation, le graphisme 3D et la distribution.',
      publicFunding2019MillionTnd: 0,
      publicFunding2019SharePct: 0,
      roadmapIntensity: 'Moyenne',
      keyRoadmapMeasures: [
        'Exclues des subventions MAC 2019 : intégration via incitations fiscales directes et Creative Act',
        'Fonds d’investissement pour le développement des ICC (CDC + TICDCE)',
        'Cursus diplômants dédiés : level designers, infographistes 3D, animateurs (Produit 4.3)',
      ],
    },
    {
      id: 'sec-off-design',
      officialName: 'Design et services créatifs',
      perimeterDescription:
        'Design de produits industriels, design graphique, mode, stylisme, décoration d’intérieur et communication publicitaire.',
      mappedObservatorySectors: ['Design, Mode & Métiers d\'art'],
      nat2009Codes: ['NAT 74.1 / NAT 73'],
      statisticalBlindSpots: 'Filière exclue des aides directes MAC 2019 et dispersée entre plusieurs tutelles.',
      publicFunding2019MillionTnd: 0,
      publicFunding2019SharePct: 0,
      roadmapIntensity: 'Réduite (tutelles externes)',
      keyRoadmapMeasures: [
        'Accès aux incitations fiscales du Creative Act et au fonds CDC/TICDCE',
        'Rapprochement potentiel avec l’artisanat (exclu du périmètre MAC) et l’industrie via l’APII',
      ],
    },
    {
      id: 'sec-off-architecture',
      officialName: 'Architecture',
      perimeterDescription:
        'Activités d’architecture de bâtiments, aménagement urbain, architecture rurale, élaboration de plans et maîtrise d’œuvre.',
      mappedObservatorySectors: ['Architecture & Urbanisme culturel'],
      nat2009Codes: ['NAT 71.11'],
      statisticalBlindSpots: 'Pilotée par des ordres professionnels autonomes ; faible intégration dans les statistiques MAC.',
      publicFunding2019MillionTnd: null,
      publicFunding2019SharePct: null,
      roadmapIntensity: 'Réduite (tutelles externes)',
      keyRoadmapMeasures: [
        'Synergie avec le code du patrimoine et les PPP de réhabilitation urbaine/patrimoniale',
      ],
    },
  ],
  garEffects: [
    {
      id: 'effet-1',
      number: 1,
      title: 'Un cadre institutionnel modernisé et favorisant le développement du secteur',
      totalActivities: 41,
      timelineDistribution: { y2022: 8, y2023: 25, y2025: 6, y2030: 2 },
      priorityDistribution: { p1: 11, p2: 28, p3: 2 },
      products: [
        {
          code: '1.1',
          title: 'Lois et décrets régissant les ICC modernisés et assouplis',
          keyMeasures: [
            'Allègement et digitalisation des autorisations de tournage sous l’égide du CNCI',
            'Modernisation du code du patrimoine pour autoriser les PPP',
            'Assouplissement des marchés publics pour le matériel d’art et la restauration',
          ],
          leadInstitutions: ['MAC', 'CNCI', 'INP', 'Présidence du Gouvernement'],
        },
        {
          code: '1.2',
          title: 'Cahiers des charges des filières améliorés et actualisés',
          keyMeasures: [
            'Billetterie électronique centralisée et interconnectée obligatoire pour les salles/distributeurs de cinéma (CNCI)',
          ],
          leadInstitutions: ['MAC', 'CNCI'],
        },
        {
          code: '1.3',
          title: "ICC identifiées par les institutions de l'État et pilotées par des organisations dédiées",
          keyMeasures: [
            'Adoption officielle de la nomenclature des 11 filières ICC (MAC, APII, INS)',
            'Création d’une Direction Générale chargée des ICC (DGICC) au sein du MAC',
            'Centralisation de la gestion cinématographique au CNCI',
          ],
          leadInstitutions: ['MAC', 'DGICC', 'APII', 'INS', 'CNCI'],
        },
        {
          code: '1.4',
          title: 'Statut du créateur défini et reconnu juridiquement',
          keyMeasures: [
            'Statut juridique de l’artiste inclusif avec couverture sociale, médicale et professionnelle',
          ],
          leadInstitutions: ['MAC', 'Ministère des Affaires Sociales'],
        },
        {
          code: '1.5',
          title: 'Gestion publique des filières revue de manière à les développer',
          keyMeasures: [
            'Contrats d’objectifs de 3 ans (renouvelables 1 fois) pour directeurs d’EPNA et grands festivals',
            'Plafonnement des invitations gratuites à 10 % max de la jauge (ENPFMCA) et revalorisation tarifaire',
          ],
          leadInstitutions: ['MAC', 'EPNA', 'ENPFMCA'],
        },
      ],
    },
    {
      id: 'effet-2',
      number: 2,
      title: 'Un accès au financement plus fluide et facilité pour les créateurs et porteurs de projet',
      totalActivities: 29,
      timelineDistribution: { y2022: 5, y2023: 10, y2025: 12, y2030: 2 },
      priorityDistribution: { p1: 8, p2: 17, p3: 4 },
      products: [
        {
          code: '2.1',
          title: "Batterie d'outils d'incitation à l'investissement privé mise en place",
          keyMeasures: [
            'Promulgation du « Creative Act » (crédits d’impôt, facilités de création et d’export)',
            'Réactivation du Fonds de Garantie des Industries Culturelles (FGIC) géré par la SOTUGAR',
            'Vulgarisation de la loi sur le mécénat culturel et incitations fiscales pour les jeux vidéo',
          ],
          leadInstitutions: ['Ministère des Finances', 'SOTUGAR', 'MAC'],
        },
        {
          code: '2.2',
          title: "Système d'aides et subventions restructuré pour plus d'efficacité, d'efficience et d'équité",
          keyMeasures: [
            'Refonte des commissions d’attribution des ~50 M TND annuels',
            'Séparation évaluation artistique vs contrôle financier et évaluation d’impact a posteriori',
          ],
          leadInstitutions: ['MAC', 'DGICC'],
        },
        {
          code: '2.3',
          title: 'Sources de financement public des ICC diversifiées',
          keyMeasures: [
            'Élargissement en loi de finances de la redevance copie privée aux supports numériques (USB, mémoires, smartphones)',
            'Création du Fonds d’investissement pour le développement des ICC (CDC + Fonds TIC TICDCE)',
          ],
          leadInstitutions: ['Ministère des Finances', 'CDC', 'TICDCE', 'MAC'],
        },
        {
          code: '2.4',
          title: "Droits d'auteur préservés et gestion collective rendue plus efficace",
          keyMeasures: [
            'Application coercitive de la loi sur la propriété littéraire et artistique (Intérieur, Justice, Commerce, Douanes)',
            'Renforcement des prérogatives de l’OTDAV et accords bilatéraux de réciprocité',
          ],
          leadInstitutions: ['OTDAV', 'Présidence du Gouvernement', 'Intérieur', 'Justice', 'Commerce', 'Douanes'],
        },
      ],
    },
    {
      id: 'effet-3',
      number: 3,
      title: 'Une infrastructure physique et digitale mise à niveau permettant d’exploiter le potentiel des ICC',
      totalActivities: 14,
      timelineDistribution: { y2022: 0, y2023: 6, y2025: 4, y2030: 4 },
      priorityDistribution: { p1: 2, p2: 9, p3: 3 },
      products: [
        {
          code: '3.1',
          title: 'Maisons de la culture adaptées pour une programmation riche et régulière dans les régions',
          keyMeasures: ['Contractualisation et délégation de programmation avec artistes et associations locales'],
          leadInstitutions: ['MAC', 'Délégations régionales', 'Associations locales'],
        },
        {
          code: '3.2',
          title: 'Lieux culturels réaménagés, exploités à leur plein potentiel et mis à disposition des créateurs',
          keyMeasures: ['Réouverture des salles de cinéma de proximité, ateliers d’artistes et résidences de création'],
          leadInstitutions: ['MAC', 'Collectivités locales'],
        },
        {
          code: '3.3',
          title: 'Œuvres culturelles et créatives numérisées et plateformes digitales créées',
          keyMeasures: [
            'Numérisation des archives cinématographiques, audiovisuelles et scéniques',
            'Plateforme numérique patrimoine et soutien aux plateformes tunisiennes de streaming/médias délinéarisés',
          ],
          leadInstitutions: ['MAC', 'CNCI', 'INP'],
        },
        {
          code: '3.4',
          title: "Transformation digitale de l'administration culturelle initiée",
          keyMeasures: [
            'Informatisation intégrale des directions du MAC et dématérialisation des dossiers de subvention',
            'Publication systématique d’indicateurs culturels en Open Data',
          ],
          leadInstitutions: ['MAC', 'DGICC'],
        },
      ],
    },
    {
      id: 'effet-4',
      number: 4,
      title: 'Des métiers de la culture adaptés aux exigences actuelles et futures du marché du travail',
      totalActivities: 13,
      timelineDistribution: { y2022: 0, y2023: 2, y2025: 8, y2030: 3 },
      priorityDistribution: { p1: 0, p2: 10, p3: 3 },
      products: [
        {
          code: '4.1',
          title: 'Cursus de formation de base et diplômante améliorés pour combler les déficits techniques',
          keyMeasures: ['Formation aux métiers en pénurie : conservateurs, restaurateurs, régisseurs son/lumière, VFX'],
          leadInstitutions: ['MESRS', 'MAC'],
        },
        {
          code: '4.2',
          title: 'Compétences entrepreneuriales et managériales des créateurs renforcées',
          keyMeasures: [
            'Master professionnel en management culturel (MAC - MESRS)',
            'Formation continue (business plans, levée de fonds, négociation bancaire)',
          ],
          leadInstitutions: ['MAC', 'MESRS', 'Ministère de la Formation Professionnelle'],
        },
        {
          code: '4.3',
          title: 'Nouveaux métiers créatifs créés et professionnalisés par des filières adaptées',
          keyMeasures: [
            'Cursus jeux vidéo (level designers, infographistes 3D, animateurs)',
            'Professionnalisation de la régie de diffusion scénique (tourneurs, agents de diffusion)',
          ],
          leadInstitutions: ['MESRS', 'Ministère de la Formation Professionnelle'],
        },
      ],
    },
    {
      id: 'effet-5',
      number: 5,
      title: 'Une scène culturelle dynamique favorisant l’exposition aux produits culturels',
      totalActivities: 11,
      timelineDistribution: { y2022: 1, y2023: 4, y2025: 6, y2030: 0 },
      priorityDistribution: { p1: 1, p2: 9, p3: 1 },
      products: [
        {
          code: '5.1',
          title: "Partenariats et rencontres entre parties prenantes de l'écosystème encouragés",
          keyMeasures: [
            'Plateformes de réseautage professionnel',
            'Coédition entre institutions publiques et maisons d’édition privées',
          ],
          leadInstitutions: ['MAC', 'Éditeurs privés', 'Associations'],
        },
        {
          code: '5.2',
          title: 'Exposition du public, et particulièrement des jeunes, aux produits culturels renforcée',
          keyMeasures: [
            'Généralisation des clubs culturels et ciné-clubs scolaires (MAC - Ministère de l’Éducation)',
            'Expérimentation et déploiement du « Chèque Culture » pour solvabiliser la demande jeune',
          ],
          leadInstitutions: ['MAC', "Ministère de l'Éducation"],
        },
      ],
    },
  ],
  interinstitutionalDependencies: [
    {
      id: 'dep-finances',
      externalAuthority: 'Ministère des Finances',
      criticalLevers: ['Creative Act (crédits d’impôt)', 'Réactivation du FGIC', 'Redevance copie privée en loi de finances'],
      blockedProductsOrReforms: ['Produit 2.1', 'Produit 2.3'],
      riskLevel: 'Critique',
    },
    {
      id: 'dep-regaliens',
      externalAuthority: 'Présidence du Gouvernement & Ministères régaliens (Intérieur, Justice, Commerce, Douanes)',
      criticalLevers: ['Application coercitive de la loi sur la propriété littéraire et artistique', 'Lutte contre le piratage', 'Coordination interministérielle'],
      blockedProductsOrReforms: ['Produit 2.4', 'Pilotage global des 108 activités'],
      riskLevel: 'Critique',
    },
    {
      id: 'dep-ticdce',
      externalAuthority: 'Ministère des Technologies de la Communication (TICDCE)',
      criticalLevers: ['Co-gestion du fonds d’investissement ICC (avec CDC)', 'Aides jeux vidéo', 'Haut débit et plateformes digitales'],
      blockedProductsOrReforms: ['Produit 2.3', 'Produit 3.3'],
      riskLevel: 'Élevé',
    },
    {
      id: 'dep-mesrs',
      externalAuthority: "Ministère de l'Enseignement Supérieur (MESRS) & Ministère de la Formation Professionnelle",
      criticalLevers: ['Création du Master management culturel', 'Refonte des maquettes et cursus jeux vidéo / métiers techniques'],
      blockedProductsOrReforms: ['Effet 4 (Produits 4.1, 4.2, 4.3)'],
      riskLevel: 'Élevé',
    },
  ],
  methodologicalReservations: [
    {
      id: 'res-consult',
      category: 'Biais de consultation',
      title: 'Rédaction des fiches produits dans un cercle restreint',
      description:
        "Bien que l'enquête initiale 2021 ait touché 722 répondants, les fiches produits ont été arbitrées par 8 experts sectoriels et une dizaine de représentants du MAC. La consultation élargie aux acteurs régionaux et syndicaux reste à mener.",
      mitigationCondition: 'Organiser le 3e cercle de validation avec l’écosystème décentralisé et les syndicats.',
    },
    {
      id: 'res-asym',
      category: 'Couverture sectorielle',
      title: 'Disparité d’intensité programmatique et exclusion de l’Artisanat',
      description:
        'Cinéma (CNCI), Patrimoine (INP/AMVPPC), Édition et Festivals concentrent l’essentiel des mesures ; Design et Architecture restent marginaux et l’Artisanat est exclu.',
      mitigationCondition: 'Articuler la feuille de route avec les ordres professionnels et le Ministère du Tourisme/Artisanat.',
    },
    {
      id: 'res-inter',
      category: 'Dépendance interinstitutionnelle',
      title: 'Plus de 50 % des 108 activités dépendent de ministères externes au MAC',
      description:
        'Sans structure de coordination placée auprès du Chef du Gouvernement, les arbitrages fiscaux (Finances), sécuritaires (Intérieur/Douanes) ou académiques (MESRS) risquent le blocage.',
      mitigationCondition: 'Instaurer une instance de gouvernance interministérielle de haut niveau.',
    },
    {
      id: 'res-stats',
      category: 'Appareil statistique',
      title: 'Divergences INS / RNE / MAC et opacité des codes NAT 2009 / CTP',
      description:
        'Le code NAT 90 mélange musique, arts visuels et spectacle vivant ; le code 58.21 réduit le jeu vidéo à l’édition électronique. Les chiffres sur entreprises actives et emploi formel divergent entre INS, RNE et MAC.',
      mitigationCondition: 'Adopter officiellement la nomenclature des 11 filières (Produit 1.3) et créer la DGICC.',
    },
  ],
  sourceAttribution: TFANEN_SOURCE_CITATION,
  createdAt: '2026-11-28T19:08:00.000Z',
  updatedAt: '2026-11-28T19:08:00.000Z',
};

/**
 * Construit le dossier Chaîne de Valeur macro complet (9 parties à 100%)
 * ancré exclusivement sur les faits et chiffres de l'étude Tfanen / MAC.
 */
export function buildMacroTfanenValueChainDossier(): ValueChainDossier {
  const base = createInitialDossier({
    id: 'vc-tfanen-icc-tunisie-macro',
    title: 'Écosystème Global des ICC — Tunisie (Étude Tfanen / MAC)',
    filiere: 'Écosystème Global des ICC (11 Filières Officielles)',
    territoire: 'Tunisie',
    periodeReference: '2019–2030 (Enquête 2021, Subventions 2019)',
    perimetreGeographique: 'National — 24 gouvernorats de la Tunisie (avec enjeu de décentralisation)',
    perimetreEconomique:
      '11 filières ICC officielles (Architecture, Patrimoine, Arts visuels, Arts de la scène, Musique, Édition, Cinéma & vidéo, Médias audiovisuels, Design & services créatifs, Jeux vidéo & interactivité, Festivals & événements culturels) — hors Artisanat',
  });

  const src = [TFANEN_SOURCE_CITATION];

  const dossier: ValueChainDossier = {
    ...base,
    partie1: {
      identification: {
        ...base.partie1.identification,
        documentsAnalyses: [
          TFANEN_SOURCE_CITATION,
          'Enquête nationale 2021 (722 répondants professionnels ICC)',
          'Analyse des subventions publiques MAC (exercice 2019 — 46,3 M TND)',
          '43 rapports diagnostiques et benchmark de 12 pays / 6 modèles internationaux',
        ],
      },
      definition: {
        definitionFiliere: {
          value: TFANEN_REFERENCE_STUDY.officialIccDefinition,
          status: 'Fait documenté',
          sources: src,
        },
        principalesActivites: {
          value: [
            'Création amont (artistique, littéraire, audiovisuelle, design, développement interactif)',
            'Production et fabrication (ateliers, studios, tournages, spectacles, édition)',
            'Distribution physique et numérique (salles, librairies, galeries, VOD/streaming)',
            'Diffusion et mise à disposition (festivals, maisons de la culture, musées, plateformes)',
            'Gestion collective et exploitation de la propriété intellectuelle (OTDAV)',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        produitsServicesExperiences: {
          value: [
            'Œuvres d’art visuelles, spectacles vivants, concerts et enregistrements musicaux',
            'Films, séries, programmes TV/radio, podcasts et jeux vidéo',
            'Livres imprimés et numériques, presse spécialisée',
            'Sites patrimoniaux, musées, festivals culturels et services d’architecture/design',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        specificitesEconomiquesCreatives: {
          value:
            "Potentiel économique sous-exploité : dépendance historique à l'État (environ 50 M TND/an), poids prépondérant des festivals (25 % des aides analysées 2019) et exclusion des filières industrielles numériques (Jeux vidéo et Design : 0 % des aides MAC 2019). L'Artisanat est explicitement exclu du périmètre ICC.",
          status: 'Fait documenté',
          sources: src,
        },
        relationsAutresFilieresICC: {
          value: [
            'Hybridation Design ↔ Artisanat (limitée institutionnellement par la tutelle Tourisme/Artisanat)',
            'Patrimoine ↔ Architecture & Numérique (PPP de restauration et numérisation d’archives)',
            'Édition / Cinéma / Musique ↔ Éducation (clubs scolaires et Chèque Culture)',
          ],
          status: 'Fait documenté',
          sources: src,
        },
      },
      caracteristiques: {
        organisationGenerale: {
          value:
            'Écosystème piloté centralement par le Ministère des Affaires Culturelles (MAC) via des EPNA et agences spécialisées (CNCI, INP, AMVPPC, ENPFMCA, OTDAV), mais dépendant à plus de 50 % d’autres ministères (Finances, TICDCE, MESRS, Intérieur/Justice/Commerce/Douanes).',
          status: 'Fait documenté',
          sources: src,
        },
        niveauStructuration: {
          value:
            'Structuration asymétrique : filières à tutelle publique forte (Cinéma, Patrimoine, Édition, Festivals) mieux dotées ; filières émergentes (Jeux vidéo, Design) peu couvertes et statistiques nationales opaques (NAT 90 mélangeant 3 filières ; NAT 58.21 réduisant le jeu vidéo à l’édition électronique).',
          status: 'Fait documenté',
          sources: src,
        },
        diversiteActeurs: {
          value:
            'Créateurs indépendants sans statut social protecteur, PME créatives, opérateurs privés (galeries, producteurs, éditeurs, studios), associations culturelles locales, EPNA/maisons de la culture et bailleurs internationaux (UE/Tfanen).',
          status: 'Fait documenté',
          sources: src,
        },
        modesProduction: {
          value:
            'Mixte : production subventionnée ponctuellement par l’État (46,3 M TND analysés en 2019), co-production ou appui international (UE), et production marchande privée limitée par le faible accès au crédit bancaire et la mise en sommeil du FGIC.',
          status: 'Fait documenté',
          sources: src,
        },
        principauxMarches: {
          value:
            'Marché domestique contraint par la faible solvabilisation de la demande (réponse envisagée : Chèque Culture) et billetteries souvent non interconnectées ou saturées d’invitations gratuites ; potentiel d’export freiné par les barrières administratives et le piratage.',
          status: 'Fait documenté',
          sources: src,
        },
        specificitesTerritoriales: {
          value:
            'Maillage de maisons de la culture dans les régions nécessitant une délégation de programmation aux artistes et associations locales (Produit 3.1) et un réaménagement d’ateliers/salles de proximité (Produit 3.2) ; cercle de validation régional encore à élargir.',
          status: 'Fait documenté',
          sources: src,
        },
        contraintesReglementaires: {
          value:
            '64 % des 722 professionnels interrogés en 2021 jugent le cadre juridique inadapté (42 % tout à fait, 22 % moyennement) : autorisations préalables lourdes (tournages), rigidité des marchés publics (restauration patrimoine), absence de statut du créateur et textes obsolètes face au streaming/droits numériques.',
          status: 'Fait documenté',
          sources: src,
        },
      },
    },
    partie2: {
      etapes: [
        {
          id: 'st-tf-1',
          order: 1,
          etape: '1. Recherche, formation & préparation',
          fonctionPrincipale: 'Développement des compétences, R&D créative et accès aux résidences',
          activites: ['Formation initiale & continue', 'Résidences artistiques', 'Élaboration de business plans'],
          acteursConcernes: ['MESRS', 'Ministère Formation Professionnelle', 'MAC', 'Créateurs'],
          valeurCreee: 'Capital humain et technicité (métiers en pénurie : VFX, régisseurs, restaurateurs, level designers)',
          produitOuResultat: 'Talents qualifiés et projets bancables',
          ressourcesNecessaires: ['Cursus adaptés (Master management culturel)', 'Ateliers et résidences (Produit 3.2)'],
          competencesMobilisees: ['Gestion entrepreneuriale', 'Ingénierie culturelle', 'Métiers numériques 3D/jeu vidéo'],
          coutsOuInvestissementsConnus: 'Non chiffré séparément dans l’étude',
          revenusOuValorisationsPossibles: 'Employabilité accrue et création d’entreprises formelles',
          dependancesAutresEtapes: ['Homologation MESRS (long terme, aucune activité P1 en Effet 4)'],
          maillonsManquants: ['Déficit de compétences managériales et financières des créateurs'],
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'st-tf-2',
          order: 2,
          etape: '2. Création et conception',
          fonctionPrincipale: 'Production de propriété intellectuelle originale',
          activites: ['Écriture, composition, design, prototypage de jeux, création plastique'],
          acteursConcernes: ['Auteurs', 'Artistes', 'Architectes', 'Designers', 'Studios'],
          valeurCreee: 'Actifs immatériels protégés par la propriété intellectuelle',
          produitOuResultat: 'Œuvres originales, scénarios, prototypes',
          ressourcesNecessaires: ['Statut juridique du créateur (Produit 1.4)', 'Bourses & fonds de création'],
          competencesMobilisees: ['Créativité individuelle, habileté, talent'],
          coutsOuInvestissementsConnus: 'Précarité sociale non couverte actuellement',
          revenusOuValorisationsPossibles: 'Droits d’auteur (OTDAV), cessions de licences',
          dependancesAutresEtapes: ['Protection sociale et reconnaissance juridique préalable'],
          maillonsManquants: ['Absence de statut légal protecteur du créateur'],
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'st-tf-3',
          order: 3,
          etape: '3. Production et financement',
          fonctionPrincipale: 'Financement, fabrication, tournage, édition et mise en scène',
          activites: ['Financement public/privé', 'Tournage/Enregistrement', 'Fabrication & Restauration'],
          acteursConcernes: ['MAC', 'CNCI', 'INP', 'SOTUGAR (FGIC)', 'CDC', 'TICDCE', 'Producteurs privés'],
          valeurCreee: 'Transformation des idées en biens et services culturels commercialisables',
          produitOuResultat: 'Films, livres, spectacles, expositions, jeux vidéo',
          ressourcesNecessaires: ['Enveloppe ~50 M TND/an (46,3 M analysés 2019)', 'FGIC', 'Fonds ICC CDC/TICDCE'],
          competencesMobilisees: ['Production exécutive', 'Montage financier', 'Conservation/Restauration'],
          coutsOuInvestissementsConnus: '46,3 M TND d’aides publiques analysées en 2019 (sur ~50 M TND/an)',
          revenusOuValorisationsPossibles: 'Coédition, coproduction, crédits d’impôt (Creative Act)',
          dependancesAutresEtapes: ['Autorisations de tournage (CNCI)', 'Marchés publics (patrimoine)'],
          maillonsManquants: ['72 % jugent les subventions dysfonctionnelles', 'FGIC en sommeil', 'Jeux vidéo/Design exclus'],
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'st-tf-4',
          order: 4,
          etape: '4. Distribution & diffusion physique/numérique',
          fonctionPrincipale: 'Mise en marché, exploitation en salle, édition, festivals et plateformes',
          activites: ['Programmation', 'Billetterie', 'Streaming/VOD', 'Exportation'],
          acteursConcernes: ['Festivals', 'ENPFMCA', 'Maisons de la culture', 'Exploitants ciné', 'Plateformes'],
          valeurCreee: 'Rencontre avec les publics et génération de recettes de marché',
          produitOuResultat: 'Entrées billetterie, ventes, audiences numériques',
          ressourcesNecessaires: ['Billetterie électronique CNCI', 'Salles réhabilitées', 'Plateformes numériques'],
          competencesMobilisees: ['Tourneurs, agents de diffusion', 'Marketing digital'],
          coutsOuInvestissementsConnus: 'Manque à gagner lié aux invitations gratuites (>10 %) et à l’absence de billetterie connectée',
          revenusOuValorisationsPossibles: 'Billetterie revalorisée, abonnements streaming, ventes librairies',
          dependancesAutresEtapes: ['Contractualisation maisons de la culture avec associations locales'],
          maillonsManquants: ['Salles de proximité fermées', 'Absence de tourneurs/agents structurés'],
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'st-tf-5',
          order: 5,
          etape: '5. Consommation, droits & valorisation secondaire',
          fonctionPrincipale: 'Accès des publics, perception des droits et réutilisation des archives',
          activites: ['Clubs culturels scolaires', 'Chèque Culture', 'Gestion collective OTDAV', 'Numérisation archives'],
          acteursConcernes: ['Publics jeunes', 'Ministère Éducation', 'OTDAV', 'Douanes/Justice/Intérieur'],
          valeurCreee: 'Solvabilisation de la demande et réinjection des droits vers les créateurs',
          produitOuResultat: 'Redevance copie privée, droits de diffusion, archives numérisées',
          ressourcesNecessaires: ['Loi de finances copie privée numérique', 'Application anti-piratage'],
          competencesMobilisees: ['Gestion collective de PI', 'Archivage numérique'],
          coutsOuInvestissementsConnus: 'Pertes dues au piratage et copie privée non perçue sur USB/smartphones',
          revenusOuValorisationsPossibles: 'Redevance copie privée élargie, accords bilatéraux OTDAV',
          dependancesAutresEtapes: ['Pouvoir coercitif Intérieur/Justice/Commerce/Douanes'],
          maillonsManquants: ['Faible recouvrement des droits numériques et impunité du piratage'],
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
      ],
      fonctionsTransversales: [
        {
          id: 'ft-tf-gov',
          fonction: 'Institutions et réglementation',
          acteursImpliques: ['MAC', 'DGICC (à créer)', 'CNCI', 'INS', 'APII', 'Présidence du Gouvernement'],
          contributionChaine: 'Pilotage stratégique GAR/GBO, adoption nomenclature 11 filières, révision des lois et cahiers des charges.',
          lacunesIdentifiees: '64 % jugent le cadre inadapté ; dépendance à >50 % d’autres ministères sans instance interministérielle.',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'ft-tf-fin',
          fonction: 'Financement et investissement',
          acteursImpliques: ['MAC', 'Ministère Finances', 'SOTUGAR (FGIC)', 'CDC', 'TICDCE'],
          contributionChaine: 'Subventions publiques (~50 M TND/an), garanties bancaires (FGIC), capital investissement (CDC/TICDCE), mécénat.',
          lacunesIdentifiees: '72 % jugent les subventions dysfonctionnelles ; banques réticentes ; FGIC en sommeil.',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'ft-tf-pi',
          fonction: 'Gestion des droits et propriété intellectuelle',
          acteursImpliques: ['OTDAV', 'Intérieur', 'Justice', 'Commerce', 'Douanes'],
          contributionChaine: 'Protection des œuvres, perception et répartition des droits d’auteur et redevance copie privée.',
          lacunesIdentifiees: 'Piratage insuffisamment réprimé et assiette copie privée inadaptée aux supports numériques.',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'ft-tf-form',
          fonction: 'Formation et développement des compétences',
          acteursImpliques: ['MESRS', 'Ministère Formation Professionnelle', 'MAC'],
          contributionChaine: 'Master management culturel, formation entrepreneuriat et cursus jeux vidéo / métiers techniques.',
          lacunesIdentifiees: 'Aucune activité P1 ; délais longs d’homologation des maquettes pédagogiques.',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'ft-tf-num',
          fonction: 'Technologie et outils numériques',
          acteursImpliques: ['MAC', 'CNCI', 'TICDCE', 'Plateformes privées'],
          contributionChaine: 'Billetterie électronique cinéma, numérisation des archives, plateformes streaming, Open Data MAC.',
          lacunesIdentifiees: 'Dématérialisation administrative et statistiques INS/RNE/MAC encore fragmentées.',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
      ],
    },
    partie3: {
      categoriesIdentifiees: [
        'Institutions publiques',
        'Financeurs et investisseurs',
        'Intermédiaires et agents',
        'Lieux et infrastructures',
        'Organismes de formation',
        'Producteurs et entreprises créatives',
        'Créateurs et auteurs',
      ],
      fichesActeurs: [
        {
          id: 'vca-tf-mac',
          nomActeur: 'Ministère des Affaires Culturelles (MAC) & future DGICC',
          categorie: 'Institutions publiques',
          fonctionDansChaine: 'Tutelle sectorielle, financeur principal et futur pilote GAR/GBO (DGICC)',
          etapePrincipale: 'Financement & Gouvernance transversale',
          activites: ['Attribution subventions (~50 M TND/an)', 'Pilotage EPNA', 'Réformes législatives'],
          ressourcesMobilisees: ['Budget public ~50 M TND/an', 'Réseau maisons de la culture et EPNA'],
          competences: ['Politiques culturelles', 'Gestion budgétaire GBO (en déploiement)'],
          produitsOuServices: ['Subventions', 'Autorisations', 'Open Data culturel (Produit 3.4)'],
          clientsOuBeneficiaires: ['Opérateurs des 11 filières', 'EPNA', 'Publics tunisiens'],
          partenaires: ['Union Européenne (Tfanen)', 'Matine Consulting', 'INS', 'APII', 'CDC'],
          sourcesRevenusConnues: ['Budget de l’État'],
          dependances: ['Ministère des Finances, MESRS, Présidence du Gouvernement (>50 % des activités)'],
          contributionCreationValeur: 'Financeur quasi exclusif actuel devant pivoter vers la régulation et l’équité d’impact.',
          roleStructurel: 'Acteur dominant',
          evidenceStatus: 'Fait documenté',
          sourcesDocumentaires: src,
        },
        {
          id: 'vca-tf-cnci',
          nomActeur: 'CNCI (Centre National du Cinéma et de l’Image)',
          categorie: 'Institutions publiques',
          fonctionDansChaine: 'Régulation, autorisations de tournage et billetterie centralisée cinéma',
          etapePrincipale: 'Production & Distribution cinéma',
          activites: ['Délivrance autorisations tournage (à digitaliser)', 'Gestion future billetterie connectée'],
          ressourcesMobilisees: ['Prérogatives réglementaires', 'Enveloppe Cinéma 7,2 M TND (2019)'],
          competences: ['Administration filière cinématographique'],
          produitsOuServices: ['Autorisations digitalisées', 'Données billetterie centralisée'],
          clientsOuBeneficiaires: ['Producteurs', 'Distributeurs et exploitants de salles'],
          partenaires: ['MAC', 'Exploitants cinémas'],
          sourcesRevenusConnues: ['Dotations publiques'],
          dependances: ['Actualisation des textes et cahiers des charges (Produits 1.1 & 1.2)'],
          contributionCreationValeur: 'Clé de voûte de la transparence des recettes salles et de l’attractivité tournages.',
          roleStructurel: 'Acteur dominant',
          evidenceStatus: 'Fait documenté',
          sourcesDocumentaires: src,
        },
        {
          id: 'vca-tf-otdav',
          nomActeur: 'OTDAV (Organisme Tunisien des Droits d’Auteur et des Droits Voisins)',
          categorie: 'Intermédiaires et agents',
          fonctionDansChaine: 'Gestion collective des droits d’auteur et répartition de la copie privée',
          etapePrincipale: 'Exploitation des droits & valorisation secondaire',
          activites: ['Collecte des droits', 'Répartition copie privée', 'Accords de réciprocité étrangers'],
          ressourcesMobilisees: ['Cadre légal propriété littéraire et artistique'],
          competences: ['Gestion collective de PI'],
          produitsOuServices: ['Reversement des droits aux ayants droit'],
          clientsOuBeneficiaires: ['Auteurs, compositeurs, créateurs'],
          partenaires: ['Intérieur', 'Justice', 'Commerce', 'Douanes', 'Organismes étrangers'],
          sourcesRevenusConnues: ['Redevances droits d’auteur et copie privée'],
          dependances: ['Application coercitive par ministères régaliens et loi de finances sur supports numériques'],
          contributionCreationValeur: 'Assure le retour économique vers les créateurs en aval.',
          roleStructurel: 'Acteur indispensable peu visible',
          evidenceStatus: 'Fait documenté',
          sourcesDocumentaires: src,
        },
        {
          id: 'vca-tf-sotugar',
          nomActeur: 'SOTUGAR / Fonds de Garantie des Industries Culturelles (FGIC)',
          categorie: 'Financeurs et investisseurs',
          fonctionDansChaine: 'Garantie bancaire dédiée aux projets ICC (en sommeil à réactiver)',
          etapePrincipale: 'Financement de la production et croissance',
          activites: ['Garantie de prêts bancaires pour entreprises ICC'],
          ressourcesMobilisees: ['Fonds FGIC'],
          competences: ['Ingénierie financière de garantie'],
          produitsOuServices: ['Couverture du risque bancaire'],
          clientsOuBeneficiaires: ['PME et porteurs de projets ICC'],
          partenaires: ['Banques commerciales', 'Ministère des Finances', 'MAC'],
          sourcesRevenusConnues: ['Dotations publiques / commissions'],
          dependances: ['Réactivation effective et appropriation par les banques commerciales'],
          contributionCreationValeur: 'Débloque le financement bancaire privé aujourd’hui bloqué par la perception du risque.',
          roleStructurel: 'Acteur indispensable peu visible',
          evidenceStatus: 'Fait documenté',
          sourcesDocumentaires: src,
        },
        {
          id: 'vca-tf-cdc-ticdce',
          nomActeur: 'CDC (Caisse des Dépôts et Consignations) & Fonds TIC (TICDCE)',
          categorie: 'Financeurs et investisseurs',
          fonctionDansChaine: 'Portage du futur Fonds d’investissement pour le développement des ICC',
          etapePrincipale: 'Production & Émergence numérique (Jeux vidéo, plateformes)',
          activites: ['Co-investissement dans les filières ICC modernes'],
          ressourcesMobilisees: ['Capitaux CDC + TICDCE'],
          competences: ['Investissement en capital et numérique'],
          produitsOuServices: ['Prises de participation et financement d’amorçage/développement'],
          clientsOuBeneficiaires: ['Studios jeux vidéo, start-ups médias/streaming, entreprises ICC'],
          partenaires: ['MAC', 'Ministère des Technologies de la Communication'],
          sourcesRevenusConnues: ['Rendements d’investissement'],
          dependances: ['Coordination interministérielle MAC – TICDCE – Finances'],
          contributionCreationValeur: 'Comble l’exclusion des filières modernes (jeux vidéo, design, plateformes) des aides classiques.',
          roleStructurel: 'Acteur émergent',
          evidenceStatus: 'Fait documenté',
          sourcesDocumentaires: src,
        },
        {
          id: 'vca-tf-ins-apii',
          nomActeur: 'INS & APII (avec RNE)',
          categorie: 'Institutions publiques',
          fonctionDansChaine: 'Production statistique et codification officielle (NAT 2009 / CTP)',
          etapePrincipale: 'Fonction transversale Data & Pilotage',
          activites: ['Tenue des nomenclatures NAT 2009 / CTP', 'Registre des entreprises'],
          ressourcesMobilisees: ['Bases statistiques nationales'],
          competences: ['Statistique économique'],
          produitsOuServices: ['Indicateurs sectoriels (actuellement divergents avec le MAC)'],
          clientsOuBeneficiaires: ['Décideurs publics', 'Observatoires'],
          partenaires: ['MAC', 'DGICC'],
          sourcesRevenusConnues: ['Budget de l’État'],
          dependances: ['Adoption officielle de la nomenclature 11 filières et clés de ventilation NAT 90 / 58.21'],
          contributionCreationValeur: 'Conditionne la mesurabilité GBO des 108 activités.',
          roleStructurel: 'Acteur indispensable peu visible',
          evidenceStatus: 'Fait documenté',
          sourcesDocumentaires: src,
        },
      ],
      synthesePositionnement: {
        acteursDominants: ['Ministère des Affaires Culturelles (MAC)', 'CNCI', 'Grands EPNA & Festivals (INP, AMVPPC, ENPFMCA)'],
        acteursIntermediaires: ['Associations culturelles locales', 'Maisons d’édition privées', 'Galeries et producteurs'],
        acteursEmergents: ['CDC & Fonds TIC (TICDCE)', 'Studios jeux vidéo et médias délinéarisés'],
        acteursIndispensablesPeuVisibles: ['OTDAV', 'SOTUGAR (FGIC)', 'INS / APII / RNE', 'Tourneurs & régisseurs techniques'],
        fonctionsInsuffisammentRepresentees: [
          'Capital-investissement privé et garanties bancaires actives',
          'Agents de diffusion / tourneurs et management entrepreneurial',
          'Collecte statistique ventilée par filière (NAT 90 / 58.21)',
        ],
      },
    },
    partie4: {
      analyseRelations: {
        value:
          'Relations fortement polarisées autour du financement public descendant (MAC -> filières), avec une fragilité critique des coordinations horizontales interministérielles et des partenariats public-privé (PPP encore bloqués dans le code du patrimoine).',
        status: 'Fait documenté',
        sources: src,
      },
      matriceInteractions: [
        {
          id: 'rel-tf-1',
          acteurEmetteur: 'Union Européenne (Tfanen)',
          acteurDestinataire: 'Ministère des Affaires Culturelles (MAC)',
          typeRelation: 'Partenariat',
          ressourceEchangee: 'Appui méthodologique (Matine Consulting) et élaboration feuille de route GAR',
          objectif: 'Doter la Tunisie d’un plan stratégique 2022–2030 aligné GBO',
          frequence: 'Programme structurant',
          evidenceStatus: 'Documentée',
          sources: src,
        },
        {
          id: 'rel-tf-2',
          acteurEmetteur: 'Ministère des Affaires Culturelles (MAC)',
          acteurDestinataire: 'Festivals, Patrimoine, Cinéma, Scène, Édition, Musique, Arts visuels',
          typeRelation: 'Financement',
          ressourceEchangee: '46,3 M TND de subventions directes analysées en 2019 (sur ~50 M TND/an)',
          objectif: 'Soutien à la création et fonctionnement institutionnel',
          frequence: 'Annuelle',
          evidenceStatus: 'Documentée',
          sources: src,
        },
        {
          id: 'rel-tf-3',
          acteurEmetteur: 'Ministère des Finances',
          acteurDestinataire: 'MAC & Opérateurs ICC',
          typeRelation: 'Institutionnelle',
          ressourceEchangee: 'Validation Creative Act, réactivation FGIC et copie privée en loi de finances',
          objectif: 'Déblocage des incitations fiscales et financements diversifiés',
          frequence: 'Conditionnelle (Lois de finances)',
          evidenceStatus: 'Documentée',
          sources: src,
        },
        {
          id: 'rel-tf-4',
          acteurEmetteur: 'CDC & Fonds TIC (TICDCE)',
          acteurDestinataire: 'Entreprises ICC (dont Jeux vidéo & Plateformes)',
          typeRelation: 'Financement',
          ressourceEchangee: 'Fonds d’investissement pour le développement des ICC (Produit 2.3)',
          objectif: 'Financement en capital des filières créatives et numériques',
          frequence: 'À déployer (2023–2025)',
          evidenceStatus: 'Documentée',
          sources: src,
        },
        {
          id: 'rel-tf-5',
          acteurEmetteur: 'MAC',
          acteurDestinataire: 'Associations et artistes locaux',
          typeRelation: 'Coopération territoriale',
          ressourceEchangee: 'Délégation de programmation dans les maisons de la culture (Produit 3.1)',
          objectif: 'Diversifier l’offre culturelle en région et attirer les jeunes',
          frequence: 'Contractuelle',
          evidenceStatus: 'Documentée',
          sources: src,
        },
        {
          id: 'rel-tf-6',
          acteurEmetteur: 'Institutions publiques d’édition',
          acteurDestinataire: 'Maisons d’édition privées',
          typeRelation: 'Production',
          ressourceEchangee: 'Coédition d’ouvrages (Produit 5.1)',
          objectif: 'Refonte de la politique nationale du livre',
          frequence: 'En projet',
          evidenceStatus: 'Documentée',
          sources: src,
        },
        {
          id: 'rel-tf-7',
          acteurEmetteur: 'OTDAV',
          acteurDestinataire: 'Intérieur, Justice, Commerce, Douanes',
          typeRelation: 'Institutionnelle',
          ressourceEchangee: 'Contrôle et application coercitive des droits de propriété littéraire et artistique',
          objectif: 'Lutte contre le piratage et recouvrement des droits',
          frequence: 'Continue (à renforcer)',
          evidenceStatus: 'Documentée',
          sources: src,
        },
      ],
      analyseDependances: {
        acteursClesFiliere: {
          value: [
            'Ministère des Affaires Culturelles (financeur quasi exclusif actuel)',
            'Ministère des Finances (arbitre fiscal et financier indispensable)',
            'CNCI, OTDAV, SOTUGAR, CDC/TICDCE',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        relationsSansAlternative: {
          value: [
            'Adoption du Creative Act et taxe copie privée -> dépendance exclusive au Ministère des Finances',
            'Application anti-piratage -> dépendance aux ministères régaliens (Intérieur, Justice, Commerce, Douanes)',
            'Homologation des Masters et cursus -> dépendance exclusive au MESRS et à la Formation Professionnelle',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        dependancesEconomiquesTech: {
          value: [
            'Forte dépendance aux subventions publiques (25 % concentrés sur les festivals)',
            'Absence de billetterie électronique centralisée privant la filière cinéma de données fiables',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        situationsConcentration: {
          value: [
            '59 % des subventions MAC 2019 (27,1 M TND sur 46,3 M) concentrées sur 3 filières : Festivals (25 %), Patrimoine (18 %), Cinéma (16 %).',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        relationsFragilisantes: {
          value: [
            '72 % des acteurs jugent les commissions d’attribution des subventions dysfonctionnelles (manque de transparence et d’évaluation d’impact).',
            'Invitations gratuites excessives réduisant l’autofinancement des salles et festivals.',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        possibilitesCooperation: {
          value: [
            'Co-gestion CDC + TICDCE pour le fonds d’investissement ICC',
            'Coédition public-privé (Produit 5.1) et délégation Maisons de la Culture aux associations (Produit 3.1)',
            'Partenariat MAC – Ministère Éducation (clubs scolaires et Chèque Culture)',
          ],
          status: 'Fait documenté',
          sources: src,
        },
      },
    },
    partie5: {
      typologieFlux: {
        fluxFinancement: {
          value: [
            'Enveloppe budgétaire annuelle globale de l’État en subventions et acquisitions : ~50 M TND/an (ordre de grandeur global)',
            'Subventions publiques décaissées MAC 2019 analysées : 46,3 M TND ventilés sur 7 filières',
            'Fonds de garantie FGIC (SOTUGAR — en sommeil, à réactiver) et futur Fonds d’investissement ICC (CDC + TICDCE)',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        fluxRevenus: {
          value: [
            'Billetterie festivals et cinémas (sous-optimisée par invitations gratuites et absence de billetterie connectée)',
            'Droits d’auteur et redevance pour copie privée (OTDAV, assiette à élargir aux supports numériques)',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        fluxRessources: {
          value: [
            'Maisons de la culture régionales, salles de cinéma de proximité, ateliers et résidences',
            'Archives audiovisuelles, cinématographiques et scéniques à numériser',
          ],
          status: 'Fait documenté',
          sources: src,
        },
        fluxValeurImmaterielle: {
          value: [
            'Propriété intellectuelle (droits d’auteur, licences, accords de réciprocité OTDAV)',
            'Données statistiques fiabilisées (future nomenclature officielle + Open Data MAC)',
          ],
          status: 'Fait documenté',
          sources: src,
        },
      },
      matriceFluxFinanciers: [
        {
          id: 'flow-tf-2019-festivals',
          financeurOuPayeur: 'Ministère des Affaires Culturelles (MAC)',
          beneficiaire: 'Festivals et événements culturels',
          categorieFlux: 'financement',
          natureFlux: 'Subventions publiques décaissées (25 % de l’enveloppe analysée 2019)',
          montant: 11400000,
          uniteMonetaire: 'TND',
          periode: '2019',
          statut: 'décaissé',
          isObservedVsEstimate: 'donnee_observee',
          evidenceStatus: 'Fait documenté',
          source: TFANEN_SOURCE_CITATION,
        },
        {
          id: 'flow-tf-2019-patrimoine',
          financeurOuPayeur: 'Ministère des Affaires Culturelles (MAC)',
          beneficiaire: 'Patrimoine',
          categorieFlux: 'financement',
          natureFlux: 'Subventions publiques décaissées (18 % de l’enveloppe analysée 2019)',
          montant: 8500000,
          uniteMonetaire: 'TND',
          periode: '2019',
          statut: 'décaissé',
          isObservedVsEstimate: 'donnee_observee',
          evidenceStatus: 'Fait documenté',
          source: TFANEN_SOURCE_CITATION,
        },
        {
          id: 'flow-tf-2019-cinema',
          financeurOuPayeur: 'Ministère des Affaires Culturelles (MAC)',
          beneficiaire: 'Cinéma et vidéo',
          categorieFlux: 'financement',
          natureFlux: 'Subventions publiques décaissées (16 % de l’enveloppe analysée 2019)',
          montant: 7200000,
          uniteMonetaire: 'TND',
          periode: '2019',
          statut: 'décaissé',
          isObservedVsEstimate: 'donnee_observee',
          evidenceStatus: 'Fait documenté',
          source: TFANEN_SOURCE_CITATION,
        },
        {
          id: 'flow-tf-2019-scene',
          financeurOuPayeur: 'Ministère des Affaires Culturelles (MAC)',
          beneficiaire: 'Arts de la scène',
          categorieFlux: 'financement',
          natureFlux: 'Subventions publiques décaissées (13 % de l’enveloppe analysée 2019)',
          montant: 6200000,
          uniteMonetaire: 'TND',
          periode: '2019',
          statut: 'décaissé',
          isObservedVsEstimate: 'donnee_observee',
          evidenceStatus: 'Fait documenté',
          source: TFANEN_SOURCE_CITATION,
        },
        {
          id: 'flow-tf-2019-edition',
          financeurOuPayeur: 'Ministère des Affaires Culturelles (MAC)',
          beneficiaire: 'Édition',
          categorieFlux: 'financement',
          natureFlux: 'Subventions publiques décaissées (12 % de l’enveloppe analysée 2019)',
          montant: 5500000,
          uniteMonetaire: 'TND',
          periode: '2019',
          statut: 'décaissé',
          isObservedVsEstimate: 'donnee_observee',
          evidenceStatus: 'Fait documenté',
          source: TFANEN_SOURCE_CITATION,
        },
        {
          id: 'flow-tf-2019-musique',
          financeurOuPayeur: 'Ministère des Affaires Culturelles (MAC)',
          beneficiaire: 'Musique',
          categorieFlux: 'financement',
          natureFlux: 'Subventions publiques décaissées (12 % de l’enveloppe analysée 2019)',
          montant: 5500000,
          uniteMonetaire: 'TND',
          periode: '2019',
          statut: 'décaissé',
          isObservedVsEstimate: 'donnee_observee',
          evidenceStatus: 'Fait documenté',
          source: TFANEN_SOURCE_CITATION,
        },
        {
          id: 'flow-tf-2019-arts-visuels',
          financeurOuPayeur: 'Ministère des Affaires Culturelles (MAC)',
          beneficiaire: 'Arts visuels',
          categorieFlux: 'financement',
          natureFlux: 'Subventions publiques décaissées (4 % de l’enveloppe analysée 2019)',
          montant: 2000000,
          uniteMonetaire: 'TND',
          periode: '2019',
          statut: 'décaissé',
          isObservedVsEstimate: 'donnee_observee',
          evidenceStatus: 'Fait documenté',
          source: TFANEN_SOURCE_CITATION,
        },
        {
          id: 'flow-tf-2019-jeux-design',
          financeurOuPayeur: 'Ministère des Affaires Culturelles (MAC)',
          beneficiaire: 'Jeux vidéo et interactivité / Design et services créatifs',
          categorieFlux: 'financement',
          natureFlux: 'Exclusion des dispositifs directs MAC 2019',
          montant: 0,
          uniteMonetaire: 'TND',
          periode: '2019',
          statut: 'observé',
          isObservedVsEstimate: 'donnee_observee',
          evidenceStatus: 'Fait documenté',
          source: TFANEN_SOURCE_CITATION,
        },
        {
          id: 'flow-tf-budget-global',
          financeurOuPayeur: 'État tunisien (MAC)',
          beneficiaire: 'Secteur culturel (subventions directes & acquisitions)',
          categorieFlux: 'budget_previsionnel',
          natureFlux: 'Enveloppe budgétaire annuelle globale (ordre de grandeur annuel)',
          montant: 50000000,
          uniteMonetaire: 'TND',
          periode: 'Annuel (référence 2019–2021)',
          statut: 'estimé',
          isObservedVsEstimate: 'estimation',
          evidenceStatus: 'Fait documenté',
          source: TFANEN_SOURCE_CITATION,
          note: 'Ne pas additionner avec les 46,3 M TND de 2019 qui en constituent le sous-ensemble décaissé analysé.',
        },
      ],
      circulationValeur: {
        ouValeurEstCreee: {
          value: 'Dans la créativité individuelle, l’habileté et le talent produisant de la propriété intellectuelle sur les 11 filières.',
          status: 'Fait documenté',
          sources: src,
        },
        ouValeurEstTransformee: {
          value: 'Dans les structures de production (studios, maisons d’édition, producteurs, EPNA) et l’exploitation en salles/festivals/plateformes.',
          status: 'Fait documenté',
          sources: src,
        },
        quiCapteValeur: {
          value:
            'Les subventions publiques sont captées à 25 % par les festivals (activités éphémères) et à 18 % par les institutions patrimoniales ; côté marché, la non-application des droits d’auteur et le piratage réduisent la captation par les créateurs.',
          status: 'Fait documenté',
          sources: src,
        },
        quiSupporteCoutsEtRisques: {
          value:
            'Les créateurs (sans statut social protecteur) et les entreprises modernes exclues des subventions (jeux vidéo, design) face au refus de financement du secteur bancaire commercial.',
          status: 'Fait documenté',
          sources: src,
        },
        pouvoirNegociation: {
          value:
            'Concentré au niveau de l’administration publique (MAC, commissions de subventions) et des ministères régaliens/Finances ; faible pouvoir des créateurs individuels sans statut légal ni données de marché.',
          status: 'Fait documenté',
          sources: src,
        },
        retentionFiliereVsFuite: {
          value:
            'Forte fuite de recettes potentielles due au piratage, à la non-perception de la copie privée numérique et aux billets gratuits (>10 %) dans les festivals.',
          status: 'Fait documenté',
          sources: src,
        },
        desequilibresContributionRemuneration: {
          value:
            'Déséquilibre majeur entre les filières événementielles/institutionnelles fortement subventionnées et les filières créatives industrielles (jeux vidéo, design) ou arts visuels (4 %) peu soutenues.',
          status: 'Fait documenté',
          sources: src,
        },
        analyseQuantitativeNote:
          'Sous-ensemble décaissé MAC 2019 observé : 46,3 M TND répartis sur 7 filières (0 % jeux vidéo & design). Enveloppe globale estimée ~50 M TND/an (distincte, non additionnée). Chiffres d’affaires privés globaux non consolidés par l’INS.',
        analyseQualitativeNote:
          'Transition nécessaire d’une logique d’assistance étatique conjoncturelle vers un modèle d’investissement productif (Creative Act, FGIC, CDC/TICDCE, copie privée, Chèque Culture).',
      },
    },
    partie6: {
      fichesSynergies: [
        {
          id: 'syn-tf-1',
          categorie: 'Synergies de financement',
          synergieIdentifiee: 'Co-portage du Fonds d’investissement ICC (CDC + Fonds TIC TICDCE)',
          estExistante: false,
          acteursImpliques: ['CDC', 'TICDCE', 'MAC', 'Entreprises ICC / Jeux vidéo'],
          besoinInitial: 'Réticence des banques commerciales et exclusion des filières numériques des subventions MAC',
          ressourcesComplementaires: ['Capacité d’investissement institutionnel CDC', 'Fonds sectoriel numérique TICDCE'],
          formeCooperation: 'Fonds d’investissement conjoint (Produit 2.3)',
          mecanismeCreationValeur: 'Apport en fonds propres/amorçage permettant aux filières modernes de passer à l’échelle et d’exporter.',
          beneficesParActeur: ['CDC/TICDCE : diversification vers l’économie créative', 'Entreprises ICC : accès au capital'],
          beneficesCollectifs: 'Rééquilibrage des financements au profit des filières industrielles créatives.',
          conditionsFonctionnement: ['Accord interministériel MAC – TICDCE – Finances'],
          risques: ['Retard d’arbitrage budgétaire'],
          resultatsDocumentes: 'Prévu au chronogramme GAR (Effet 2, Produit 2.3).',
          potentielReproduction: 'Transposable à d’autres fonds régionaux.',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'syn-tf-2',
          categorie: 'Synergies territoriales',
          synergieIdentifiee: 'Délégation de programmation des Maisons de la Culture aux artistes et associations locales',
          estExistante: false,
          acteursImpliques: ['MAC', 'Maisons de la culture régionales', 'Artistes et associations locales'],
          besoinInitial: 'Sous-exploitation des maisons de la culture en région et faible attrait auprès des jeunes',
          ressourcesComplementaires: ['Infrastructures immobilières publiques', 'Agilité et ancrage communautaire associatif'],
          formeCooperation: 'Contractualisation territoriale (Produit 3.1)',
          mecanismeCreationValeur: 'Activation des équipements existants par des programmations régulières et diversifiées.',
          beneficesParActeur: ['MAC : efficience des équipements', 'Associations/artistes : lieux d’exercice et de diffusion'],
          beneficesCollectifs: 'Décentralisation culturelle effective sur le territoire.',
          conditionsFonctionnement: ['Assouplissement des cadres contractuels et budgétaires locaux'],
          risques: ['Résistances administratives locales'],
          resultatsDocumentes: 'Inscrit dans l’Effet 3 (Produit 3.1).',
          potentielReproduction: 'Généralisable à l’ensemble des gouvernorats.',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'syn-tf-3',
          categorie: 'Synergies commerciales',
          synergieIdentifiee: 'Coédition entre institutions publiques et maisons d’édition privées + Chèque Culture',
          estExistante: false,
          acteursImpliques: ['Institutions publiques d’édition', 'Maisons d’édition privées', 'Ministère Éducation', 'Librairies'],
          besoinInitial: 'Étroitesse du marché du livre et faible exposition des jeunes aux produits culturels',
          ressourcesComplementaires: ['Fonds documentaires/publics + agilité commerciale privée + solvabilisation jeune'],
          formeCooperation: 'Coédition public-privé (Produit 5.1) + Chèque Culture (Produit 5.2)',
          mecanismeCreationValeur: 'Stimule simultanément l’offre éditoriale conjointe et la demande solvable des jeunes.',
          beneficesParActeur: ['Éditeurs privés : baisse du risque', 'Jeunes : pouvoir d’achat culturel'],
          beneficesCollectifs: 'Consolidation économique de la filière livre et des salles.',
          conditionsFonctionnement: ['Convention MAC – Ministère de l’Éducation et financement dédié'],
          risques: ['Lourdeur de mise en œuvre scolaire'],
          resultatsDocumentes: 'Mesures phares Effet 5 (Produits 5.1 & 5.2).',
          potentielReproduction: 'Modèle inspiré des benchmarks internationaux.',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
      ],
      modelesReussite: [
        {
          id: 'cas-tf-gar',
          titreCas: 'Dispositif méthodologique Tfanen (UE / MAC / Matine Consulting) aligné GAR / GBO',
          besoinInitial: 'Absence d’outil de planification cohérent et gestion conjoncturelle des filières culturelles',
          acteursAssocies: ['Union Européenne (Tfanen)', 'MAC', 'Matine Consulting', '8 experts sectoriels', '722 répondants'],
          complementariteRessources: 'Financement/expertise internationale + ancrage institutionnel MAC + enquête terrain 722 pros',
          mecanismeCooperation: 'Protocole en 3 phases : recensement 5 sources -> arborescence GAR (5 Effets/18 Produits/108 Activités) -> notation Impact/Faisabilité en 3 cercles concentriques.',
          modeleEconomique: 'Alignement direct avec la réforme nationale GBO liant chaque ressource publique à un résultat mesurable.',
          repartitionCoutsRevenusRisques: 'Appui UE en phase de conception ; portage budgétaire national en phase d’exécution 2022–2030.',
          resultatsObserves: 'Production de la 1re feuille de route nationale structurée (22 P1, 73 P2, 13 P3) et nomenclature 11 filières.',
          facteursReussiteDocumentes: [
            'Croisement de 6 modèles internationaux (DCMS, Throsby, OMPI, UNESCO...) et 12 pays',
            'Enquête empirique auprès de 722 acteurs + 70 entretiens + 43 rapports',
            'Barème transparent Impact (3-15) + Faisabilité (3-15)',
          ],
          hypothesesExplicatives: ['L’alignement GBO devrait faciliter l’arbitrage auprès du Ministère des Finances'],
          conditionsReproduction: [
            'Élargir le 3e cercle de validation aux régions et syndicats',
            'Créer la DGICC et un comité interministériel auprès du Chef du Gouvernement',
          ],
          sources: src,
        },
      ],
    },
    partie7: {
      forces: {
        value: [
          'Existence d’une nomenclature officielle structurée en 11 filières issue d’un benchmark de 12 pays et 6 modèles',
          'Base empirique solide (722 répondants en 2021, 70 entretiens, 43 rapports)',
          'Architecture opérationnelle hiérarchisée GAR / GBO (5 Effets, 18 Produits, 108 Activités) avec 22 priorités P1',
          'Maillage territorial existant de maisons de la culture et d’EPNA mobilisables en délégation',
        ],
        status: 'Fait documenté',
        sources: src,
      },
      faiblessesRuptures: {
        maillonsSousDeveloppes: [
          'Métiers techniques en pénurie (conservateurs, restaurateurs, régisseurs, VFX, tourneurs/agents)',
          'Plateformes numériques tunisiennes et numérisation des archives',
        ],
        problemesCoordination: [
          'Absence d’instance de coordination interministérielle de haut niveau alors que >50 % des activités dépendent d’autres ministères',
          'Divergences de données entre INS, RNE et MAC',
        ],
        difficultesFinancement: [
          '72 % des acteurs jugent les subventions actuelles dysfonctionnelles',
          'FGIC en sommeil et banques commerciales réticentes',
          '0 % des aides MAC 2019 attribuées aux Jeux vidéo et au Design',
        ],
        coutsExcessifs: ['Coûts administratifs et délais liés aux autorisations préalables et marchés publics rigides'],
        deficitsCompetences: ['Déficits en management culturel, montage de business plans, levée de fonds et négociation bancaire'],
        problemesAccesMarches: ['Invitations gratuites excessives (>10 % jauge)', 'Absence de billetterie connectée', 'Piratage impuni'],
        dependancesCritiques: ['Dépendance quasi exclusive au budget de l’État (~50 M TND/an) et concentration à 25 % sur les festivals'],
        evidenceStatus: 'Fait documenté',
        sources: src,
      },
      opportunitesSynergies: {
        value: [
          'Adoption du Creative Act et réactivation du FGIC (SOTUGAR)',
          'Lancement du Fonds d’investissement ICC (CDC + TICDCE)',
          'Élargissement de la copie privée aux supports numériques (USB, mémoires, smartphones)',
          'Contractualisation des maisons de la culture avec les associations et déploiement du Chèque Culture',
        ],
        status: 'Fait documenté',
        sources: src,
      },
      risquesVulnerabilites: {
        economiques: ['Maintien de la précarité des créateurs sans statut social', 'Éviction budgétaire face aux priorités concurrentes'],
        organisationnels: ['Blocage des 108 activités faute de coordination interministérielle (Chef du Gouvernement)'],
        technologiques: ['Retard réglementaire face au streaming, VOD et piratage numérique', 'Opacité persistante des codes NAT 90 / 58.21'],
        institutionnels: ['Inachèvement de la consultation élargie (3e cercle régional et syndical)', 'Exclusion de l’Artisanat et couverture réduite Design/Architecture'],
        evidenceStatus: 'Fait documenté',
        sources: src,
      },
      enjeuxPrioritaires: [
        {
          id: 'enj-tf-1',
          enjeu: 'Modernisation juridique et création de la gouvernance DGICC + nomenclature officielle',
          causeIdentifiee: '64 % jugent le cadre inadapté et l’appareil statistique INS/RNE/MAC est opaque (NAT 90, 58.21)',
          acteursConcernes: ['MAC', 'DGICC', 'INS', 'APII', 'CNCI', 'Présidence du Gouvernement'],
          consequence: 'Impossibilité de piloter les politiques ICC par la performance GBO',
          priorite: 'Critique',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'enj-tf-2',
          enjeu: 'Réforme des subventions publiques (50 M TND/an) et activation des leviers privés (Creative Act, FGIC, CDC/TICDCE)',
          causeIdentifiee: '72 % de contestation des subventions, concentration à 25 % sur festivals, 0 % sur jeux vidéo/design',
          acteursConcernes: ['MAC', 'Ministère Finances', 'SOTUGAR', 'CDC', 'TICDCE'],
          consequence: 'Asphyxie des filières modernes et dépendance chronique à l’assistanat public',
          priorite: 'Critique',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'enj-tf-3',
          enjeu: 'Protection des droits d’auteur et transparence des recettes (OTDAV, copie privée, billetterie CNCI)',
          causeIdentifiee: 'Piratage non réprimé, assiette copie privée obsolète et invitations gratuites excessives',
          acteursConcernes: ['OTDAV', 'CNCI', 'ENPFMCA', 'Intérieur', 'Justice', 'Commerce', 'Douanes'],
          consequence: 'Fuite de valeur hors de la filière et perte d’autofinancement',
          priorite: 'Haute',
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
      ],
    },
    partie8: {
      modelesCooperationPertinents: [
        'Modèle de coopération interinstitutionnelle GAR / GBO',
        'Modèle de co-investissement public-numérique (CDC + TICDCE)',
        'Modèle de coopération territoriale (Délégation Maisons de la Culture)',
        'Modèle de coédition public-privé & PPP patrimonial',
      ],
      fichesModelesSucces: [
        {
          id: 'mod-tf-gar',
          nomModele: 'Pilotage stratégique GAR / GBO & Matrice Impact-Faisabilité (Tfanen)',
          typeCooperation: 'Modèle de coopération territoriale',
          filiere: 'Transversal — 11 filières ICC Tunisie',
          acteurs: ['MAC (DGICC)', 'Union Européenne', 'Matine Consulting', 'Experts & Professionnels'],
          besoinAuquelIlRepond: 'Sortir de la gestion conjoncturelle et arbitrer 108 réformes sans arbitraire',
          organisation: '5 Effets -> 18 Produits -> 108 Activités (14 en 2022, 47 en 2023, 36 en 2025, 11 en 2030)',
          mecanismeCooperation: 'Double notation Impact (3–15) + Faisabilité (3–15) classant en P1 (22), P2 (73), P3 (13)',
          modeleEconomique: 'Budgétisation GBO liant chaque crédit public à un résultat imputable',
          sourcesRevenus: ['Budget État réalloué', 'Appui coopération internationale'],
          repartitionValeur: '19 des 22 activités P1 ciblent les verrous juridiques (Effet 1) et financiers (Effet 2)',
          resultatsDocumentes: 'Feuille de route validée sur cercles 1 & 2',
          facteursClesSucces: ['Transparence du barème', 'Priorisation immédiate des quick wins 2022'],
          limites: ['Dépendance >50 % aux ministères externes', '3e cercle élargi encore à finaliser'],
          conditionsTransferabilite: ['Comité interministériel auprès du Chef du Gouvernement', 'Adoption officielle de la nomenclature par INS/APII/MAC'],
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
        {
          id: 'mod-tf-cdc',
          nomModele: 'Co-financement productif CDC + TICDCE & Garantie FGIC (SOTUGAR)',
          typeCooperation: 'Modèle de financement collectif',
          filiere: 'Jeux vidéo, Médias numériques, Design, Cinéma, Édition',
          acteurs: ['CDC', 'TICDCE', 'SOTUGAR', 'Banques commerciales', 'Entreprises ICC'],
          besoinAuquelIlRepond: 'Débloquer l’investissement privé et corriger l’exclusion des filières numériques des aides MAC',
          organisation: 'Fonds d’investissement ICC couplé à un mécanisme de garantie de crédit bancaire',
          mecanismeCooperation: 'Mutualisation du risque financier entre acteur public financier, fonds TIC et banques',
          modeleEconomique: 'Prises de participation et crédits garantis complétés par les incitations du Creative Act',
          sourcesRevenus: ['Retours sur investissement et croissance fiscale des entreprises créatives'],
          repartitionValeur: 'Réduction du risque bancaire et accès au fonds de roulement pour les PME créatives',
          resultatsDocumentes: 'Mécanisme défini dans les Produits 2.1 et 2.3 (prioritaire dès 2022–2023)',
          facteursClesSucces: ['Engagement du Ministère des Finances', 'Sensibilisation des banques aux modèles ICC'],
          limites: ['Mise en sommeil historique du FGIC'],
          conditionsTransferabilite: ['Adoption des dispositions fiscales en loi de finances'],
          evidenceStatus: 'Fait documenté',
          sources: src,
        },
      ],
      recommandations: [
        {
          id: 'rec-tf-act',
          niveau: 'acteur',
          problemeCible: 'Déficit entrepreneurial et faible bancabilité des projets créatifs',
          actionProposee: 'Suivre les modules de business plan, levée de fonds et négociation bancaire et solliciter le FGIC / mécénat',
          acteursConcernes: ['Créateurs', 'Entreprises créatives', 'Associations locales'],
          synergieRecherchee: 'Préparation conjointe aux financements garantis et délégations de maisons de la culture',
          resultatAttendu: 'Professionnalisation et passage du modèle subventionné au modèle entrepreneurial',
          indicateurSuivi: 'Nombre de dossiers bancables et contrats de programmation signés',
          priorite: 'Haute',
          evidenceStatus: 'Fait documenté',
        },
        {
          id: 'rec-tf-fil',
          niveau: 'filiere',
          problemeCible: 'Fuite des recettes (billetterie opaque, invitations >10 %, marché du livre fragmenté)',
          actionProposee: 'Déployer la billetterie électronique centralisée CNCI, plafonner les invitations à 10 % (ENPFMCA) et développer la coédition public-privé',
          acteursConcernes: ['CNCI', 'ENPFMCA', 'Exploitants cinémas', 'Éditeurs publics et privés'],
          synergieRecherchee: 'Transparence des données de fréquentation et partage du risque éditorial',
          resultatAttendu: 'Hausse de l’autofinancement et traçabilité fiable des recettes de diffusion',
          indicateurSuivi: 'Part des salles connectées au CNCI et taux d’autofinancement des festivals',
          priorite: 'Haute',
          evidenceStatus: 'Fait documenté',
        },
        {
          id: 'rec-tf-eco',
          niveau: 'ecosysteme',
          problemeCible: 'Blocages interministériels, cadre juridique obsolète (64 %) et opacité statistique (NAT 90 / 58.21)',
          actionProposee: 'Instaurer une coordination interministérielle auprès du Chef du Gouvernement, créer la DGICC, adopter la nomenclature des 11 filières, promulguer le Creative Act, le statut du créateur et la copie privée numérique',
          acteursConcernes: ['Présidence du Gouvernement', 'MAC', 'Finances', 'TICDCE', 'INS', 'APII', 'MESRS', 'OTDAV'],
          synergieRecherchee: 'Alignement interministériel GAR / GBO sur les 22 chantiers P1',
          resultatAttendu: 'Pilotage par la donnée fiable et déblocage simultané des 5 Effets 2022–2030',
          indicateurSuivi: 'Avancement des 22 activités P1 et révision des codes NAT/CTP à l’INS',
          priorite: 'Haute',
          evidenceStatus: 'Fait documenté',
        },
      ],
    },
    partie9: {
      q1FonctionnementReel:
        'L’écosystème ICC tunisien s’articule autour de 11 filières officielles mais fonctionne aujourd’hui de manière centralisée et assistée : l’État (MAC) finance environ 50 M TND/an (46,3 M TND analysés en 2019), tandis que l’investissement privé, la billetterie connectée et la protection sociale des créateurs demeurent embryonnaires.',
      q2ActeursStructurants:
        'Le MAC (et la future DGICC), le CNCI, l’INP/AMVPPC, l’ENPFMCA, l’OTDAV, la SOTUGAR (FGIC), la CDC & TICDCE, l’INS/APII/RNE, ainsi que les ministères externes clés (Finances, Présidence du Gouvernement, Intérieur/Justice/Commerce/Douanes, MESRS).',
      q3PrincipalesInteractions:
        'Flux budgétaires annuels descendants du MAC vers 7 filières traditionnelles, coopération UE/Tfanen–MAC–Matine Consulting, futures co-gestions CDC+TICDCE et délégations de maisons de la culture aux associations locales.',
      q4CirculationFinancementsRevenus:
        'En 2019, 46,3 M TND d’aides publiques décaissées analysées se sont concentrées sur Festivals (11,4 M / 25 %), Patrimoine (8,5 M / 18 %), Cinéma (7,2 M / 16 %), Arts de la scène (6,2 M / 13 %), Édition (5,5 M / 12 %), Musique (5,5 M / 12 %) et Arts visuels (2,0 M / 4 %), laissant Jeux vidéo et Design à 0 %.',
      q5CreationEtCaptationValeur:
        'La valeur naît de la propriété intellectuelle créative mais subit d’importantes fuites par le piratage, les billets gratuits (>10 %), l’absence de copie privée numérique et l’opacité des commissions (72 % d’insatisfaction).',
      q6SynergiesPerformance:
        'Fonds conjoint CDC + TICDCE, réactivation FGIC (SOTUGAR), billetterie interconnectée CNCI, coédition public-privé, délégation territoriale des maisons de la culture et Chèque Culture.',
      q7ModelesReussite:
        'La méthode Tfanen (GAR/GBO : 5 Effets, 18 Produits, 108 Activités notées Impact + Faisabilité sur 3 cercles concentriques) fournit la première architecture opérationnelle priorisée (22 P1, 73 P2, 13 P3).',
      q8PrincipauxBlocages:
        'Cadre juridique jugé inadapté par 64 % des 722 répondants, subventions jugées dysfonctionnelles par 72 %, dépendance de >50 % des activités à d’autres ministères sans instance interministérielle, et divergences statistiques INS/RNE/MAC (NAT 90 / 58.21).',
      q9OpportunitesCooperation:
        'Creative Act, élargissement copie privée aux supports numériques, Master management culturel (MAC–MESRS), clubs scolaires (MAC–Éducation) et élargissement du 3e cercle aux régions et syndicats.',
      q10ActionsRenforcementDurable:
        'Exécuter en priorité les 22 actions P1 (19 dans les Effets 1 et 2) : créer la DGICC, officialiser la nomenclature des 11 filières, activer le statut de l’artiste, réformer les subventions et instaurer un pilotage interministériel auprès du Chef du Gouvernement.',
      representationSynthetique:
        'VISION : ICC vecteur de développement économique (11 filières, hors Artisanat)\n' +
        '├── EFFET 1 : Cadre institutionnel & gouvernance [41 act. | 11 P1] (DGICC, Nomenclature, Statut artiste, EPNA, CNCI)\n' +
        '├── EFFET 2 : Financement & droits d’auteur [29 act. | 8 P1] (Creative Act, FGIC/SOTUGAR, CDC+TICDCE, Copie privée, OTDAV)\n' +
        '├── EFFET 3 : Infrastructures physiques & digitales [14 act. | 2 P1] (Maisons culture déléguées, Salles/Ateliers, Numérisation, Open Data)\n' +
        '├── EFFET 4 : Métiers & compétences [13 act. | 0 P1] (Master Management Culturel, Entrepreneuriat, Jeux vidéo 3D)\n' +
        '└── EFFET 5 : Scène culturelle & demande [11 act. | 1 P1] (Coédition, Clubs scolaires, Chèque Culture)',
      evidenceStatus: 'Fait documenté',
    },
    sourcesDocumentaires: [
      {
        id: 'doc-tfanen-ref-1',
        title: TFANEN_REFERENCE_STUDY.title,
        sourceType: 'uploaded_document',
        retrievedAt: new Date().toISOString(),
        excerpt:
          'Synthèse stratégique complète du projet Tfanen – Tunisie Créative (UE / MAC / Matine Consulting) : 11 filières officielles, enquête 2021 (722 pros), ventilation aides MAC 2019 (46,3 M TND), matrice GAR 5 Effets / 18 Produits / 108 Activités (2022–2030) et réserves méthodologiques.',
        reliability: 'haute',
        citationsCount: 1,
        tags: ['Tunisie', 'Tfanen', 'MAC', 'GAR', 'Nomenclature 11 filières'],
      },
    ],
    contradictions: [
      {
        id: 'ctr-tf-stats',
        section: 'Appareil statistique (INS / RNE / MAC)',
        description:
          "Divergences substantielles entre les bases de l'INS, du RNE et du MAC sur le nombre d'entreprises réellement actives, les déclarations fiscales et l'emploi artistique formel.",
        claimA: 'Regroupements NAT 2009 / CTP (ex: NAT 90 et 58.21) masquant les sous-secteurs',
        sourceA: 'INS (NAT 2009 / CTP)',
        claimB: 'Périmètres opérationnels et bénéficiaires réels des 11 filières',
        sourceB: 'Bases MAC & Enquête Tfanen 2021 (722 pros)',
        detectedAt: new Date().toISOString(),
        resolved: false,
        resolutionNote: 'Nécessite l’adoption officielle de la nomenclature et la création de la DGICC (Produit 1.3).',
      },
    ],
    donneesManquantes: [
      'Chiffres d’affaires privés consolidés et emploi formel ventilé par filière (en attente de révision NAT 90 / 58.21)',
      'Validation élargie du 3e cercle auprès des acteurs régionaux décentralisés et organisations syndicales',
    ],
  };

  return refreshDossierMetrics(dossier);
}

/**
 * Génère un patch ciblé (Fait documenté) pour enrichir un dossier de filière spécifique
 * à partir des données de l'étude Tfanen / MAC qui la concernent directement.
 */
export function buildSectorEnrichmentPatchFromStudy(filiere: string): {
  patch: AgentPatchPayload;
  matchedOfficialSectors: string[];
} {
  const lower = filiere.toLowerCase();
  const matched = TFANEN_REFERENCE_STUDY.officialSectors.filter(
    (s) =>
      s.mappedObservatorySectors.some((m) => m.toLowerCase() === lower || lower.includes(m.toLowerCase().split(',')[0])) ||
      lower.includes(s.officialName.toLowerCase())
  );

  const src = [TFANEN_SOURCE_CITATION];
  if (matched.length === 0) {
    return {
      matchedOfficialSectors: [],
      patch: {
        partie1: {
          identification: {
            documentsAnalyses: [TFANEN_SOURCE_CITATION],
          } as any,
        },
        donneesManquantes: [
          `Aucune ventilation spécifique pour « ${filiere} » dans les subventions MAC 2019 analysées (vérifier rattachement aux 11 filières officielles).`,
        ],
      },
    };
  }

  const primary = matched[0];
  const flows = matched
    .filter((m) => m.publicFunding2019MillionTnd !== null)
    .map((m) => ({
      id: `flow-tf-${m.id}`,
      financeurOuPayeur: 'Ministère des Affaires Culturelles (MAC)',
      beneficiaire: m.officialName,
      categorieFlux: 'financement' as const,
      natureFlux:
        m.publicFunding2019MillionTnd === 0
          ? `Exclusion des subventions publiques directes MAC 2019 (0 %)`
          : `Subventions publiques décaissées MAC 2019 (${m.publicFunding2019SharePct} % des 46,3 M TND analysés)`,
      montant: Math.round((m.publicFunding2019MillionTnd || 0) * 1_000_000),
      uniteMonetaire: 'TND',
      periode: '2019',
      statut: m.publicFunding2019MillionTnd === 0 ? 'observé' : 'décaissé',
      isObservedVsEstimate: 'donnee_observee' as const,
      evidenceStatus: 'Fait documenté' as const,
      source: TFANEN_SOURCE_CITATION,
    }));

  const patch: AgentPatchPayload = {
    partie1: {
      identification: {
        documentsAnalyses: [TFANEN_SOURCE_CITATION],
      } as any,
      definition: {
        definitionFiliere: {
          value: `Périmètre officiel national (${primary.officialName}) : ${primary.perimeterDescription}`,
          status: 'Fait documenté',
          sources: src,
        },
        principalesActivites: {
          value: primary.keyRoadmapMeasures,
          status: 'Fait documenté',
          sources: src,
        },
      } as any,
      caracteristiques: {
        niveauStructuration: {
          value: `Intensité dans la Feuille de Route GAR : ${primary.roadmapIntensity}. Codes statistiques associés : ${primary.nat2009Codes.join(', ')}. Limite statistique : ${primary.statisticalBlindSpots}`,
          status: 'Fait documenté',
          sources: src,
        },
        contraintesReglementaires: {
          value:
            'Cadre général ICC (Enquête 2021 sur 722 pros) : 64 % jugent le cadre juridique inadapté et 72 % contestent les mécanismes actuels de subventions. Absence de statut juridique du créateur (Produit 1.4).',
          status: 'Fait documenté',
          sources: src,
        },
      } as any,
    },
    matriceFluxFinanciers: flows,
    opportunitesSynergies: {
      value: primary.keyRoadmapMeasures,
      status: 'Fait documenté',
      sources: src,
    },
  };

  return {
    patch,
    matchedOfficialSectors: matched.map((m) => m.officialName),
  };
}

/**
 * Retourne les entités structurantes (acteurs, dispositifs, relations) issues de l'étude
 * pour injection idempotente dans la base locale IndexedDB de l'Observatoire.
 */
export function getObservatorySeedEntitiesFromStudy(): {
  actors: ICCActor[];
  fundingMechanisms: FundingMechanism[];
  relationships: ActorRelationship[];
} {
  const now = new Date().toISOString();
  const baseActor = (partial: Partial<ICCActor> & { id: string; officialName: string; mainSector: ICCSector }): ICCActor => ({
    description: '',
    organizationType: 'Établissement public / Ministère / Centre',
    legalStatus: 'Établissement public (EPA / EPIC)',
    activities: [],
    governorate: 'Tunis',
    geoPrecision: 'governorate_centroid',
    approximateLatitude: 36.8065,
    approximateLongitude: 10.1815,
    sourceReference: TFANEN_SOURCE_CITATION,
    isSourceVerified: true,
    collectionDate: now,
    lastVerificationDate: now,
    acquisitionMethod: 'institutional_archive',
    confidenceLevel: 'Élevé',
    validationStatus: 'Validé',
    dataProvenance: 'verified_field',
    isDemoData: false,
    history: [
      {
        id: `hist-${partial.id}`,
        timestamp: now,
        action: 'creation',
        author: 'Assise Stratégique Tfanen/MAC',
        details: 'Importé depuis la synthèse officielle de la Feuille de Route ICC Tunisie.',
      },
    ],
    ...partial,
  });

  const actors: ICCActor[] = [
    baseActor({
      id: 'tfanen-actor-mac',
      officialName: 'Ministère des Affaires Culturelles (MAC / future DGICC)',
      mainSector: 'Patrimoine culturel & Musées',
      secondarySectors: ['Arts visuels & Plastiques', 'Cinéma, Audiovisuel & Animation', 'Édition, Presse & Littérature'],
      subsector: 'Gouvernance publique & financement ICC (~50 M TND/an)',
      description:
        'Tutelle des politiques culturelles nationales et porteur de la future Direction Générale des ICC (DGICC, Produit 1.3). Décaisse environ 50 M TND/an en subventions et acquisitions.',
      activities: ['Politiques publiques ICC', 'Attribution de subventions', 'Pilotage GAR/GBO'],
      tags: ['MAC', 'DGICC', 'Tfanen'],
    }),
    baseActor({
      id: 'tfanen-actor-cnci',
      officialName: 'CNCI — Centre National du Cinéma et de l’Image',
      mainSector: 'Cinéma, Audiovisuel & Animation',
      subsector: 'Régulation cinématographique et billetterie centralisée',
      description:
        'Établissement public chargé de la gestion cinématographique, de la digitalisation des autorisations de tournage (Produit 1.1) et de la future billetterie électronique centralisée (Produit 1.2).',
      activities: ['Autorisations de tournage', 'Billetterie électronique centralisée', 'Soutien cinéma'],
      tags: ['CNCI', 'Cinéma', 'Tfanen'],
    }),
    baseActor({
      id: 'tfanen-actor-otdav',
      officialName: 'OTDAV — Organisme Tunisien des Droits d’Auteur et des Droits Voisins',
      mainSector: 'Musique, Spectacle vivant & Théâtre',
      secondarySectors: ['Édition, Presse & Littérature', 'Arts visuels & Plastiques', 'Cinéma, Audiovisuel & Animation'],
      subsector: 'Gestion collective des droits de propriété intellectuelle',
      description:
        'Organisme chargé de la perception et de la répartition des droits d’auteur, des accords bilatéraux de réciprocité et du recouvrement de la redevance pour copie privée (Produit 2.3 & 2.4).',
      activities: ['Gestion collective PI', 'Copie privée', 'Lutte anti-piratage'],
      tags: ['OTDAV', 'Droits d’auteur', 'Tfanen'],
    }),
    baseActor({
      id: 'tfanen-actor-sotugar',
      officialName: 'SOTUGAR — Fonds de Garantie des Industries Culturelles (FGIC)',
      mainSector: 'Tiers-lieux & Fablabs culturels',
      secondarySectors: ['Jeux vidéo, e-Sport & XR', 'Design, Mode & Métiers d\'art'],
      subsector: 'Garantie bancaire sectorielle (à réactiver)',
      description:
        'Gestionnaire du Fonds de Garantie des Industries Culturelles (FGIC), identifié en sommeil dans l’étude Tfanen et ciblé comme chantier P1 (2022) pour débloquer le crédit bancaire privé.',
      activities: ['Garantie de prêts bancaires ICC'],
      tags: ['SOTUGAR', 'FGIC', 'Financement'],
    }),
    baseActor({
      id: 'tfanen-actor-cdc',
      officialName: 'Caisse des Dépôts et Consignations (CDC) — Co-porteur Fonds ICC (avec TICDCE)',
      mainSector: 'Jeux vidéo, e-Sport & XR',
      secondarySectors: ['Médias numériques & Podcast', 'Design, Mode & Métiers d\'art'],
      subsector: 'Capital investissement ICC (Produit 2.3)',
      description:
        'Institution financière publique chargée avec le Fonds TIC (TICDCE) de mettre en place le Fonds d’investissement pour le développement des ICC (Produit 2.3).',
      activities: ['Investissement en capital ICC', 'Appui filières numériques'],
      tags: ['CDC', 'TICDCE', 'Fonds ICC'],
    }),
    baseActor({
      id: 'tfanen-actor-inp-amvppc',
      officialName: 'INP & AMVPPC (Patrimoine & Mise en Valeur)',
      mainSector: 'Patrimoine culturel & Musées',
      subsector: 'Conservation, restauration et valorisation patrimoniale',
      description:
        'Structures publiques structurantes du patrimoine tunisien, au cœur des réformes sur les marchés publics de restauration, PPP patrimoniaux (Produit 1.1) et numérisation (Produit 3.3).',
      activities: ['Conservation patrimoniale', 'Gestion sites & musées', 'Restauration'],
      tags: ['INP', 'AMVPPC', 'Patrimoine'],
    }),
  ];

  const fundingMechanisms: FundingMechanism[] = [
    {
      id: 'tfanen-fund-mac-2019',
      name: 'Enveloppe annuelle de subventions directes & acquisitions MAC (46,3 M TND analysés en 2019)',
      fundingType: 'Subvention publique',
      providerActorId: 'tfanen-actor-mac',
      providerName: 'Ministère des Affaires Culturelles (MAC)',
      targetedSectors: [
        'Patrimoine culturel & Musées',
        'Cinéma, Audiovisuel & Animation',
        'Musique, Spectacle vivant & Théâtre',
        'Édition, Presse & Littérature',
        'Arts visuels & Plastiques',
      ],
      maxAmountTnd: 46300000,
      eligibilityCriteria:
        'Enveloppe nationale analysée sur l’exercice 2019 (Festivals 25 %, Patrimoine 18 %, Cinéma 16 %, Scène 13 %, Édition 12 %, Musique 12 %, Arts visuels 4 % ; Jeux vidéo & Design exclus). Refonte prévue au Produit 2.2.',
      deadline: 'Exercice annuel (donnée 2019)',
      status: 'Permanent',
      sourceUrl: '',
    },
    {
      id: 'tfanen-fund-fgic',
      name: 'Fonds de Garantie des Industries Culturelles (FGIC — SOTUGAR)',
      fundingType: 'Fonds d\'amorçage / Capital risque',
      providerActorId: 'tfanen-actor-sotugar',
      providerName: 'SOTUGAR / Ministère des Finances',
      targetedSectors: [
        'Cinéma, Audiovisuel & Animation',
        'Jeux vidéo, e-Sport & XR',
        'Édition, Presse & Littérature',
        'Design, Mode & Métiers d\'art',
      ],
      eligibilityCriteria:
        'Mécanisme de garantie bancaire en sommeil à réactiver dès 2022 (Produit 2.1) pour couvrir le risque perçu par les banques commerciales.',
      deadline: 'En cours de réactivation (Feuille de route 2022–2025)',
      status: 'En cours',
    },
    {
      id: 'tfanen-fund-cdc-ticdce',
      name: 'Fonds d’investissement pour le développement des ICC (CDC + TICDCE)',
      fundingType: 'Fonds d\'amorçage / Capital risque',
      providerActorId: 'tfanen-actor-cdc',
      providerName: 'CDC & Fonds TIC (TICDCE)',
      targetedSectors: ['Jeux vidéo, e-Sport & XR', 'Médias numériques & Podcast', 'Design, Mode & Métiers d\'art'],
      eligibilityCriteria:
        'Produit 2.3 de la Feuille de Route ICC : diversification du financement au profit des entreprises créatives et numériques.',
      deadline: 'Déploiement 2023–2025',
      status: 'En cours',
    },
  ];

  const relationships: ActorRelationship[] = [
    {
      id: 'tfanen-rel-1',
      sourceActorId: 'tfanen-actor-mac',
      sourceActorName: 'Ministère des Affaires Culturelles (MAC / future DGICC)',
      targetActorId: 'tfanen-actor-cnci',
      targetActorName: 'CNCI — Centre National du Cinéma et de l’Image',
      relationshipType: 'parent_of',
      description: 'Tutelle ministérielle et centralisation de la gestion cinématographique (Produit 1.3)',
      isCurrent: true,
    },
    {
      id: 'tfanen-rel-2',
      sourceActorId: 'tfanen-actor-mac',
      sourceActorName: 'Ministère des Affaires Culturelles (MAC / future DGICC)',
      targetActorId: 'tfanen-actor-cdc',
      targetActorName: 'Caisse des Dépôts et Consignations (CDC) — Co-porteur Fonds ICC (avec TICDCE)',
      relationshipType: 'partner',
      description: 'Partenariat institutionnel pour le Fonds d’investissement ICC (Produit 2.3)',
      isCurrent: true,
    },
  ];

  return { actors, fundingMechanisms, relationships };
}
