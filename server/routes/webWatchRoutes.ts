import { Router, Request, Response } from 'express';
import { webWatchRepo } from '../repositories/webWatchRepository';
import {
  executeEconomicWebWatch,
  mergeSourcesCatalog,
  scanInteractionsForKeywordsAndSources,
} from '../services/webWatchEngine';
import { ICCSector, WebSource } from '../../src/models/types';

export const webWatchRouter = Router();

/**
 * GET /api/v1/web-watch/state
 */
webWatchRouter.get('/state', async (_req: Request, res: Response) => {
  try {
    const state = await webWatchRepo.getState();
    res.json({ success: true, data: state });
  } catch (err: any) {
    res.status(500).json({ error: 'WEB_WATCH_STATE_FAILED', message: err.message });
  }
});

/**
 * PUT /api/v1/web-watch/settings
 * Configure la fréquence hebdomadaire, l'auto-ajout et les mots-clés personnalisés.
 */
webWatchRouter.put('/settings', async (req: Request, res: Response) => {
  try {
    const state = await webWatchRepo.getState();
    const { autoWeeklyEnabled, weeklyIntervalDays, autoAddDiscoveredSources, addKeyword, addKeywordSectors } =
      req.body || {};

    let nextKeywords = state.activeKeywords;
    if (addKeyword && typeof addKeyword === 'string' && addKeyword.trim()) {
      const cleanKw = addKeyword.trim();
      if (!nextKeywords.some((k) => k.keyword.toLowerCase() === cleanKw.toLowerCase())) {
        nextKeywords = [
          {
            id: `kw-adm-${Date.now()}`,
            keyword: cleanKw,
            sectors: Array.isArray(addKeywordSectors) ? (addKeywordSectors as ICCSector[]) : [],
            origin: 'admin_custom',
            hitCount: 0,
            lastSeenAt: new Date().toISOString(),
          },
          ...nextKeywords,
        ];
      }
    }

    const intervalDays =
      typeof weeklyIntervalDays === 'number' && weeklyIntervalDays >= 1 && weeklyIntervalDays <= 30
        ? weeklyIntervalDays
        : state.weeklyIntervalDays;

    const updated = await webWatchRepo.saveState({
      ...state,
      autoWeeklyEnabled: typeof autoWeeklyEnabled === 'boolean' ? autoWeeklyEnabled : state.autoWeeklyEnabled,
      weeklyIntervalDays: intervalDays,
      autoAddDiscoveredSources:
        typeof autoAddDiscoveredSources === 'boolean'
          ? autoAddDiscoveredSources
          : state.autoAddDiscoveredSources,
      activeKeywords: nextKeywords,
      nextScheduledRunAt: new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000).toISOString(),
    });

    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(500).json({ error: 'WEB_WATCH_SETTINGS_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/web-watch/sources/sync
 * Synchronise la base client + catalogue élargi ICC (16 sources).
 */
webWatchRouter.post('/sources/sync', async (req: Request, res: Response) => {
  try {
    const state = await webWatchRepo.getState();
    const { sources, includeExpansiveCatalog } = req.body || {};
    const merged = mergeSourcesCatalog(
      state.sources,
      Array.isArray(sources) ? (sources as WebSource[]) : [],
      includeExpansiveCatalog !== false
    );
    const updated = await webWatchRepo.saveState({
      ...state,
      sources: merged,
    });
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(500).json({ error: 'WEB_WATCH_SYNC_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/web-watch/sources/promote/:candidateId
 * Ajoute manuellement une source découverte en file d'attente.
 */
webWatchRouter.post('/sources/promote/:candidateId', async (req: Request, res: Response) => {
  try {
    const state = await webWatchRepo.getState();
    const cand = state.discoveredSourcesQueue.find((c) => c.id === req.params.candidateId);
    if (!cand) {
      return res.status(404).json({ error: 'CANDIDATE_NOT_FOUND', message: 'Source candidate introuvable.' });
    }

    const newSrc: WebSource = {
      id: `ws-prom-${Date.now()}`,
      name: cand.suggestedName,
      url: cand.url,
      sourceType: cand.url.includes('feed') || cand.url.includes('rss') ? 'Flux RSS' : 'Portail institutionnel',
      sectors: cand.sectors,
      frequency: 'Hebdomadaire',
      status: 'En attente d extraction',
      extractedCount: 0,
      notes: `Promue depuis détection (${cand.detectedFrom})`,
      keywords: cand.matchedKeywords,
      discoveredFrom: cand.detectedFrom === 'admin_chat' ? 'interaction_chat' : 'actor_registry',
    };

    const updated = await webWatchRepo.saveState({
      ...state,
      sources: mergeSourcesCatalog(state.sources, [newSrc], false),
      discoveredSourcesQueue: state.discoveredSourcesQueue.map((c) =>
        c.id === cand.id ? { ...c, status: 'added' } : c
      ),
    });

    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(500).json({ error: 'PROMOTE_SOURCE_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/web-watch/scan-interactions
 * Scanne les interactions (chat admin, documents, acteurs, actualités, étude Tfanen)
 * pour détecter mots-clés et nouvelles sources web (0 token LLM).
 */
webWatchRouter.post('/scan-interactions', async (req: Request, res: Response) => {
  try {
    const state = await webWatchRepo.getState();
    const { actors, news, projectsEvents } = req.body || {};
    const scanRes = await scanInteractionsForKeywordsAndSources(state, {
      actors,
      news,
      projectsEvents,
    });
    const saved = await webWatchRepo.saveState(scanRes.state);
    res.json({
      success: true,
      data: saved,
      newKeywordsCount: scanRes.newKeywordsCount,
      newSourcesCount: scanRes.newSourcesCount,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'SCAN_INTERACTIONS_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/web-watch/run
 * Exécute la collecte économique à la demande et retourne les données à propager aux autres socles.
 */
webWatchRouter.post('/run', async (req: Request, res: Response) => {
  try {
    const { force, sourceIds, observatorySnapshot } = req.body || {};
    const result = await executeEconomicWebWatch({
      trigger: 'manual',
      force: Boolean(force),
      sourceIds: Array.isArray(sourceIds) ? sourceIds : undefined,
      observatorySnapshot,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    console.error('[WebWatch /run] Error:', err);
    res.status(500).json({ error: 'WEB_WATCH_RUN_FAILED', message: err.message });
  }
});
