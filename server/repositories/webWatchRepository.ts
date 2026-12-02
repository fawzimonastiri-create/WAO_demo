import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebWatchState } from '../../src/models/webWatchTypes';
import {
  DEFAULT_ICC_KEYWORD_RULES,
  EXPANSIVE_ICC_WEB_SOURCES,
} from '../services/webWatchCatalog';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_WATCH_FILE = path.resolve(__dirname, '../data/web_watch_state.json');

export function createInitialWebWatchState(): WebWatchState {
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    autoWeeklyEnabled: true,
    weeklyIntervalDays: 7,
    autoAddDiscoveredSources: true,
    nextScheduledRunAt: nextWeek.toISOString(),
    sources: EXPANSIVE_ICC_WEB_SOURCES.map((s) => ({ ...s })),
    activeKeywords: DEFAULT_ICC_KEYWORD_RULES.map((k) => ({ ...k })),
    recentSignals: [],
    discoveredSourcesQueue: [],
    runs: [],
    updatedAt: now.toISOString(),
  };
}

export class WebWatchRepository {
  private filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(customFilePath?: string) {
    this.filePath = customFilePath || DEFAULT_WATCH_FILE;
  }

  private ensureStorage(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(
        this.filePath,
        JSON.stringify(createInitialWebWatchState(), null, 2),
        'utf8'
      );
    }
  }

  async getState(): Promise<WebWatchState> {
    this.ensureStorage();
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WebWatchState>;
      const fallback = createInitialWebWatchState();
      return {
        ...fallback,
        ...parsed,
        sources: Array.isArray(parsed.sources) && parsed.sources.length > 0 ? parsed.sources : fallback.sources,
        activeKeywords:
          Array.isArray(parsed.activeKeywords) && parsed.activeKeywords.length > 0
            ? parsed.activeKeywords
            : fallback.activeKeywords,
        recentSignals: Array.isArray(parsed.recentSignals) ? parsed.recentSignals : [],
        discoveredSourcesQueue: Array.isArray(parsed.discoveredSourcesQueue)
          ? parsed.discoveredSourcesQueue
          : [],
        runs: Array.isArray(parsed.runs) ? parsed.runs : [],
      };
    } catch {
      return createInitialWebWatchState();
    }
  }

  async saveState(state: WebWatchState): Promise<WebWatchState> {
    const next: WebWatchState = {
      ...state,
      updatedAt: new Date().toISOString(),
    };
    this.writeQueue = this.writeQueue.then(async () => {
      this.ensureStorage();
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.filePath);
    });
    await this.writeQueue;
    return next;
  }
}

export const webWatchRepo = new WebWatchRepository();
