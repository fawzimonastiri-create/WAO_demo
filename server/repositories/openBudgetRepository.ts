import fs from 'node:fs/promises';
import path from 'node:path';
import {
  OpenBudgetBgeYear,
  OpenBudgetIngestionRun,
  OpenBudgetOfficialDocument,
  OpenBudgetRecord,
  OpenBudgetStoreState,
  PapRapIndicator,
} from '../../src/models/openBudgetTypes';

const DEFAULT_DATA_PATH = path.resolve(
  process.cwd(),
  'server',
  'data',
  'open_budget_state.json'
);

export function createInitialOpenBudgetState(): OpenBudgetStoreState {
  return {
    version: 1,
    last_sync_at: null,
    records: [],
    pap_rap_indicators: [],
    bge_by_year: {},
    discovered_documents: [],
    ingestion_runs: [],
  };
}

export class OpenBudgetRepository {
  private readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath: string = DEFAULT_DATA_PATH) {
    this.filePath = filePath;
  }

  async getState(): Promise<OpenBudgetStoreState> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<OpenBudgetStoreState>;
      return {
        ...createInitialOpenBudgetState(),
        ...parsed,
        records: Array.isArray(parsed.records) ? parsed.records : [],
        pap_rap_indicators: Array.isArray(parsed.pap_rap_indicators)
          ? parsed.pap_rap_indicators
          : [],
        bge_by_year: parsed.bge_by_year && typeof parsed.bge_by_year === 'object' ? parsed.bge_by_year : {},
        discovered_documents: Array.isArray(parsed.discovered_documents)
          ? parsed.discovered_documents
          : [],
        ingestion_runs: Array.isArray(parsed.ingestion_runs) ? parsed.ingestion_runs : [],
      };
    } catch {
      return createInitialOpenBudgetState();
    }
  }

  async saveState(state: OpenBudgetStoreState): Promise<OpenBudgetStoreState> {
    const dir = path.dirname(this.filePath);
    const tmpPath = `${this.filePath}.tmp`;
    const serialized = JSON.stringify(state, null, 2);

    this.writeQueue = this.writeQueue.then(async () => {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(tmpPath, serialized, 'utf-8');
      await fs.rename(tmpPath, this.filePath);
    });
    await this.writeQueue;
    return state;
  }

  async upsertOfficialBatch(params: {
    replacedKeys: Array<{ annee: number; source_dataset: string }>;
    newRecords: OpenBudgetRecord[];
    bgeUpdates: OpenBudgetBgeYear[];
    documents: OpenBudgetOfficialDocument[];
    run: OpenBudgetIngestionRun;
  }): Promise<OpenBudgetStoreState> {
    const state = await this.getState();
    const replacedSet = new Set(
      params.replacedKeys.map((k) => `${k.annee}::${k.source_dataset}`)
    );

    const retained = state.records.filter(
      (r) => !replacedSet.has(`${r.annee}::${r.source_dataset}`)
    );
    const byId = new Map<string, OpenBudgetRecord>();
    for (const r of retained) byId.set(r.id, r);
    for (const r of params.newRecords) byId.set(r.id, r);

    const bgeByYear = { ...state.bge_by_year };
    for (const b of params.bgeUpdates) {
      bgeByYear[String(b.annee)] = b;
    }

    const docByUrl = new Map<string, OpenBudgetOfficialDocument>();
    for (const d of state.discovered_documents) {
      if (!/\bagriculture\b/i.test(d.titre + ' ' + d.url)) docByUrl.set(d.url, d);
    }
    for (const d of params.documents) docByUrl.set(d.url, d);

    const nextState: OpenBudgetStoreState = {
      ...state,
      last_sync_at: params.run.completed_at,
      records: Array.from(byId.values()).sort(
        (a, b) => b.annee - a.annee || a.programme_gbo_canonique.localeCompare(b.programme_gbo_canonique)
      ),
      bge_by_year: bgeByYear,
      discovered_documents: Array.from(docByUrl.values()).sort((a, b) =>
        (b.annee || 0) - (a.annee || 0) || a.titre.localeCompare(b.titre)
      ),
      ingestion_runs: [params.run, ...state.ingestion_runs].slice(0, 30),
    };
    return this.saveState(nextState);
  }

  async upsertRecords(records: OpenBudgetRecord[], run?: OpenBudgetIngestionRun): Promise<OpenBudgetStoreState> {
    const state = await this.getState();
    const byId = new Map<string, OpenBudgetRecord>();
    for (const r of state.records) byId.set(r.id, r);
    for (const r of records) byId.set(r.id, r);

    const nextState: OpenBudgetStoreState = {
      ...state,
      records: Array.from(byId.values()).sort(
        (a, b) => b.annee - a.annee || a.programme_gbo_canonique.localeCompare(b.programme_gbo_canonique)
      ),
      ingestion_runs: run ? [run, ...state.ingestion_runs].slice(0, 30) : state.ingestion_runs,
    };
    return this.saveState(nextState);
  }

  async upsertPapRapIndicators(indicators: PapRapIndicator[]): Promise<OpenBudgetStoreState> {
    const state = await this.getState();
    const byId = new Map<string, PapRapIndicator>();
    for (const ind of state.pap_rap_indicators) byId.set(ind.id, ind);
    for (const ind of indicators) byId.set(ind.id, ind);

    const nextState: OpenBudgetStoreState = {
      ...state,
      pap_rap_indicators: Array.from(byId.values()).sort(
        (a, b) => b.annee - a.annee || a.indicateur.localeCompare(b.indicateur)
      ),
    };
    return this.saveState(nextState);
  }

  async deleteRecord(id: string): Promise<boolean> {
    const state = await this.getState();
    const before = state.records.length;
    const filtered = state.records.filter((r) => r.id !== id);
    if (filtered.length === before) return false;
    await this.saveState({ ...state, records: filtered });
    return true;
  }

  async deleteIndicator(id: string): Promise<boolean> {
    const state = await this.getState();
    const before = state.pap_rap_indicators.length;
    const filtered = state.pap_rap_indicators.filter((i) => i.id !== id);
    if (filtered.length === before) return false;
    await this.saveState({ ...state, pap_rap_indicators: filtered });
    return true;
  }
}

export const openBudgetRepo = new OpenBudgetRepository();
