import {
  OpenBudgetIngestionRun,
  OpenBudgetRatios,
  OpenBudgetRecord,
  OpenBudgetStoreState,
  PapRapIndicator,
} from '../models/openBudgetTypes';

export interface OpenBudgetStateResponse {
  state: OpenBudgetStoreState;
  years: number[];
  latestYear: number | null;
  ratiosByYear: Record<string, OpenBudgetRatios>;
}

export interface OpenBudgetSyncResponse extends OpenBudgetStateResponse {
  run: OpenBudgetIngestionRun;
}

export interface OpenBudgetUploadResponse extends OpenBudgetStateResponse {
  recordsAdded: number;
  indicatorsAdded: number;
  run: OpenBudgetIngestionRun;
}

export interface OpenBudgetPropagateResponse {
  webWatchSourcesSynced: number;
  valueChainDossiersUpdated: number;
  yearsSynced: number[];
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Erreur API (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function fetchOpenBudgetState(): Promise<OpenBudgetStateResponse> {
  const res = await fetch('/api/v1/open-budget/state');
  return handleJson<OpenBudgetStateResponse>(res);
}

export async function syncOfficialOpenBudget(years?: number[]): Promise<OpenBudgetSyncResponse> {
  const res = await fetch('/api/v1/open-budget/sync-official', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(years?.length ? { years } : {}),
  });
  return handleJson<OpenBudgetSyncResponse>(res);
}

export async function uploadOpenBudgetFile(params: {
  fileName: string;
  contentBase64: string;
  sourceUrl?: string;
  fallbackYear?: number;
}): Promise<OpenBudgetUploadResponse> {
  const res = await fetch('/api/v1/open-budget/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJson<OpenBudgetUploadResponse>(res);
}

export async function addVerifiedOpenBudgetRecord(
  payload:
    | {
        kind?: 'budget';
        annee: number;
        source_url: string;
        source_page_or_section?: string;
        programme: string;
        sous_programme_ou_activite: string;
        type_depense: 'Titre I' | 'Titre II' | 'Intervention / Subvention';
        zone_geographique?: 'Grand Tunis' | 'Régions Intérieures' | 'Central / National' | 'Non spécifié';
        gouvernorat?: string;
        montant_vote_tnd?: number | null;
        montant_engage_tnd?: number | null;
        montant_paye_tnd?: number | null;
      }
    | {
        kind: 'pap_rap';
        annee: number;
        programme: string;
        sous_programme?: string;
        indicateur: string;
        unite?: string;
        cible_pap: number | null;
        realisation_rap: number | null;
        source_url: string;
        source_page_or_section?: string;
        notes?: string;
      }
): Promise<{
  record?: OpenBudgetRecord;
  indicator?: PapRapIndicator;
  state: OpenBudgetStoreState;
  ratiosByYear: Record<string, OpenBudgetRatios>;
}> {
  const res = await fetch('/api/v1/open-budget/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function propagateOpenBudgetToPillars(
  annee?: number
): Promise<OpenBudgetPropagateResponse> {
  const res = await fetch('/api/v1/open-budget/propagate-to-pillars', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(annee ? { annee } : {}),
  });
  return handleJson<OpenBudgetPropagateResponse>(res);
}

export async function deleteOpenBudgetRecord(id: string): Promise<OpenBudgetStateResponse> {
  const res = await fetch(`/api/v1/open-budget/records/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJson<OpenBudgetStateResponse>(res);
}

export async function deletePapRapIndicator(id: string): Promise<OpenBudgetStateResponse> {
  const res = await fetch(`/api/v1/open-budget/indicators/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJson<OpenBudgetStateResponse>(res);
}
