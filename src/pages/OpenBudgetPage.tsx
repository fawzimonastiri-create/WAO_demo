import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Landmark,
  RefreshCw,
  Upload,
  ExternalLink,
  Share2,
  FileText,
  BarChart3,
  Table2,
  Target,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Trash2,
  PlusCircle,
  MapPin,
  Search,
} from 'lucide-react';
import { EChartWrapper } from '../components/EChartWrapper';
import {
  OpenBudgetExpenseType,
  OpenBudgetGboProgram,
  OpenBudgetRatios,
  OpenBudgetStoreState,
} from '../models/openBudgetTypes';
import {
  addVerifiedOpenBudgetRecord,
  deleteOpenBudgetRecord,
  deletePapRapIndicator,
  fetchOpenBudgetState,
  propagateOpenBudgetToPillars,
  syncOfficialOpenBudget,
  uploadOpenBudgetFile,
} from '../services/openBudgetService';

type SubTab = 'overview' | 'records' | 'pap_rap' | 'audit';

function formatTnd(val: number | null | undefined, compact = false): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/D';
  if (compact) {
    if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)} Md TND`;
    if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(2)} M TND`;
    if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(1)} k TND`;
  }
  return `${new Intl.NumberFormat('fr-TN', { maximumFractionDigits: 0 }).format(val)} TND`;
}

function formatPct(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/D';
  return `${val.toFixed(2)} %`;
}

export const OpenBudgetPage: React.FC = () => {
  const [state, setState] = useState<OpenBudgetStoreState | null>(null);
  const [years, setYears] = useState<number[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [ratiosByYear, setRatiosByYear] = useState<Record<string, OpenBudgetRatios>>({});
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [propagating, setPropagating] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Filters for records table
  const [searchTerm, setSearchTerm] = useState('');
  const [programFilter, setProgramFilter] = useState<string>('all');
  const [expenseFilter, setExpenseFilter] = useState<string>('all');

  // Manual verified entry forms
  const [entryMode, setEntryMode] = useState<'budget' | 'pap_rap'>('pap_rap');
  const [formYear, setFormYear] = useState<number>(2024);
  const [formProgram, setFormProgram] = useState<OpenBudgetGboProgram>('Arts, Lettres et Industries Créatives');
  const [formSubProgram, setFormSubProgram] = useState('');
  const [formTypeDepense, setFormTypeDepense] = useState<OpenBudgetExpenseType>('Intervention / Subvention');
  const [formVote, setFormVote] = useState('');
  const [formPaye, setFormPaye] = useState('');
  const [formSourceUrl, setFormSourceUrl] = useState('https://www.finances.gov.tn/fr/pap_rap');
  const [formPageRef, setFormPageRef] = useState('');
  const [formIndicator, setFormIndicator] = useState('');
  const [formUnit, setFormUnit] = useState('Projets soutenus');
  const [formCible, setFormCible] = useState('');
  const [formRealisation, setFormRealisation] = useState('');
  const [submittingEntry, setSubmittingEntry] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const applyResponse = (data: {
    state: OpenBudgetStoreState;
    years: number[];
    latestYear: number | null;
    ratiosByYear: Record<string, OpenBudgetRatios>;
  }) => {
    setState(data.state);
    setYears(data.years);
    setRatiosByYear(data.ratiosByYear);
    setSelectedYear((prev) => {
      if (prev && data.years.includes(prev)) return prev;
      return data.latestYear ?? data.years[0] ?? null;
    });
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await fetchOpenBudgetState();
        applyResponse(res);
      } catch (err) {
        setBanner({
          type: 'error',
          message: err instanceof Error ? err.message : 'Erreur chargement Open Budget',
        });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleLiveSync = async () => {
    setSyncing(true);
    setBanner({
      type: 'info',
      message:
        'Collecte en cours sur openbudget.finances.gov.tn et finances.gov.tn (retries exponentiels + indexation fascicules PDF)...',
    });
    try {
      const res = await syncOfficialOpenBudget([2022, 2023, 2024, 2025, 2026]);
      applyResponse(res);
      setBanner({
        type: res.run.status === 'failed' ? 'error' : 'success',
        message: res.run.summary,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Échec collecte officielle Open Budget',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const contentBase64 = btoa(binary);
      const res = await uploadOpenBudgetFile({
        fileName: file.name,
        contentBase64,
        fallbackYear: selectedYear || 2025,
      });
      applyResponse(res);
      setBanner({
        type: res.recordsAdded + res.indicatorsAdded > 0 ? 'success' : 'error',
        message: res.run.summary,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erreur import fichier budgétaire',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePropagate = async () => {
    setPropagating(true);
    try {
      const out = await propagateOpenBudgetToPillars(selectedYear || undefined);
      setBanner({
        type: 'success',
        message: `Propagation réussie : ${out.webWatchSourcesSynced} source(s) ajoutée(s) à Sources Web, ${out.valueChainDossiersUpdated} dossier(s) Chaîne de Valeur enrichi(s) (${out.yearsSynced.join(', ') || 'aucun exercice'}).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erreur propagation inter-socles',
      });
    } finally {
      setPropagating(false);
    }
  };

  const handleSubmitVerifiedEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingEntry(true);
    try {
      if (entryMode === 'pap_rap') {
        const res = await addVerifiedOpenBudgetRecord({
          kind: 'pap_rap',
          annee: formYear,
          programme: formProgram,
          indicateur: formIndicator,
          unite: formUnit,
          cible_pap: formCible === '' ? null : Number(formCible),
          realisation_rap: formRealisation === '' ? null : Number(formRealisation),
          source_url: formSourceUrl,
          source_page_or_section: formPageRef,
        });
        setState(res.state);
        setRatiosByYear(res.ratiosByYear);
        setFormIndicator('');
        setFormCible('');
        setFormRealisation('');
        setBanner({
          type: 'success',
          message: 'Indicateur PAP/RAP vérifié enregistré avec traçabilité documentaire.',
        });
      } else {
        const res = await addVerifiedOpenBudgetRecord({
          kind: 'budget',
          annee: formYear,
          programme: formProgram,
          sous_programme_ou_activite: formSubProgram,
          type_depense: formTypeDepense,
          montant_vote_tnd: formVote === '' ? null : Number(formVote),
          montant_paye_tnd: formPaye === '' ? null : Number(formPaye),
          source_url: formSourceUrl,
          source_page_or_section: formPageRef,
        });
        setState(res.state);
        setRatiosByYear(res.ratiosByYear);
        setFormSubProgram('');
        setFormVote('');
        setFormPaye('');
        setBanner({
          type: 'success',
          message: 'Ligne budgétaire vérifiée enregistrée.',
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erreur validation entrée',
      });
    } finally {
      setSubmittingEntry(false);
    }
  };

  const currentRatios: OpenBudgetRatios | null =
    selectedYear && ratiosByYear[String(selectedYear)]
      ? ratiosByYear[String(selectedYear)]
      : null;

  const filteredRecords = useMemo(() => {
    if (!state) return [];
    const q = searchTerm.trim().toLowerCase();
    return state.records.filter((r) => {
      if (selectedYear && r.annee !== selectedYear) return false;
      if (programFilter !== 'all' && r.programme_gbo_canonique !== programFilter) return false;
      if (expenseFilter !== 'all' && r.type_depense !== expenseFilter) return false;
      if (q) {
        const hay = `${r.programme} ${r.programme_raw} ${r.sous_programme_ou_activite} ${r.unite_operationnelle || ''} ${r.gouvernorat || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state, selectedYear, programFilter, expenseFilter, searchTerm]);

  const gboBarChartOption = useMemo(() => {
    if (!currentRatios || currentRatios.par_programme_gbo.length === 0) return null;
    const programs = currentRatios.par_programme_gbo.map((p) =>
      p.programme.replace(' et ', ' &\n')
    );
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: {
        top: 0,
        right: 8,
        data: ['Crédits votés / ouverts (M TND)', 'Crédits payés (M TND)'],
        textStyle: { color: '#cbd5e1', fontSize: 11 },
      },
      grid: { left: 56, right: 20, top: 46, bottom: 72 },
      xAxis: {
        type: 'category',
        data: programs,
        axisLabel: {
          color: '#94a3b8',
          fontSize: 11,
          interval: 0,
          width: 115,
          overflow: 'break',
        },
      },
      yAxis: {
        type: 'value',
        name: 'Millions TND',
        nameTextStyle: { color: '#94a3b8' },
        axisLabel: { color: '#94a3b8' },
        splitLine: { lineStyle: { color: 'rgba(51,65,85,0.4)' } },
      },
      series: [
        {
          name: 'Crédits votés / ouverts (M TND)',
          type: 'bar',
          data: currentRatios.par_programme_gbo.map((p) => Number((p.vote_tnd / 1_000_000).toFixed(2))),
          itemStyle: { color: '#14b8a6', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Crédits payés (M TND)',
          type: 'bar',
          data: currentRatios.par_programme_gbo.map((p) => Number((p.paye_tnd / 1_000_000).toFixed(2))),
          itemStyle: { color: '#f59e0b', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [currentRatios]);

  const structurePieOption = useMemo(() => {
    if (!currentRatios) return null;
    const s = currentRatios.structure;
    const items = [
      { name: 'Titre I (Fonctionnement / Salaires)', value: Math.round(s.titre_1_vote_tnd / 1_000_000) },
      { name: 'Titre II (Investissement)', value: Math.round(s.titre_2_vote_tnd / 1_000_000) },
      { name: 'Interventions & Subventions', value: Math.round(s.intervention_vote_tnd / 1_000_000) },
    ].filter((x) => x.value > 0);
    if (items.length === 0) return null;
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'item', formatter: '{b} : {c} M TND ({d}%)' },
      legend: { bottom: 0, textStyle: { color: '#cbd5e1', fontSize: 11 } },
      series: [
        {
          type: 'pie',
          radius: ['42%', '68%'],
          center: ['50%', '44%'],
          itemStyle: { borderColor: '#0f172a', borderWidth: 2 },
          label: { color: '#e2e8f0', formatter: '{d}%' },
          color: ['#64748b', '#06b6d4', '#10b981'],
          data: items,
        },
      ],
    };
  }, [currentRatios]);

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center gap-3 text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-teal-400" />
        Chargement du module Open Budget Tunisie...
      </div>
    );
  }

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center justify-center">
              <Landmark className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-white">
              Open Budget Tunisie — Mission 21 « Affaires Culturelles »
            </h1>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30">
              LOB n° 2019-15 • GBO
            </span>
          </div>
          <p className="text-xs text-slate-400 max-w-3xl">
            Pipeline d’ingestion auditable relié à{' '}
            <a
              href="https://openbudget.finances.gov.tn/fr/"
              target="_blank"
              rel="noreferrer"
              className="text-teal-300 hover:underline inline-flex items-center gap-0.5"
            >
              openbudget.finances.gov.tn <ExternalLink className="w-3 h-3" />
            </a>{' '}
            et aux fascicules budgétaires / PAP-RAP de{' '}
            <a
              href="https://www.finances.gov.tn/fr/budgets_ministeres"
              target="_blank"
              rel="noreferrer"
              className="text-teal-300 hover:underline inline-flex items-center gap-0.5"
            >
              finances.gov.tn <ExternalLink className="w-3 h-3" />
            </a>
            . Toute donnée affichée cite son URL ou document d’origine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {years.length > 0 && (
            <select
              aria-label="Exercice budgétaire"
              value={selectedYear ?? ''}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-slate-950 border border-slate-700 text-slate-100 text-xs font-semibold rounded-lg px-3 py-2"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Exercice {y}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={handleLiveSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 disabled:opacity-60 transition cursor-pointer"
          >
            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Collecter Open Budget Live
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.json,.txt"
            className="hidden"
            onChange={handleFileUpload}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Importer CSV / Excel
          </button>

          <button
            onClick={handlePropagate}
            disabled={propagating || !state?.records.length}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50 transition cursor-pointer"
          >
            {propagating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            Propager aux Socles
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2.5 ${
            banner.type === 'success'
              ? 'bg-emerald-950/50 border-emerald-700/50 text-emerald-200'
              : banner.type === 'error'
              ? 'bg-rose-950/50 border-rose-700/50 text-rose-200'
              : 'bg-sky-950/50 border-sky-700/50 text-sky-200'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : banner.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          ) : (
            <Loader2 className="w-4 h-4 shrink-0 animate-spin text-sky-400" />
          )}
          <span>{banner.message}</span>
        </div>
      )}

      {/* Empty state CTA before first live sync */}
      {(!state || state.records.length === 0) && (
        <div className="bg-slate-900/70 border border-dashed border-slate-700 rounded-2xl p-8 text-center space-y-3">
          <div className="text-sm font-semibold text-white">
            Aucune donnée budgétaire ingérée pour le moment
          </div>
          <p className="text-xs text-slate-400 max-w-xl mx-auto">
            Cliquez sur <strong>« Collecter Open Budget Live »</strong> pour récupérer les jeux officiels
            2022–2026 de la Mission Affaires Culturelles sur <code>openbudget.finances.gov.tn</code> et
            indexer les fascicules PDF / PAP-RAP depuis <code>finances.gov.tn</code>, ou importez un fichier CSV/Excel officiel.
          </p>
        </div>
      )}

      {/* 4 Observatory KPI Cards */}
      {currentRatios && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              1. Poids Culture dans le BGE ({currentRatios.annee})
            </div>
            <div className="text-2xl font-bold text-teal-300">
              {formatPct(currentRatios.poids_culture_bge_vote_pct)}
            </div>
            <div className="text-[11px] text-slate-400">
              Mission 21 : {formatTnd(currentRatios.culture_total_vote_tnd, true)} / BGE :{' '}
              {formatTnd(currentRatios.bge_total_vote_tnd, true)}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              2. Exécution Budgétaire (Payé / Voté)
            </div>
            <div className="text-2xl font-bold text-amber-300">
              {formatPct(currentRatios.taux_execution_global)}
            </div>
            <div className="text-[11px] text-slate-400">
              Payé : {formatTnd(currentRatios.culture_total_paye_tnd, true)} (Ordonnancé :{' '}
              {formatTnd(currentRatios.culture_total_engage_tnd, true)})
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              3. Ratio Investissement vs Fonctionnement
            </div>
            <div className="text-2xl font-bold text-cyan-300">
              {formatPct(currentRatios.structure.ratio_investissement_fonctionnement_pct)}
            </div>
            <div className="text-[11px] text-slate-400">
              T.II : {formatPct(currentRatios.structure.titre_2_pct)} • Interventions :{' '}
              {formatPct(currentRatios.structure.intervention_pct)} • Aide création (exéc.) :{' '}
              <span className="text-teal-300 font-semibold">
                {formatPct(currentRatios.structure.taux_execution_aide_creation_pct)}
              </span>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-rose-400" />
              4. Disparités Territoriales (UO Régionales)
            </div>
            <div className="text-2xl font-bold text-emerald-300">
              {formatPct(currentRatios.disparites_regionales.regions_interieures_pct_territorial)}
              <span className="text-xs font-normal text-slate-400 ml-1.5">Régions int.</span>
            </div>
            <div className="text-[11px] text-slate-400">
              Grand Tunis : {formatPct(currentRatios.disparites_regionales.grand_tunis_pct_territorial)} (
              {formatTnd(currentRatios.disparites_regionales.grand_tunis_vote_tnd, true)}) • Central :{' '}
              {formatTnd(currentRatios.disparites_regionales.central_national_vote_tnd, true)}
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-2">
        {[
          { id: 'overview' as const, label: 'Vue analytique & Ratios GBO', icon: BarChart3 },
          {
            id: 'records' as const,
            label: `Lignes budgétaires (${filteredRecords.length})`,
            icon: Table2,
          },
          {
            id: 'pap_rap' as const,
            label: `PAP / RAP & Fascicules PDF (${(state?.pap_rap_indicators.length || 0) + (state?.discovered_documents.length || 0)})`,
            icon: Target,
          },
          {
            id: 'audit' as const,
            label: `Résilience & Journal d’Audit (${state?.ingestion_runs.length || 0})`,
            icon: ShieldCheck,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-teal-500/15 text-teal-300 border border-teal-500/40'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Sub-tab 1: Analytical Charts & GBO Program cards */}
      {activeSubTab === 'overview' && currentRatios && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-sm font-semibold text-white mb-2">
                Ventilation par Programme GBO — Crédits Votés vs Payés ({currentRatios.annee})
              </div>
              {gboBarChartOption ? (
                <EChartWrapper option={gboBarChartOption} style={{ height: '300px' }} />
              ) : (
                <div className="h-[260px] flex items-center justify-center text-xs text-slate-500">
                  Données GBO insuffisantes pour cet exercice.
                </div>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-sm font-semibold text-white mb-2">
                Structure Économique (T.I / T.II / Subventions)
              </div>
              {structurePieOption ? (
                <EChartWrapper option={structurePieOption} style={{ height: '300px' }} />
              ) : (
                <div className="h-[260px] flex items-center justify-center text-xs text-slate-500">
                  Structure économique non disponible.
                </div>
              )}
            </div>
          </div>

          {/* 4 Canonical GBO Program Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {currentRatios.par_programme_gbo.map((prog) => (
              <div
                key={prog.programme}
                className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-bold text-white">{prog.programme}</div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-teal-300 font-semibold">
                    {formatPct(prog.part_budget_pct)}
                  </span>
                </div>
                <div className="text-sm font-bold text-slate-100">
                  Voté : {formatTnd(prog.vote_tnd, true)}
                </div>
                <div className="text-xs text-slate-400">
                  Payé : {formatTnd(prog.paye_tnd, true)} • Exécution :{' '}
                  <span className="text-amber-300 font-semibold">{formatPct(prog.taux_execution)}</span>
                </div>
                <div className="text-[11px] text-slate-500">{prog.nb_lignes} ligne(s) source(s)</div>
              </div>
            ))}
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-400">
            <strong className="text-slate-200">Note méthodologique & auditabilité :</strong>{' '}
            {currentRatios.note_methodologique}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Detailed normalized records table */}
      {activeSubTab === 'records' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Rechercher programme, CNCI, livre, région..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100"
              />
            </div>
            <select
              value={programFilter}
              onChange={(e) => setProgramFilter(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
            >
              <option value="all">Tous programmes GBO</option>
              <option value="Patrimoine">Patrimoine</option>
              <option value="Arts, Lettres et Industries Créatives">
                Arts, Lettres & Industries Créatives
              </option>
              <option value="Action culturelle régionale">Action culturelle régionale</option>
              <option value="Pilotage et soutien administratif">
                Pilotage et soutien administratif
              </option>
            </select>
            <select
              value={expenseFilter}
              onChange={(e) => setExpenseFilter(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
            >
              <option value="all">Toutes natures économiques</option>
              <option value="Titre I">Titre I (Rémunération / Gestion)</option>
              <option value="Titre II">Titre II (Investissement)</option>
              <option value="Intervention / Subvention">Intervention / Subvention</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 px-2">Année</th>
                  <th className="py-2.5 px-2">Programme GBO</th>
                  <th className="py-2.5 px-2">Sous-programme / Activité / UO</th>
                  <th className="py-2.5 px-2">Nature</th>
                  <th className="py-2.5 px-2">Zone</th>
                  <th className="py-2.5 px-2 text-right">Voté / Ouvert</th>
                  <th className="py-2.5 px-2 text-right">Payé</th>
                  <th className="py-2.5 px-2 text-right">Exéc.</th>
                  <th className="py-2.5 px-2">Source auditable</th>
                  <th className="py-2.5 px-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-200">
                {filteredRecords.slice(0, 120).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/40">
                    <td className="py-2 px-2 font-semibold">{r.annee}</td>
                    <td className="py-2 px-2">
                      <div className="font-medium text-teal-300">{r.programme_gbo_canonique}</div>
                      <div className="text-[10px] text-slate-500">{r.programme_raw}</div>
                    </td>
                    <td className="py-2 px-2 max-w-md">
                      <div className="line-clamp-2">{r.sous_programme_ou_activite}</div>
                      {r.unite_operationnelle && (
                        <div className="text-[10px] text-slate-400">{r.unite_operationnelle}</div>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-slate-200">
                        {r.type_depense}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-[11px] text-slate-300">
                      {r.gouvernorat || r.zone_geographique}
                    </td>
                    <td className="py-2 px-2 text-right font-mono">{formatTnd(r.montant_vote_tnd)}</td>
                    <td className="py-2 px-2 text-right font-mono text-amber-300">
                      {formatTnd(r.montant_paye_tnd)}
                    </td>
                    <td className="py-2 px-2 text-right font-semibold">
                      {formatPct(r.taux_execution)}
                    </td>
                    <td className="py-2 px-2">
                      <a
                        href={r.source_url}
                        target="_blank"
                        rel="noreferrer"
                        title={r.source_page_or_section}
                        className="text-sky-400 hover:underline inline-flex items-center gap-1 text-[11px]"
                      >
                        Source <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                    <td className="py-2 px-2 text-right">
                      <button
                        onClick={async () => {
                          const res = await deleteOpenBudgetRecord(r.id);
                          applyResponse(res);
                        }}
                        title="Supprimer cette ligne"
                        className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredRecords.length > 120 && (
              <div className="text-[11px] text-slate-500 pt-2">
                Affichage limité aux 120 premières lignes sur {filteredRecords.length} correspondantes.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 3: PAP/RAP Performance Indicators + Official PDF Fascicules + Verified Entry */}
      {activeSubTab === 'pap_rap' && state && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            {/* PAP/RAP table */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-semibold text-white">
                Indicateurs de Performance Sectoriels (PAP vs RAP)
              </h2>
              {state.pap_rap_indicators.length === 0 ? (
                <div className="text-xs text-slate-400 py-4">
                  Aucun indicateur PAP/RAP extrait pour l’instant. Consultez les fascicules PDF officiels
                  ci-dessous ou importez un extrait CSV / saisissez un indicateur vérifié à droite.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 px-2">Année</th>
                        <th className="py-2 px-2">Programme</th>
                        <th className="py-2 px-2">Indicateur</th>
                        <th className="py-2 px-2 text-right">Cible PAP</th>
                        <th className="py-2 px-2 text-right">Réalisé RAP</th>
                        <th className="py-2 px-2 text-right">Taux</th>
                        <th className="py-2 px-2">Source</th>
                        <th className="py-2 px-2"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-slate-200">
                      {state.pap_rap_indicators.map((ind) => (
                        <tr key={ind.id}>
                          <td className="py-2 px-2 font-semibold">{ind.annee}</td>
                          <td className="py-2 px-2 text-teal-300">{ind.programme}</td>
                          <td className="py-2 px-2">
                            {ind.indicateur}{' '}
                            <span className="text-[10px] text-slate-400">({ind.unite})</span>
                          </td>
                          <td className="py-2 px-2 text-right font-mono">
                            {ind.cible_pap ?? 'N/D'}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-amber-300">
                            {ind.realisation_rap ?? 'N/D'}
                          </td>
                          <td className="py-2 px-2 text-right font-semibold text-emerald-300">
                            {formatPct(ind.taux_realisation)}
                          </td>
                          <td className="py-2 px-2">
                            <a
                              href={ind.source_url}
                              target="_blank"
                              rel="noreferrer"
                              title={ind.source_page_or_section}
                              className="text-sky-400 hover:underline inline-flex items-center gap-1"
                            >
                              Doc <ExternalLink className="w-3 h-3" />
                            </a>
                          </td>
                          <td className="py-2 px-2 text-right">
                            <button
                              onClick={async () => {
                                const res = await deletePapRapIndicator(ind.id);
                                applyResponse(res);
                              }}
                              className="text-slate-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Discovered PDF fascicules & CSV datasets */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-400" />
                Documents Officiels Mission 21 Découverts (finances.gov.tn & Open Data)
              </h2>
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {state.discovered_documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-100">{doc.titre}</div>
                      <div className="text-[10px] text-slate-400">
                        {doc.type.toUpperCase()} • {doc.portal}
                        {doc.annee ? ` • ${doc.annee}` : ''}
                      </div>
                    </div>
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-teal-300"
                    >
                      Ouvrir <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right column: Verified Manual Entry with strict source citation */}
          <form
            onSubmit={handleSubmitVerifiedEntry}
            className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 h-fit"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <PlusCircle className="w-4 h-4 text-teal-400" />
                Ajouter donnée officielle vérifiée
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setEntryMode('pap_rap')}
                className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  entryMode === 'pap_rap' ? 'bg-teal-500/20 text-teal-300' : 'text-slate-400'
                }`}
              >
                Indicateur PAP/RAP
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('budget')}
                className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  entryMode === 'budget' ? 'bg-teal-500/20 text-teal-300' : 'text-slate-400'
                }`}
              >
                Ligne Budgétaire
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Année</label>
                <input
                  type="number"
                  value={formYear}
                  onChange={(e) => setFormYear(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Programme GBO</label>
                <select
                  value={formProgram}
                  onChange={(e) => setFormProgram(e.target.value as OpenBudgetGboProgram)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                >
                  <option value="Arts, Lettres et Industries Créatives">
                    Arts, Lettres & IC
                  </option>
                  <option value="Patrimoine">Patrimoine</option>
                  <option value="Action culturelle régionale">Action culturelle régionale</option>
                  <option value="Pilotage et soutien administratif">Pilotage & soutien</option>
                </select>
              </div>
            </div>

            {entryMode === 'pap_rap' ? (
              <>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    Intitulé indicateur PAP / RAP
                  </label>
                  <input
                    type="text"
                    value={formIndicator}
                    onChange={(e) => setFormIndicator(e.target.value)}
                    placeholder="Ex : Nombre de longs-métrages soutenus (CNCI)"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    required
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Unité</label>
                    <input
                      type="text"
                      value={formUnit}
                      onChange={(e) => setFormUnit(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Cible PAP</label>
                    <input
                      type="number"
                      step="any"
                      value={formCible}
                      onChange={(e) => setFormCible(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Réalisé RAP</label>
                    <input
                      type="number"
                      step="any"
                      value={formRealisation}
                      onChange={(e) => setFormRealisation(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    Sous-programme / Activité
                  </label>
                  <input
                    type="text"
                    value={formSubProgram}
                    onChange={(e) => setFormSubProgram(e.target.value)}
                    placeholder="Ex : Soutien à la production cinématographique — CNCI"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Nature économique</label>
                  <select
                    value={formTypeDepense}
                    onChange={(e) => setFormTypeDepense(e.target.value as OpenBudgetExpenseType)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    <option value="Intervention / Subvention">Intervention / Subvention</option>
                    <option value="Titre II">Titre II (Investissement)</option>
                    <option value="Titre I">Titre I (Rémunération / Gestion)</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Voté (TND)</label>
                    <input
                      type="number"
                      step="any"
                      value={formVote}
                      onChange={(e) => setFormVote(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Payé (TND)</label>
                    <input
                      type="number"
                      step="any"
                      value={formPaye}
                      onChange={(e) => setFormPaye(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                URL source officielle (obligatoire)
              </label>
              <input
                type="url"
                value={formSourceUrl}
                onChange={(e) => setFormSourceUrl(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                required
              />
            </div>

            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Page / Tableau du fascicule
              </label>
              <input
                type="text"
                value={formPageRef}
                onChange={(e) => setFormPageRef(e.target.value)}
                placeholder="Ex : PAP 2024 Mission 21, p. 18"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submittingEntry}
              className="w-full py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold transition cursor-pointer"
            >
              {submittingEntry ? 'Enregistrement...' : 'Enregistrer avec traçabilité'}
            </button>
          </form>
        </div>
      )}

      {/* Sub-tab 4: Resilience & Retry Audit Log */}
      {activeSubTab === 'audit' && state && (
        <div className="space-y-4">
          {state.ingestion_runs.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-xs text-slate-400">
              Aucune exécution d’ingestion enregistrée.
            </div>
          ) : (
            state.ingestion_runs.map((run) => (
              <div
                key={run.id}
                className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white">
                    {run.summary}
                  </div>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-800 text-teal-300 font-semibold">
                    {run.status} • {new Date(run.completed_at).toLocaleString('fr-TN')}
                  </span>
                </div>
                {run.attempts.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-1.5 px-2">Source</th>
                          <th className="py-1.5 px-2">HTTP</th>
                          <th className="py-1.5 px-2">Tentatives</th>
                          <th className="py-1.5 px-2">Durée</th>
                          <th className="py-1.5 px-2 text-right">Lignes/Docs</th>
                          <th className="py-1.5 px-2">Observation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 text-slate-300">
                        {run.attempts.map((a, idx) => (
                          <tr key={`${run.id}-${idx}`}>
                            <td className="py-1.5 px-2">{a.source_label}</td>
                            <td className="py-1.5 px-2">
                              <span
                                className={`px-1.5 py-0.5 rounded ${
                                  a.ok
                                    ? 'bg-emerald-950 text-emerald-300'
                                    : 'bg-rose-950 text-rose-300'
                                }`}
                              >
                                {a.status ?? 'ERR'}
                              </span>
                            </td>
                            <td className="py-1.5 px-2">{a.attempts}</td>
                            <td className="py-1.5 px-2">{a.duration_ms} ms</td>
                            <td className="py-1.5 px-2 text-right font-mono">{a.records_extracted}</td>
                            <td className="py-1.5 px-2 text-slate-400">
                              {a.error || a.fallback_used || 'OK'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
