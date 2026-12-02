import { ICCSector } from './types';

export interface OfficialSectorClassification {
  id: string;
  officialName: string;
  perimeterDescription: string;
  mappedObservatorySectors: ICCSector[];
  nat2009Codes: string[];
  statisticalBlindSpots: string;
  publicFunding2019MillionTnd: number | null;
  publicFunding2019SharePct: number | null;
  roadmapIntensity: 'Forte' | 'Moyenne' | 'Réduite (tutelles externes)';
  keyRoadmapMeasures: string[];
}

export interface GarProduct {
  code: string; // Ex: "1.1"
  title: string;
  keyMeasures: string[];
  leadInstitutions: string[];
}

export interface GarEffect {
  id: string;
  number: number;
  title: string;
  totalActivities: number;
  timelineDistribution: {
    y2022: number;
    y2023: number;
    y2025: number;
    y2030: number;
  };
  priorityDistribution: {
    p1: number;
    p2: number;
    p3: number;
  };
  products: GarProduct[];
}

export interface InterinstitutionalDependency {
  id: string;
  externalAuthority: string;
  criticalLevers: string[];
  blockedProductsOrReforms: string[];
  riskLevel: 'Critique' | 'Élevé' | 'Modéré';
}

export interface MethodologicalReservation {
  id: string;
  category: 'Biais de consultation' | 'Couverture sectorielle' | 'Dépendance interinstitutionnelle' | 'Appareil statistique';
  title: string;
  description: string;
  mitigationCondition: string;
}

export interface NationalReferenceStudy {
  id: string;
  title: string;
  shortName: string;
  territory: string;
  referencePeriod: string;
  frameworkProgram: string; // Ex: "Projet Tfanen – Tunisie Créative (UE / MAC / Matine Consulting)"
  partners: string[];
  visionGlobale: string;
  officialIccDefinition: string;
  theoreticalModelsBenchmarked: string[];
  countriesBenchmarked: string[];
  explicitExclusions: Array<{ domain: string; governingAuthority: string; rationale: string }>;
  empiricalSurvey: {
    year: number;
    respondentsCount: number;
    inadequateLegalFrameworkPct: number;
    inadequateLegalBreakdown: { stronglyAgreePct: number; moderatelyAgreePct: number };
    dysfunctionalSubsidiesPct: number;
    annualStateBudgetApproxMillionTnd: number;
    analyzedDisbursedEnvelope2019MillionTnd: number;
    phase1SourcesSummary: string[];
  };
  scoringMethodology: {
    impactCriteria: string[];
    impactRange: string;
    feasibilityCriteria: string[];
    feasibilityRange: string;
    priorityThresholds: Array<{ code: 'P1' | 'P2' | 'P3'; label: string; rule: string; count: number }>;
  };
  officialSectors: OfficialSectorClassification[];
  garEffects: GarEffect[];
  interinstitutionalDependencies: InterinstitutionalDependency[];
  methodologicalReservations: MethodologicalReservation[];
  sourceAttribution: string;
  createdAt: string;
  updatedAt: string;
}
