export type OpenBudgetExpenseType = 'Titre I' | 'Titre II' | 'Intervention / Subvention';

export type OpenBudgetGboProgram =
  | 'Patrimoine'
  | 'Arts, Lettres et Industries Créatives'
  | 'Action culturelle régionale'
  | 'Pilotage et soutien administratif'
  | 'Autre / Non classé';

export type OpenBudgetSourceDataset =
  | 'openbudget_program'
  | 'openbudget_lf_program'
  | 'openbudget_intervention'
  | 'openbudget_development'
  | 'openbudget_global_trends'
  | 'finances_pdf_fascicule'
  | 'pap_rap_pdf'
  | 'uploaded_file'
  | 'manual_verified';

export type OpenBudgetGeoZone =
  | 'Grand Tunis'
  | 'Régions Intérieures'
  | 'Central / National'
  | 'Non spécifié';

export type OpenBudgetVerificationStatus =
  | 'official_open_data'
  | 'official_pdf_fascicule'
  | 'user_uploaded'
  | 'manual_verified';

/**
 * Normalized Open Budget record aligned with the Observatory specification.
 * All numeric financial fields remain `null` when absent in the source (never invented).
 */
export interface OpenBudgetRecord {
  id: string;
  annee: number;
  source_url: string;
  source_dataset: OpenBudgetSourceDataset;
  source_page_or_section: string;
  mission: string;
  mission_code: string;
  programme: string;
  programme_gbo_canonique: OpenBudgetGboProgram;
  programme_raw: string;
  sous_programme_ou_activite: string;
  unite_operationnelle?: string;
  type_depense: OpenBudgetExpenseType;
  type_depense_detail?: string;
  zone_geographique: OpenBudgetGeoZone;
  gouvernorat?: string;
  montant_vote_tnd: number | null;
  montant_engage_tnd: number | null;
  montant_paye_tnd: number | null;
  taux_execution: number | null;
  verification_status: OpenBudgetVerificationStatus;
  ingested_at: string;
}

export interface PapRapIndicator {
  id: string;
  annee: number;
  programme: OpenBudgetGboProgram | string;
  sous_programme?: string;
  indicateur: string;
  unite: string;
  cible_pap: number | null;
  realisation_rap: number | null;
  taux_realisation: number | null;
  source_url: string;
  source_page_or_section: string;
  verification_status: OpenBudgetVerificationStatus;
  notes?: string;
  updated_at: string;
}

export interface OpenBudgetProgramBreakdown {
  programme: string;
  vote_tnd: number;
  engage_tnd: number | null;
  paye_tnd: number;
  taux_execution: number | null;
  part_budget_pct: number | null;
  nb_lignes: number;
}

export interface OpenBudgetRatios {
  annee: number;
  bge_total_vote_tnd: number | null;
  bge_total_paye_tnd: number | null;
  culture_total_vote_tnd: number;
  culture_total_engage_tnd: number | null;
  culture_total_paye_tnd: number;
  taux_execution_global: number | null;
  poids_culture_bge_vote_pct: number | null;
  poids_culture_bge_paye_pct: number | null;
  structure: {
    titre_1_vote_tnd: number;
    titre_1_paye_tnd: number;
    titre_1_pct: number | null;
    titre_2_vote_tnd: number;
    titre_2_paye_tnd: number;
    titre_2_pct: number | null;
    intervention_vote_tnd: number;
    intervention_paye_tnd: number;
    intervention_pct: number | null;
    arts_ic_vote_tnd: number;
    arts_ic_pct: number | null;
    ratio_investissement_fonctionnement_pct: number | null;
    taux_execution_aide_creation_pct: number | null;
  };
  disparites_regionales: {
    grand_tunis_vote_tnd: number;
    grand_tunis_paye_tnd: number;
    regions_interieures_vote_tnd: number;
    regions_interieures_paye_tnd: number;
    central_national_vote_tnd: number;
    central_national_paye_tnd: number;
    grand_tunis_pct_territorial: number | null;
    regions_interieures_pct_territorial: number | null;
    ratio_concentration_grand_tunis_vs_regions: number | null;
  };
  par_programme_gbo: OpenBudgetProgramBreakdown[];
  par_programme_officiel: OpenBudgetProgramBreakdown[];
  pap_rap_nb_indicateurs: number;
  pap_rap_taux_realisation_moyen: number | null;
  note_methodologique: string;
}

export interface OpenBudgetOfficialDocument {
  id: string;
  titre: string;
  type: 'fascicule_budget' | 'pap' | 'rap' | 'open_data_csv';
  annee: number | null;
  url: string;
  portal: 'openbudget.finances.gov.tn' | 'finances.gov.tn/budgets_ministeres' | 'finances.gov.tn/pap_rap';
  discovered_at: string;
  mission_match: string;
}

export interface OpenBudgetFetchAttempt {
  url: string;
  source_label: string;
  attempts: number;
  status: number | null;
  ok: boolean;
  fallback_used?: string;
  duration_ms: number;
  error?: string;
  records_extracted: number;
}

export interface OpenBudgetIngestionRun {
  id: string;
  started_at: string;
  completed_at: string;
  mode: 'official_live_crawl' | 'file_upload' | 'manual_entry';
  status: 'success' | 'partial' | 'fallback_pdf_only' | 'failed';
  years_covered: number[];
  total_records_ingested: number;
  total_documents_discovered: number;
  attempts: OpenBudgetFetchAttempt[];
  summary: string;
}

export interface OpenBudgetBgeYear {
  annee: number;
  bge_vote_tnd: number | null;
  bge_paye_tnd: number | null;
  source_url: string;
  source_label: string;
  updated_at: string;
}

export interface OpenBudgetStoreState {
  version: number;
  last_sync_at: string | null;
  records: OpenBudgetRecord[];
  pap_rap_indicators: PapRapIndicator[];
  bge_by_year: Record<string, OpenBudgetBgeYear>;
  discovered_documents: OpenBudgetOfficialDocument[];
  ingestion_runs: OpenBudgetIngestionRun[];
}
