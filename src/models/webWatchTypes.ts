import { EcosystemNews, ICCActor, ICCSector, WebSource } from './types';

export interface KeywordRule {
  id: string;
  keyword: string;
  sectors: ICCSector[];
  origin: 'system_icc' | 'tfanen_study' | 'interaction_detected' | 'admin_custom';
  hitCount: number;
  lastSeenAt?: string;
}

export interface WebSignalItem {
  id: string;
  sourceId: string;
  sourceName: string;
  title: string;
  url: string;
  publishedAt: string;
  detectedAt: string;
  summary: string;
  matchedKeywords: string[];
  sectors: ICCSector[];
  category: EcosystemNews['category'];
  monetaryMentions: string[];
  propagatedToNews: boolean;
  propagatedToDossiersCount: number;
  candidateActorName?: string;
  propagatedToActors: boolean;
}

export interface DiscoveredSourceCandidate {
  id: string;
  url: string;
  domain: string;
  suggestedName: string;
  detectedFrom: 'admin_chat' | 'dossier_doc' | 'actor_registry' | 'rss_link' | 'strategy_study';
  contextSnippet: string;
  matchedKeywords: string[];
  sectors: ICCSector[];
  detectedAt: string;
  status: 'pending' | 'added' | 'ignored';
}

export interface WebWatchRunReport {
  id: string;
  trigger: 'manual' | 'weekly_scheduler' | 'interaction_scan';
  mode: 'economic_rss_html';
  llmTokensUsed: number; // 0 en mode économique
  startedAt: string;
  completedAt: string;
  sourcesChecked: number;
  sourcesSucceeded: number;
  sourcesSkippedUnchanged: number;
  sourcesFailed: Array<{ sourceId: string; name: string; url: string; reason: string }>;
  signalsDetected: number;
  newNewsItemsCount: number;
  newCandidateActorsCount: number;
  dossiersEnrichedCount: number;
  newKeywordsDiscovered: number;
  newSourcesDiscovered: number;
  summary: string;
}

export interface WebWatchState {
  autoWeeklyEnabled: boolean;
  weeklyIntervalDays: number;
  autoAddDiscoveredSources: boolean;
  lastScheduledRunAt?: string;
  nextScheduledRunAt?: string;
  sources: WebSource[];
  activeKeywords: KeywordRule[];
  recentSignals: WebSignalItem[];
  discoveredSourcesQueue: DiscoveredSourceCandidate[];
  runs: WebWatchRunReport[];
  updatedAt: string;
}

export interface WebWatchExecutionOutput {
  state: WebWatchState;
  run: WebWatchRunReport;
  generatedNews: EcosystemNews[];
  generatedCandidateActors: ICCActor[];
  enrichedDossierIds: string[];
}
