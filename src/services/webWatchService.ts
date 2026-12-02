import {
  EcosystemNews,
  ICCActor,
  ICCSector,
  ProjectEvent,
  WebSource,
} from '../models/types';
import {
  WebWatchExecutionOutput,
  WebWatchState,
} from '../models/webWatchTypes';

async function handleJson<T>(res: Response): Promise<T> {
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.message || payload?.error || `HTTP ${res.status}`);
  }
  return payload as T;
}

export const WebWatchService = {
  async getState(): Promise<WebWatchState> {
    const res = await fetch('/api/v1/web-watch/state');
    const json = await handleJson<{ data: WebWatchState }>(res);
    return json.data;
  },

  async updateSettings(params: {
    autoWeeklyEnabled?: boolean;
    weeklyIntervalDays?: number;
    autoAddDiscoveredSources?: boolean;
    addKeyword?: string;
    addKeywordSectors?: ICCSector[];
  }): Promise<WebWatchState> {
    const res = await fetch('/api/v1/web-watch/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await handleJson<{ data: WebWatchState }>(res);
    return json.data;
  },

  async syncSources(sources: WebSource[], includeExpansiveCatalog = true): Promise<WebWatchState> {
    const res = await fetch('/api/v1/web-watch/sources/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sources, includeExpansiveCatalog }),
    });
    const json = await handleJson<{ data: WebWatchState }>(res);
    return json.data;
  },

  async promoteCandidate(candidateId: string): Promise<WebWatchState> {
    const res = await fetch(`/api/v1/web-watch/sources/promote/${encodeURIComponent(candidateId)}`, {
      method: 'POST',
    });
    const json = await handleJson<{ data: WebWatchState }>(res);
    return json.data;
  },

  async scanInteractions(snapshot: {
    actors: ICCActor[];
    news: EcosystemNews[];
    projectsEvents: ProjectEvent[];
  }): Promise<{ state: WebWatchState; newKeywordsCount: number; newSourcesCount: number }> {
    const res = await fetch('/api/v1/web-watch/scan-interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });
    const json = await handleJson<{
      data: WebWatchState;
      newKeywordsCount: number;
      newSourcesCount: number;
    }>(res);
    return {
      state: json.data,
      newKeywordsCount: json.newKeywordsCount,
      newSourcesCount: json.newSourcesCount,
    };
  },

  async runEconomicWatch(params: {
    force?: boolean;
    sourceIds?: string[];
    observatorySnapshot?: {
      actors: ICCActor[];
      news: EcosystemNews[];
      projectsEvents: ProjectEvent[];
      sources: WebSource[];
    };
  }): Promise<WebWatchExecutionOutput> {
    const res = await fetch('/api/v1/web-watch/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await handleJson<{ data: WebWatchExecutionOutput }>(res);
    return json.data;
  },
};
