import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ICCSector, WebSource } from '../models/types';
import { ICC_SECTORS } from '../models/constants';
import { WebWatchExecutionOutput, WebWatchState } from '../models/webWatchTypes';
import { WebWatchService } from '../services/webWatchService';
import {
  Activity,
  AlertTriangle,
  ArrowRightCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Globe,
  Hash,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Zap,
} from 'lucide-react';

export const WebSourcesPage: React.FC = () => {
  const {
    actors,
    news,
    projectsEvents,
    sources,
    createSource,
    updateSource,
    deleteSource,
    createNews,
    createActor,
    refreshData,
    setActiveTab,
  } = useApp();

  const [watchState, setWatchState] = useState<WebWatchState | null>(null);
  const [loadingWatch, setLoadingWatch] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'sources' | 'signals' | 'keywords' | 'scheduler'>('sources');

  const [showAddModal, setShowAddModal] = useState(false);
  const [newKeywordInput, setNewKeywordInput] = useState('');
  const [newSource, setNewSource] = useState<Partial<WebSource>>({
    name: '',
    url: '',
    sourceType: 'Portail institutionnel',
    sectors: ['Patrimoine culturel & Musées'],
    frequency: 'Hebdomadaire',
    status: 'Actif',
    extractedCount: 0,
    notes: '',
    keywords: [],
  });

  // Synchronise les sources locales (IndexedDB) avec le registre étendu côté serveur
  const syncClientAndServerSources = useCallback(
    async (serverSources: WebSource[]) => {
      const existingByUrl = new Set(sources.map((s) => s.url.trim().replace(/\/+$/, '').toLowerCase()));
      let localUpdated = false;

      for (const srvSrc of serverSources) {
        const normUrl = srvSrc.url.trim().replace(/\/+$/, '').toLowerCase();
        const localMatch = sources.find((s) => s.url.trim().replace(/\/+$/, '').toLowerCase() === normUrl);
        if (!localMatch) {
          await createSource(srvSrc);
          existingByUrl.add(normUrl);
          localUpdated = true;
        } else if (
          srvSrc.lastCollectionDate &&
          srvSrc.lastCollectionDate !== localMatch.lastCollectionDate
        ) {
          await updateSource(localMatch.id, {
            lastCollectionDate: srvSrc.lastCollectionDate,
            status: srvSrc.status,
            extractedCount: srvSrc.extractedCount,
            keywords: srvSrc.keywords,
            lastStatusMessage: srvSrc.lastStatusMessage,
          });
          localUpdated = true;
        }
      }

      if (localUpdated) {
        await refreshData();
      }
    },
    [sources, createSource, updateSource, refreshData]
  );

  const loadWatchState = useCallback(async () => {
    setLoadingWatch(true);
    try {
      const synced = await WebWatchService.syncSources(sources, true);
      setWatchState(synced);
      await syncClientAndServerSources(synced.sources);
    } catch (err: any) {
      setBanner({ ok: false, text: err.message || 'Impossible de charger le moteur Sources Web.' });
    } finally {
      setLoadingWatch(false);
    }
  }, [sources, syncClientAndServerSources]);

  useEffect(() => {
    void loadWatchState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyWatchPropagationToIndexedDB = async (result: WebWatchExecutionOutput) => {
    setWatchState(result.state);
    await syncClientAndServerSources(result.state.sources);

    const existingNewsKeys = new Set(news.map((n) => (n.sourceUrl || n.title).toLowerCase()));
    let newsAdded = 0;
    for (const item of result.generatedNews) {
      const key = (item.sourceUrl || item.title).toLowerCase();
      if (!existingNewsKeys.has(key)) {
        existingNewsKeys.add(key);
        await createNews(item);
        newsAdded++;
      }
    }

    const existingActorNames = new Set(actors.map((a) => a.officialName.toLowerCase()));
    let actorsAdded = 0;
    for (const cand of result.generatedCandidateActors) {
      if (!existingActorNames.has(cand.officialName.toLowerCase())) {
        existingActorNames.add(cand.officialName.toLowerCase());
        await createActor(cand, 'Moteur Veille Sources Web');
        actorsAdded++;
      }
    }

    await refreshData();
    return { newsAdded, actorsAdded };
  };

  const handleRunEconomicWatch = async (opts: { force?: boolean; sourceIds?: string[] }) => {
    setBusyAction(opts.sourceIds ? `src-${opts.sourceIds[0]}` : opts.force ? 'force' : 'run');
    setBanner(null);
    try {
      const result = await WebWatchService.runEconomicWatch({
        force: opts.force,
        sourceIds: opts.sourceIds,
        observatorySnapshot: {
          actors,
          news,
          projectsEvents,
          sources,
        },
      });
      const { newsAdded, actorsAdded } = await applyWatchPropagationToIndexedDB(result);
      setBanner({
        ok: true,
        text: `${result.run.summary} Propagation locale : +${newsAdded} actualité(s), +${actorsAdded} acteur(s) candidat(s) à valider.`,
      });
    } catch (err: any) {
      setBanner({ ok: false, text: err.message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleScanInteractions = async () => {
    setBusyAction('scan');
    setBanner(null);
    try {
      const res = await WebWatchService.scanInteractions({
        actors,
        news,
        projectsEvents,
      });
      setWatchState(res.state);
      await syncClientAndServerSources(res.state.sources);
      setBanner({
        ok: true,
        text: `Analyse des interactions terminée (0 token LLM) : ${res.newKeywordsCount} nouveau(x) mot-clé(s) et ${res.newSourcesCount} nouvelle(s) source(s) web détectée(s).`,
      });
    } catch (err: any) {
      setBanner({ ok: false, text: err.message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleWeekly = async () => {
    if (!watchState) return;
    setBusyAction('settings');
    try {
      const updated = await WebWatchService.updateSettings({
        autoWeeklyEnabled: !watchState.autoWeeklyEnabled,
      });
      setWatchState(updated);
      setBanner({
        ok: true,
        text: updated.autoWeeklyEnabled
          ? `Actualisation hebdomadaire activée (tous les ${updated.weeklyIntervalDays} jours).`
          : 'Actualisation hebdomadaire automatique mise en pause.',
      });
    } catch (err: any) {
      setBanner({ ok: false, text: err.message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddKeyword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeywordInput.trim()) return;
    setBusyAction('kw');
    try {
      const updated = await WebWatchService.updateSettings({
        addKeyword: newKeywordInput.trim(),
      });
      setWatchState(updated);
      setNewKeywordInput('');
      setBanner({ ok: true, text: `Mot-clé ajouté au moteur de détection.` });
    } catch (err: any) {
      setBanner({ ok: false, text: err.message });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePromoteCandidate = async (candidateId: string) => {
    setBusyAction(`prom-${candidateId}`);
    try {
      const updated = await WebWatchService.promoteCandidate(candidateId);
      setWatchState(updated);
      await syncClientAndServerSources(updated.sources);
      setBanner({ ok: true, text: 'Source promue et ajoutée à la base de veille.' });
    } catch (err: any) {
      setBanner({ ok: false, text: err.message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSource.name || !newSource.url) return;

    const source: WebSource = {
      id: `ws-${Date.now()}`,
      name: newSource.name,
      url: newSource.url,
      sourceType: newSource.sourceType as any,
      sectors: newSource.sectors || [],
      frequency: newSource.frequency as any,
      status: 'En attente d extraction',
      extractedCount: 0,
      notes: newSource.notes || '',
      discoveredFrom: 'manual',
    };

    await createSource(source);
    const synced = await WebWatchService.syncSources([...sources, source], false);
    setWatchState(synced);
    setShowAddModal(false);
    setNewSource({
      name: '',
      url: '',
      sourceType: 'Portail institutionnel',
      sectors: ['Patrimoine culturel & Musées'],
      frequency: 'Hebdomadaire',
      status: 'Actif',
      extractedCount: 0,
      notes: '',
    });
  };

  const displayedSources = watchState?.sources && watchState.sources.length > 0 ? watchState.sources : sources;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <Radio className="w-6 h-6 text-teal-400" />
            Sources Web — Veille Économique &amp; Alimentation Inter-Socles
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Collecte RSS/Atom &amp; HTML à coût LLM nul (0 token), détection automatique de mots-clés et sources dans les interactions, et alimentation directe des actualités, acteurs et dossiers Chaîne de Valeur.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            onClick={() => handleRunEconomicWatch({ force: false })}
            disabled={busyAction !== null}
            className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white rounded-lg font-bold flex items-center gap-1.5 shadow"
          >
            {busyAction === 'run' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            Actualiser (Mode Éco)
          </button>
          <button
            onClick={() => handleRunEconomicWatch({ force: true })}
            disabled={busyAction !== null}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg font-semibold flex items-center gap-1.5"
            title="Forcer le rafraîchissement sans cache SHA-256"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'force' ? 'animate-spin' : ''}`} />
            Forcer tout
          </button>
          <button
            onClick={handleScanInteractions}
            disabled={busyAction !== null}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-cyan-500/40 text-cyan-200 rounded-lg font-bold flex items-center gap-1.5"
          >
            <Search className="w-3.5 h-3.5 text-cyan-400" />
            Scanner interactions
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white rounded-lg font-bold flex items-center gap-1"
          >
            <Plus className="w-4 h-4" />
            Ajouter
          </button>
        </div>
      </div>

      {/* Economic & Weekly Scheduler Status Bar */}
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="space-y-1">
          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            Mode Économique Actif
          </div>
          <div className="text-sm font-black text-emerald-300">0 token LLM consommé</div>
          <p className="text-[11px] text-slate-400">
            RSS/Atom + HTML + mots-clés + cache hash SHA-256 anti-redondance.
          </p>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5 text-teal-400" />
            Actualisation Hebdomadaire
          </div>
          <div className="flex items-center gap-2">
            <span className={`font-black text-sm ${watchState?.autoWeeklyEnabled ? 'text-teal-300' : 'text-amber-300'}`}>
              {watchState?.autoWeeklyEnabled ? `Auto (tous les ${watchState.weeklyIntervalDays}j)` : 'Manuelle uniquement'}
            </span>
            <button
              onClick={handleToggleWeekly}
              disabled={busyAction !== null}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 border border-slate-700"
            >
              Basculer
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            {watchState?.lastScheduledRunAt
              ? `Dernier run : ${new Date(watchState.lastScheduledRunAt).toLocaleString('fr-FR')}`
              : 'Aucun run encore exécuté'}
          </p>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-cyan-400" />
            Base de Sources &amp; Mots-clés
          </div>
          <div className="text-sm font-black text-white">
            {displayedSources.length} source(s) · {watchState?.activeKeywords.length || 0} mots-clés
          </div>
          <p className="text-[11px] text-slate-400">
            Catalogue élargi ICC + détection auto depuis chat, acteurs &amp; études.
          </p>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1.5">
            <ArrowRightCircle className="w-3.5 h-3.5 text-violet-400" />
            Alimentation des Socles
          </div>
          <div className="text-sm font-black text-white">
            {watchState?.recentSignals.length || 0} signal(aux) collecté(s)
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            <button onClick={() => setActiveTab('news')} className="text-teal-400 hover:underline">Actualités</button>
            <span className="text-slate-600">·</span>
            <button onClick={() => setActiveTab('admin')} className="text-amber-300 hover:underline">Validation Acteurs</button>
            <span className="text-slate-600">·</span>
            <button onClick={() => setActiveTab('ai-assistant')} className="text-cyan-300 hover:underline">Chaîne de Valeur</button>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.ok
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-amber-950/60 border-amber-500/40 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button onClick={() => setBanner(null)} className="text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 bg-slate-900 border border-slate-800 p-1.5 rounded-xl text-xs">
        {[
          { id: 'sources', label: `Registre des Sources (${displayedSources.length})` },
          { id: 'signals', label: `Signaux & Alimentation Socles (${watchState?.recentSignals.length || 0})` },
          {
            id: 'keywords',
            label: `Mots-clés & Sources détectées (${watchState?.activeKeywords.length || 0} / ${watchState?.discoveredSourcesQueue.length || 0})`,
          },
          { id: 'scheduler', label: `Journal & Planificateur (${watchState?.runs.length || 0})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveSubTab(t.id as any)}
            className={`px-3.5 py-2 rounded-lg font-bold transition-all ${
              activeSubTab === t.id ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loadingWatch ? (
        <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-teal-400" />
          Synchronisation du socle Sources Web...
        </div>
      ) : (
        <>
          {/* Tab 1: Sources Grid */}
          {activeSubTab === 'sources' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayedSources.map((source) => (
                <div
                  key={source.id}
                  className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-lg"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-900 text-teal-400 border border-slate-700">
                        {source.sourceType}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          source.status === 'Actif'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : source.status === 'En attente d extraction'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        }`}
                      >
                        {source.status}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-bold text-white text-sm leading-tight">{source.name}</h3>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-teal-400 hover:underline flex items-center gap-1 mt-1 truncate"
                      >
                        <Globe className="w-3 h-3 shrink-0" />
                        {source.url}
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                      </a>
                    </div>

                    {source.notes && <p className="text-xs text-slate-400">{source.notes}</p>}
                    {source.lastStatusMessage && (
                      <div className="text-[10px] text-slate-300 bg-slate-950/70 px-2 py-1 rounded border border-slate-800">
                        {source.lastStatusMessage}
                        {source.lastCollectionDate ? ` · ${new Date(source.lastCollectionDate).toLocaleDateString('fr-FR')}` : ''}
                      </div>
                    )}

                    {/* Keywords */}
                    {source.keywords && source.keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {source.keywords.slice(0, 6).map((kw) => (
                          <span
                            key={kw}
                            className="px-1.5 py-0.5 rounded text-[10px] bg-teal-500/10 text-teal-300 border border-teal-500/20"
                          >
                            #{kw}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Sectors */}
                    <div className="flex flex-wrap gap-1">
                      {source.sectors.map((sec) => (
                        <span
                          key={sec}
                          className="px-2 py-0.5 rounded text-[10px] bg-slate-900 text-slate-300 border border-slate-800"
                        >
                          {sec.split(',')[0]}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-700/60 flex items-center justify-between text-xs text-slate-400">
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <span>{source.frequency}</span>
                      <span className="text-[10px] font-mono text-slate-500">({source.extractedCount})</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleRunEconomicWatch({ force: true, sourceIds: [source.id] })}
                        disabled={busyAction !== null}
                        className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-700 text-teal-300 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3 h-3 ${busyAction === `src-${source.id}` ? 'animate-spin' : ''}`} />
                        Collecter
                      </button>
                      <button
                        onClick={() => deleteSource(source.id)}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-950/40"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Tab 2: Signals & Cross-pillar feeding */}
          {activeSubTab === 'signals' && (
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-3">
              {!watchState?.recentSignals.length ? (
                <p className="text-xs text-slate-400 italic">
                  Aucun signal encore collecté. Cliquez sur « Actualiser (Mode Éco) » pour moissonner vos flux RSS/HTML et alimenter les autres socles.
                </p>
              ) : (
                watchState.recentSignals.map((sig) => (
                  <div key={sig.id} className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-300 text-[10px] font-bold">
                          {sig.category}
                        </span>
                        <span className="text-slate-400 text-[11px]">{sig.sourceName} · {sig.publishedAt}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        {sig.propagatedToNews && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            → Actualités &amp; Veille
                          </span>
                        )}
                        {sig.propagatedToDossiersCount > 0 && (
                          <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                            → {sig.propagatedToDossiersCount} dossier(s) Chaîne de Valeur
                          </span>
                        )}
                      </div>
                    </div>

                    <a
                      href={sig.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-white hover:text-teal-300 block"
                    >
                      {sig.title}
                    </a>
                    <p className="text-slate-300 text-[11px]">{sig.summary}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {sig.matchedKeywords.map((kw) => (
                        <span key={kw} className="px-1.5 py-0.5 rounded bg-slate-900 text-teal-300 text-[10px]">
                          #{kw}
                        </span>
                      ))}
                      {sig.monetaryMentions.map((m) => (
                        <span key={m} className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-mono">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 3: Keywords & Discovered Sources */}
          {activeSubTab === 'keywords' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-white flex items-center gap-2">
                    <Tag className="w-4 h-4 text-teal-400" />
                    Mots-clés surveillés &amp; détectés ({watchState?.activeKeywords.length || 0})
                  </h3>
                </div>
                <form onSubmit={handleAddKeyword} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Ajouter un mot-clé (ex: carnet ATA, JCC, résidence Sfax)..."
                    value={newKeywordInput}
                    onChange={(e) => setNewKeywordInput(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold"
                  >
                    Ajouter
                  </button>
                </form>

                <div className="space-y-1.5 max-h-80 overflow-y-auto">
                  {(watchState?.activeKeywords || []).map((kw) => (
                    <div
                      key={kw.id}
                      className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-white">#{kw.keyword}</span>
                        <span className="ml-2 text-[10px] text-slate-400">({kw.origin})</span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-teal-300 font-mono text-[10px]">
                        {kw.hitCount} détection(s)
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-3">
                <h3 className="font-bold text-white flex items-center gap-2">
                  <Hash className="w-4 h-4 text-cyan-400" />
                  Sources web détectées dans les interactions ({watchState?.discoveredSourcesQueue.length || 0})
                </h3>
                {!watchState?.discoveredSourcesQueue.length ? (
                  <p className="text-slate-400 italic">
                    Cliquez sur « Scanner interactions » pour détecter les URLs mentionnées dans les chats admin, fiches d&apos;acteurs et dossiers.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {watchState.discoveredSourcesQueue.map((cand) => (
                      <div key={cand.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{cand.domain}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 text-cyan-300">
                            {cand.detectedFrom} · {cand.status}
                          </span>
                        </div>
                        <a
                          href={cand.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-teal-400 hover:underline block truncate"
                        >
                          {cand.url}
                        </a>
                        <p className="text-[11px] text-slate-400 line-clamp-2">{cand.contextSnippet}</p>
                        {cand.status === 'pending' && (
                          <button
                            onClick={() => handlePromoteCandidate(cand.id)}
                            disabled={busyAction !== null}
                            className="px-3 py-1 bg-teal-600 hover:bg-teal-500 text-white rounded text-[11px] font-bold"
                          >
                            Ajouter à la base de sources
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 4: Scheduler & Runs */}
          {activeSubTab === 'scheduler' && (
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-700">
                <div>
                  <div className="font-bold text-white">Planificateur hebdomadaire économique</div>
                  <div className="text-slate-400">
                    Prochaine exécution automatique :{' '}
                    {watchState?.nextScheduledRunAt
                      ? new Date(watchState.nextScheduledRunAt).toLocaleString('fr-FR')
                      : 'Non planifiée'}
                  </div>
                </div>
                <span className="px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                  Coût total LLM : 0 token
                </span>
              </div>

              {!watchState?.runs.length ? (
                <p className="text-slate-400 italic">Aucune exécution enregistrée pour le moment.</p>
              ) : (
                <div className="space-y-2">
                  {watchState.runs.map((r) => (
                    <div key={r.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-teal-300">
                          [{r.trigger}] {new Date(r.completedAt).toLocaleString('fr-FR')}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {r.llmTokensUsed} tokens · {r.sourcesSucceeded}/{r.sourcesChecked} OK · {r.sourcesSkippedUnchanged} cache
                        </span>
                      </div>
                      <p className="text-slate-200">{r.summary}</p>
                      {r.sourcesFailed.length > 0 && (
                        <div className="text-[11px] text-amber-300">
                          Injoignables ({r.sourcesFailed.length}) : {r.sourcesFailed.map((f) => `${f.name} (${f.reason})`).join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Modal Add Source */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Radio className="w-4 h-4 text-teal-400" />
                Enregistrer une nouvelle source de données
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleCreateSource} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Nom de la source *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Portail du Patrimoine AMVPPC"
                  value={newSource.name}
                  onChange={(e) => setNewSource({ ...newSource, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">URL complète (avec https://) *</label>
                <input
                  type="url"
                  required
                  placeholder="https://culture.gov.tn"
                  value={newSource.url}
                  onChange={(e) => setNewSource({ ...newSource, url: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Type de source</label>
                  <select
                    value={newSource.sourceType}
                    onChange={(e) => setNewSource({ ...newSource, sourceType: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                  >
                    <option value="Portail institutionnel">Portail institutionnel</option>
                    <option value="Média spécialisé">Média spécialisé</option>
                    <option value="Annuaire / Répertoire">Annuaire / Répertoire</option>
                    <option value="Flux RSS">Flux RSS</option>
                    <option value="Plateforme événementielle">Plateforme événementielle</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Fréquence de veille</label>
                  <select
                    value={newSource.frequency}
                    onChange={(e) => setNewSource({ ...newSource, frequency: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                  >
                    <option value="Quotidien">Quotidien</option>
                    <option value="Hebdomadaire">Hebdomadaire</option>
                    <option value="Mensuel">Mensuel</option>
                    <option value="Ponctuel">Ponctuel</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Filière principale ciblée</label>
                <select
                  value={(newSource.sectors && newSource.sectors[0]) || ICC_SECTORS[0].name}
                  onChange={(e) => setNewSource({ ...newSource, sectors: [e.target.value as ICCSector] })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                >
                  {ICC_SECTORS.map((s) => (
                    <option key={s.name} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Précisions sur les informations à extraire..."
                  value={newSource.notes}
                  onChange={(e) => setNewSource({ ...newSource, notes: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold shadow"
                >
                  Enregistrer la source
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
