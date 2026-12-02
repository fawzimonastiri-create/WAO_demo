import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ICC_SECTORS } from '../../models/constants';
import { ValueChainDossier } from '../../models/valueChainTypes';
import {
  AgentStatusResponse,
  FinancialAggregateRow,
  ValueChainAgentService,
} from '../../services/valueChainAgentService';
import { DossierTemplateView } from './DossierTemplateView';
import { EvidenceBadge } from './EvidenceBadge';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Database,
  Download,
  FileText,
  FileUp,
  Globe,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';

export const ValueChainAgentWorkspace: React.FC = () => {
  const {
    filteredActors,
    relationships,
    fundingMechanisms,
    projectsEvents,
    infrastructures,
    sources,
    adminJwtToken,
  } = useApp();

  const [status, setStatus] = useState<AgentStatusResponse | null>(null);
  const [dossiers, setDossiers] = useState<ValueChainDossier[]>([]);
  const [activeDossier, setActiveDossier] = useState<ValueChainDossier | null>(null);
  const [financialAggregates, setFinancialAggregates] = useState<FinancialAggregateRow[]>([]);
  const [workspaceMode, setWorkspaceMode] = useState<'chat' | 'template'>('chat');

  const [loadingInit, setLoadingInit] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);

  // Création d'un nouveau dossier
  const [showNewForm, setShowNewForm] = useState(false);
  const [newFiliere, setNewFiliere] = useState<string>(ICC_SECTORS[0].name);
  const [newTerritoire, setNewTerritoire] = useState('Tunisie');
  const [newPeriode, setNewPeriode] = useState(String(new Date().getFullYear()));

  // Paramètres collecte Internet
  const [selectedModel, setSelectedModel] = useState<'gemini-4-hydrogen' | 'gemini-4-argon' | 'gemini-4-carbon'>(
    'gemini-4-hydrogen'
  );
  const [webQueriesText, setWebQueriesText] = useState('');
  const [targetUrlsText, setTargetUrlsText] = useState('');

  // Ingestion documentaire
  const [showDocModal, setShowDocModal] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docRef, setDocRef] = useState('');
  const [docContent, setDocContent] = useState('');

  // Chat Admin
  const [chatInput, setChatInput] = useState('');
  const [allowWebLookupInChat, setAllowWebLookupInChat] = useState(true);

  const loadWorkspace = useCallback(async () => {
    setLoadingInit(true);
    setErrorBanner(null);
    try {
      const [st, list] = await Promise.all([
        ValueChainAgentService.getStatus(adminJwtToken),
        ValueChainAgentService.listDossiers(adminJwtToken),
      ]);
      setStatus(st);
      setDossiers(list);
      if (list.length > 0) {
        const detail = await ValueChainAgentService.getDossier(list[0].id, adminJwtToken);
        setActiveDossier(detail.dossier);
        setFinancialAggregates(detail.financialAggregates);
      } else {
        setActiveDossier(null);
        setFinancialAggregates([]);
      }
    } catch (err: any) {
      setErrorBanner(err.message || 'Impossible de contacter le backend de l’agent.');
    } finally {
      setLoadingInit(false);
    }
  }, [adminJwtToken]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const selectDossier = async (id: string) => {
    setBusyAction('select');
    setErrorBanner(null);
    try {
      const detail = await ValueChainAgentService.getDossier(id, adminJwtToken);
      setActiveDossier(detail.dossier);
      setFinancialAggregates(detail.financialAggregates);
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const refreshDossierAggregates = async (updated: ValueChainDossier) => {
    setActiveDossier(updated);
    setDossiers((prev) => {
      const exists = prev.some((d) => d.id === updated.id);
      return exists ? prev.map((d) => (d.id === updated.id ? updated : d)) : [updated, ...prev];
    });
    try {
      const detail = await ValueChainAgentService.getDossier(updated.id, adminJwtToken);
      setFinancialAggregates(detail.financialAggregates);
    } catch {
      // ignore non-critical refresh
    }
  };

  const handleCreateDossier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFiliere.trim()) return;
    setBusyAction('create');
    setErrorBanner(null);
    try {
      const created = await ValueChainAgentService.createDossier(
        {
          filiere: newFiliere.trim(),
          territoire: newTerritoire.trim() || 'Tunisie',
          periodeReference: newPeriode.trim() || String(new Date().getFullYear()),
        },
        adminJwtToken
      );
      await refreshDossierAggregates(created);
      setShowNewForm(false);
      setInfoBanner(`Dossier « ${created.title} » créé.`);
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteDossier = async (id: string) => {
    setBusyAction('delete');
    setErrorBanner(null);
    try {
      await ValueChainAgentService.deleteDossier(id, adminJwtToken);
      const remaining = dossiers.filter((d) => d.id !== id);
      setDossiers(remaining);
      if (activeDossier?.id === id) {
        if (remaining.length > 0) {
          await selectDossier(remaining[0].id);
        } else {
          setActiveDossier(null);
          setFinancialAggregates([]);
        }
      }
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeedFromObservatory = async () => {
    if (!activeDossier) return;
    setBusyAction('seed');
    setErrorBanner(null);
    try {
      const res = await ValueChainAgentService.seedFromObservatory(
        activeDossier.id,
        {
          actors: filteredActors,
          relationships,
          fundingMechanisms,
          projectsEvents,
          infrastructures,
          webSources: sources,
        },
        adminJwtToken
      );
      await refreshDossierAggregates(res.dossier);
      setInfoBanner(
        `Import Observatoire terminé : ${res.addedCounts.actors || 0} acteur(s), ${res.addedCounts.relationships || 0} relation(s), ${res.addedCounts.fundingMechanisms || 0} dispositif(s).`
      );
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnrichFromStrategy = async () => {
    if (!activeDossier) return;
    setBusyAction('strategy');
    setErrorBanner(null);
    try {
      const res = await ValueChainAgentService.enrichFromStrategy(activeDossier.id, adminJwtToken);
      await refreshDossierAggregates(res.dossier);
      setInfoBanner(
        res.matchedOfficialSectors.length > 0
          ? `Assise nationale Tfanen/MAC liée (${res.matchedOfficialSectors.join(', ')}).`
          : 'Référence stratégique nationale ajoutée au dossier.'
      );
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunWebCollection = async (overrideQueries?: string[]) => {
    if (!activeDossier) return;
    setBusyAction('web');
    setErrorBanner(null);
    setInfoBanner(null);
    try {
      const queries =
        overrideQueries ||
        webQueriesText
          .split('\n')
          .map((q) => q.trim())
          .filter(Boolean);
      const targetUrls = targetUrlsText
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean);

      const res = await ValueChainAgentService.collectFromInternet(
        activeDossier.id,
        {
          queries: queries.length > 0 ? queries : undefined,
          targetUrls: targetUrls.length > 0 ? targetUrls : undefined,
          model: selectedModel,
        },
        adminJwtToken
      );
      await refreshDossierAggregates(res.dossier);
      setInfoBanner(res.run.summary);
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleIngestDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDossier || !docTitle.trim() || !docContent.trim()) return;
    setBusyAction('doc');
    setErrorBanner(null);
    try {
      const res = await ValueChainAgentService.ingestDocument(
        activeDossier.id,
        {
          title: docTitle.trim(),
          sourceReference: docRef.trim() || undefined,
          content: docContent.trim(),
          model: selectedModel,
        },
        adminJwtToken
      );
      await refreshDossierAggregates(res.dossier);
      setShowDocModal(false);
      setDocTitle('');
      setDocRef('');
      setDocContent('');
      setInfoBanner(`Document analysé et intégré (${res.summary.length} mise(s) à jour).`);
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocTitle(file.name);
    setDocRef(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setDocContent(String(reader.result || ''));
    };
    reader.readAsText(file);
  };

  const handleSendChat = async (customText?: string) => {
    if (!activeDossier) return;
    const text = (customText ?? chatInput).trim();
    if (!text) return;
    setBusyAction('chat');
    setErrorBanner(null);
    if (!customText) setChatInput('');
    try {
      const res = await ValueChainAgentService.sendAdminChat(
        activeDossier.id,
        {
          message: text,
          allowWebLookup: allowWebLookupInChat,
          model: selectedModel,
        },
        adminJwtToken
      );
      await refreshDossierAggregates(res.dossier);
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSynthesize = async () => {
    if (!activeDossier) return;
    setBusyAction('synth');
    setErrorBanner(null);
    try {
      const res = await ValueChainAgentService.synthesize(activeDossier.id, selectedModel, adminJwtToken);
      await refreshDossierAggregates(res.dossier);
      setInfoBanner('Synthèse stratégique (Parties 5.3, 7, 8 et 9) mise à jour.');
    } catch (err: any) {
      setErrorBanner(err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportMarkdown = async () => {
    if (!activeDossier) return;
    try {
      const md = await ValueChainAgentService.exportMarkdown(activeDossier.id, adminJwtToken);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `analyse_icc_${activeDossier.id}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setErrorBanner(err.message);
    }
  };

  const handleExportJson = () => {
    if (!activeDossier) return;
    const blob = new Blob([JSON.stringify(activeDossier, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dossier_icc_${activeDossier.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const matchingWebSources = useMemo(() => {
    if (!activeDossier) return [];
    const filiereLower = activeDossier.partie1.identification.filiereEtudiee.toLowerCase();
    return sources.filter((s) =>
      s.sectors.some((sec) => filiereLower.includes(sec.toLowerCase()) || sec.toLowerCase().includes(filiereLower))
    );
  }, [activeDossier, sources]);

  if (loadingInit) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 flex items-center justify-center gap-3 text-slate-300 text-xs">
        <Loader2 className="w-5 h-5 animate-spin text-teal-400" />
        Initialisation de l&apos;Agent d&apos;Analyse Chaîne de Valeur &amp; Synergies...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Status & Dossier Bar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400">Dossier :</span>
            <select
              value={activeDossier?.id || ''}
              onChange={(e) => selectDossier(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-teal-500"
            >
              {dossiers.length === 0 && <option value="">Aucun dossier</option>}
              {dossiers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.completenessScore}%)
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setShowNewForm(!showNewForm)}
            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau dossier
          </button>

          {activeDossier && (
            <button
              onClick={() => handleDeleteDossier(activeDossier.id)}
              disabled={busyAction !== null}
              className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg border border-slate-800"
              title="Supprimer ce dossier"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${
              status?.geminiConfigured
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/40 text-amber-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {status?.geminiConfigured ? 'Gemini API + Google Search actifs' : 'Mode hors-ligne (GEMINI_API_KEY requise)'}
          </span>

          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value as any)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-slate-200"
            title="Modèle Gemini utilisé par l'agent"
          >
            <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (rapide)</option>
            <option value="gemini-4-argon">Gemini 4 Argon (recherche)</option>
            <option value="gemini-4-carbon">Gemini 4 Carbon (synthèse)</option>
          </select>
        </div>
      </div>

      {/* Create Dossier Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateDossier}
          className="bg-slate-900 border border-teal-500/40 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-xs"
        >
          <div className="md:col-span-2">
            <label className="block text-slate-300 font-semibold mb-1">Filière ICC étudiée</label>
            <input
              list="icc-filieres-list"
              value={newFiliere}
              onChange={(e) => setNewFiliere(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
              placeholder="Ex: Jeux vidéo, e-Sport & XR"
              required
            />
            <datalist id="icc-filieres-list">
              {ICC_SECTORS.map((s) => (
                <option key={s.name} value={s.name} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Territoire</label>
            <input
              value={newTerritoire}
              onChange={(e) => setNewTerritoire(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <label className="block text-slate-300 font-semibold mb-1">Période</label>
              <input
                value={newPeriode}
                onChange={(e) => setNewPeriode(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction !== null}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold"
            >
              Créer
            </button>
          </div>
        </form>
      )}

      {/* Alerts */}
      {errorBanner && (
        <div className="bg-rose-950/60 border border-rose-500/40 text-rose-200 px-4 py-2.5 rounded-xl text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            {errorBanner}
          </span>
          <button onClick={() => setErrorBanner(null)} className="text-rose-300 hover:text-white">✕</button>
        </div>
      )}
      {infoBanner && (
        <div className="bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 px-4 py-2.5 rounded-xl text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            {infoBanner}
          </span>
          <button onClick={() => setInfoBanner(null)} className="text-emerald-300 hover:text-white">✕</button>
        </div>
      )}

      {/* Empty State */}
      {!activeDossier ? (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <Bot className="w-10 h-10 text-teal-400 mx-auto" />
          <h3 className="text-base font-bold text-white">Aucun dossier d&apos;analyse de chaîne de valeur</h3>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Créez votre premier dossier pour automatiser la collecte sur Internet et dialoguer avec l&apos;agent afin de remplir les 9 parties du référentiel ICC.
          </p>
          <button
            onClick={() => setShowNewForm(true)}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Créer un dossier d&apos;analyse
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left Column: Automation & Gaps */}
          <div className="xl:col-span-4 space-y-4">
            {/* Completeness & Quick Actions */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Complétude du template (9 parties)</span>
                <span className="text-sm font-black text-teal-400">{activeDossier.completenessScore}%</span>
              </div>
              <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-teal-500 to-cyan-400 transition-all"
                  style={{ width: `${activeDossier.completenessScore}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <button
                  onClick={handleSeedFromObservatory}
                  disabled={busyAction !== null}
                  className="px-2.5 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 font-semibold flex items-center justify-center gap-1.5"
                >
                  <Database className="w-3.5 h-3.5 text-teal-400" />
                  Importer Observatoire
                </button>
                <button
                  onClick={handleEnrichFromStrategy}
                  disabled={busyAction !== null}
                  className="px-2.5 py-2 bg-slate-950 hover:bg-slate-800 border border-teal-500/40 rounded-xl text-teal-200 font-semibold flex items-center justify-center gap-1.5"
                  title="Injecter les données officielles de l'étude Tfanen / MAC pour cette filière"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                  Lier Étude Tfanen
                </button>
                <button
                  onClick={() => setShowDocModal(!showDocModal)}
                  disabled={busyAction !== null}
                  className="px-2.5 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 font-semibold flex items-center justify-center gap-1.5"
                >
                  <FileUp className="w-3.5 h-3.5 text-cyan-400" />
                  Ajouter document
                </button>
                <button
                  onClick={handleSynthesize}
                  disabled={busyAction !== null}
                  className="px-2.5 py-2 bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/40 rounded-xl text-violet-200 font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Synthétiser (7–9)
                </button>
                <div className="col-span-2 flex gap-1.5">
                  <button
                    onClick={handleExportMarkdown}
                    className="flex-1 px-2 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 font-semibold flex items-center justify-center gap-1"
                    title="Exporter en Markdown (9 parties)"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    Exporter .MD
                  </button>
                  <button
                    onClick={handleExportJson}
                    className="flex-1 px-2 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 font-semibold flex items-center justify-center gap-1"
                    title="Exporter en JSON"
                  >
                    Exporter .JSON
                  </button>
                </div>
              </div>
            </div>

            {/* Automated Web Collection Panel */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-white flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-teal-400" />
                  Collecte Internet Automatisée
                </h3>
                <span className="text-[10px] text-slate-400">{activeDossier.collectionRuns.length} run(s)</span>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Requêtes Google Search (1 par ligne — laisser vide pour cibler automatiquement les lacunes)
                </label>
                <textarea
                  rows={2}
                  value={webQueriesText}
                  onChange={(e) => setWebQueriesText(e.target.value)}
                  placeholder={`Ex: "${activeDossier.partie1.identification.filiereEtudiee}" ${activeDossier.partie1.identification.territoire} subventions acteurs`}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-[11px] text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-slate-400">URLs cibles à extraire (optionnel)</label>
                  {matchingWebSources.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setTargetUrlsText(matchingWebSources.map((s) => s.url).join('\n'))
                      }
                      className="text-[10px] text-teal-400 hover:underline"
                    >
                      Charger {matchingWebSources.length} source(s) Observatoire
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={targetUrlsText}
                  onChange={(e) => setTargetUrlsText(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-[11px] text-white font-mono"
                />
              </div>

              <button
                onClick={() => handleRunWebCollection()}
                disabled={busyAction !== null}
                className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white rounded-xl font-bold flex items-center justify-center gap-2 transition-colors"
              >
                {busyAction === 'web' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Collecte &amp; extraction en cours...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    Lancer la collecte Internet
                  </>
                )}
              </button>

              {activeDossier.collectionRuns.length > 0 && (
                <div className="pt-2 border-t border-slate-800 space-y-1.5 max-h-36 overflow-y-auto">
                  {activeDossier.collectionRuns.slice(0, 3).map((r) => (
                    <div key={r.id} className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-[10px] space-y-0.5">
                      <div className="flex items-center justify-between text-slate-300 font-semibold">
                        <span>{r.engine}</span>
                        <span>{r.itemsExtracted} extrait(s) • {r.urlsSucceeded.length} URL(s)</span>
                      </div>
                      <p className="text-slate-400 line-clamp-2">{r.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Gaps / Questions prioritaires */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2.5 text-xs">
              <h3 className="font-bold text-white flex items-center justify-between">
                <span>Maillons &amp; données manquantes</span>
                <span className="text-[10px] text-amber-300">{activeDossier.gaps.length}</span>
              </h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {activeDossier.gaps.slice(0, 6).map((gap) => (
                  <div key={gap.id} className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-teal-400">{gap.section}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                        {gap.priority}
                      </span>
                    </div>
                    <div className="font-semibold text-slate-200 text-[11px]">{gap.title}</div>
                    <div className="flex gap-1.5 pt-1">
                      <button
                        onClick={() => {
                          setWorkspaceMode('chat');
                          setChatInput(gap.adminQuestion);
                        }}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[10px]"
                      >
                        Répondre en chat
                      </button>
                      {gap.suggestedWebQuery && (
                        <button
                          onClick={() => handleRunWebCollection([gap.suggestedWebQuery])}
                          disabled={busyAction !== null}
                          className="px-2 py-1 bg-teal-600/20 hover:bg-teal-600/30 text-teal-300 rounded text-[10px]"
                        >
                          Chercher sur le web
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Admin Chat OR 9-Part Template View */}
          <div className="xl:col-span-8 space-y-3">
            <div className="flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded-xl p-1.5">
              <div className="flex gap-1.5">
                <button
                  onClick={() => setWorkspaceMode('chat')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                    workspaceMode === 'chat' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Chat Admin Interactif ({activeDossier.chatHistory.length})
                </button>
                <button
                  onClick={() => setWorkspaceMode('template')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                    workspaceMode === 'template' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Analyse structurée (9 parties)
                </button>
              </div>
              <div className="hidden sm:flex items-center gap-3 pr-2 text-[11px] text-slate-400">
                <span>{activeDossier.partie3.fichesActeurs.length} acteurs</span>
                <span>{activeDossier.partie4.matriceInteractions.length} interactions</span>
                <span>{activeDossier.partie5.matriceFluxFinanciers.length} flux</span>
                <span>{activeDossier.partie6.fichesSynergies.length} synergies</span>
              </div>
            </div>

            {showDocModal && (
              <form
                onSubmit={handleIngestDocument}
                className="bg-slate-900 border border-cyan-500/40 rounded-2xl p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">Ingérer un document source (rapport, note, CSV/texte)</span>
                  <button type="button" onClick={() => setShowDocModal(false)} className="text-slate-400 hover:text-white">✕</button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Titre du document *"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Référence / page / auteur (optionnel)"
                    value={docRef}
                    onChange={(e) => setDocRef(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <input
                  type="file"
                  accept=".txt,.md,.csv,.json"
                  onChange={handleFileUpload}
                  className="text-[11px] text-slate-300"
                />
                <textarea
                  rows={4}
                  required
                  placeholder="Collez ici le texte du document à analyser..."
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-bold flex items-center gap-1.5"
                  >
                    {busyAction === 'doc' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
                    Analyser &amp; extraire vers le template
                  </button>
                </div>
              </form>
            )}

            {workspaceMode === 'chat' ? (
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl h-[620px] flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {activeDossier.chatHistory.map((m) => (
                    <div
                      key={m.id}
                      className={`flex gap-3 max-w-3xl ${m.sender === 'admin' ? 'ml-auto flex-row-reverse' : ''}`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${
                          m.sender === 'admin'
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-950 text-teal-400 border border-slate-700'
                        }`}
                      >
                        {m.sender === 'admin' ? 'ADM' : <Bot className="w-4 h-4" />}
                      </div>

                      <div
                        className={`p-3.5 rounded-2xl text-xs space-y-2 leading-relaxed ${
                          m.sender === 'admin'
                            ? 'bg-teal-950/70 border border-teal-500/40 text-teal-100'
                            : 'bg-slate-950 border border-slate-800 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-500">
                            {new Date(m.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {m.evidenceStatus && <EvidenceBadge status={m.evidenceStatus} />}
                        </div>

                        <p className="whitespace-pre-line">{m.text}</p>

                        {m.appliedUpdatesSummary && m.appliedUpdatesSummary.length > 0 && (
                          <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-lg p-2 text-[11px] text-emerald-200">
                            <strong>Mises à jour intégrées :</strong> {m.appliedUpdatesSummary.join(' · ')}
                          </div>
                        )}

                        {m.sources && m.sources.length > 0 && (
                          <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800 flex flex-wrap gap-2">
                            <span className="font-semibold text-slate-300">Sources :</span>
                            {m.sources.map((s, idx) =>
                              s.startsWith('http') ? (
                                <a
                                  key={idx}
                                  href={s}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-teal-400 hover:underline truncate max-w-xs"
                                >
                                  [{idx + 1}] {s}
                                </a>
                              ) : (
                                <span key={idx}>{s}</span>
                              )
                            )}
                          </div>
                        )}

                        {m.suggestedQuestions && m.suggestedQuestions.length > 0 && (
                          <div className="pt-1 flex flex-wrap gap-1.5">
                            {m.suggestedQuestions.map((q, idx) => (
                              <button
                                key={idx}
                                onClick={() => setChatInput(q)}
                                className="text-left px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-[10px] text-teal-300"
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Chat Input */}
                <div className="p-3 bg-slate-950 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowWebLookupInChat}
                        onChange={(e) => setAllowWebLookupInChat(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 text-teal-500"
                      />
                      <span>Activer la vérification Google Search en direct pendant l&apos;échange</span>
                    </label>
                    <button
                      onClick={() => selectDossier(activeDossier.id)}
                      className="text-slate-400 hover:text-white flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Actualiser
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <textarea
                      rows={2}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendChat();
                        }
                      }}
                      placeholder="Apportez des faits terrain, répondez aux questions de l'agent, ou demandez une recherche web ciblée..."
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-500 resize-none"
                    />
                    <button
                      onClick={() => handleSendChat()}
                      disabled={busyAction !== null || !chatInput.trim()}
                      className="px-4 py-3 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white rounded-xl font-bold flex items-center gap-1.5"
                    >
                      {busyAction === 'chat' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <DossierTemplateView dossier={activeDossier} financialAggregates={financialAggregates} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
