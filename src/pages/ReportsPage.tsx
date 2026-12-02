import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { ICC_SECTORS, GOVERNORATES } from '../models/constants';
import { exportActorsToCSV, exportActorsToExcel, exportEconomicOverviewToCSV, exportEconomicOverviewToExcel } from '../utils/exportUtils';
import {
  FileText,
  Download,
  Printer,
  CheckCircle,
  FileSpreadsheet,
  Layers,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  Building,
  DollarSign,
  TrendingUp,
  Briefcase,
  Users,
  Lock,
} from 'lucide-react';
import { EconomicService } from '../services/economicService';
import { EconomicOverview } from '../models/types';

export const ReportsPage: React.FC = () => {
  const { filteredActors, qualityIssues, adminJwtToken } = useApp();
  const [activeReportType, setActiveReportType] = useState<
    'general' | 'sectors' | 'geo' | 'directory' | 'quality' | 'economic'
  >('general');
  const [economicData, setEconomicData] = useState<EconomicOverview | null>(null);
  const [economicLoading, setEconomicLoading] = useState(false);
  const [economicError, setEconomicError] = useState<string | null>(null);

  // Computed data
  const reportStats = useMemo(() => {
    const total = filteredActors.length;
    const validated = filteredActors.filter((a) => a.validationStatus === 'Validé').length;
    const withCoords = filteredActors.filter(
      (a) => typeof a.latitude === 'number' && typeof a.longitude === 'number'
    ).length;
    const withWeb = filteredActors.filter((a) => a.website).length;
    const withEmail = filteredActors.filter((a) => a.publicEmail).length;

    // Gov stats
    const govCounts: Record<string, number> = {};
    GOVERNORATES.forEach((g) => {
      govCounts[g.name] = 0;
    });
    filteredActors.forEach((a) => {
      govCounts[a.governorate] = (govCounts[a.governorate] || 0) + 1;
    });

    // Sector stats
    const sectorCounts: Record<string, number> = {};
    ICC_SECTORS.forEach((s) => {
      sectorCounts[s.name] = 0;
    });
    filteredActors.forEach((a) => {
      sectorCounts[a.mainSector] = (sectorCounts[a.mainSector] || 0) + 1;
    });

    return {
      total,
      validated,
      withCoords,
      withWeb,
      withEmail,
      govCounts,
      sectorCounts,
    };
  }, [filteredActors]);

  useEffect(() => {
    if (activeReportType === 'economic') {
      setEconomicLoading(true);
      setEconomicError(null);
      EconomicService.getOverview({}, adminJwtToken || undefined)
        .then((res) => setEconomicData(res))
        .catch((err) => setEconomicError(err.message || 'Données économiques temporairement indisponibles'))
        .finally(() => setEconomicLoading(false));
    }
  }, [activeReportType, adminJwtToken]);

  const formatTnd = (val: number | null | undefined): string => {
    if (val === null || val === undefined) return '—';
    return new Intl.NumberFormat('fr-TN', {
      style: 'currency',
      currency: 'TND',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <FileText className="w-6 h-6 text-teal-400" />
            Centre de Rapports & Synthèses Institutionnelles
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Génération de rapports certifiés d'observation culturelle basés sur les données réelles du référentiel.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (activeReportType === 'economic' && economicData) {
                exportEconomicOverviewToCSV(economicData, 'bilan_economique_filieres_icc.csv');
              } else {
                exportActorsToCSV(filteredActors, 'rapport_acteurs_icc.csv');
              }
            }}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-4 h-4 text-slate-400" />
            Export CSV
          </button>
          <button
            onClick={() => {
              if (activeReportType === 'economic' && economicData) {
                exportEconomicOverviewToExcel(economicData, 'bilan_economique_filieres_icc.xlsx');
              } else {
                exportActorsToExcel(filteredActors, 'rapport_acteurs_icc.xlsx');
              }
            }}
            className="px-3 py-2 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-600/40 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Export Excel
          </button>
          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow"
          >
            <Printer className="w-4 h-4" />
            Imprimer / PDF
          </button>
        </div>
      </div>

      {/* Report Types Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs font-semibold">
        <button
          onClick={() => setActiveReportType('general')}
          className={`p-3 rounded-xl border text-center transition-all ${
            activeReportType === 'general'
              ? 'bg-slate-800 text-teal-300 border-teal-500 shadow-lg'
              : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700'
          }`}
        >
          1. Aperçu Général ICC
        </button>
        <button
          onClick={() => setActiveReportType('sectors')}
          className={`p-3 rounded-xl border text-center transition-all ${
            activeReportType === 'sectors'
              ? 'bg-slate-800 text-teal-300 border-teal-500 shadow-lg'
              : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700'
          }`}
        >
          2. Distribution Sectorielle
        </button>
        <button
          onClick={() => setActiveReportType('geo')}
          className={`p-3 rounded-xl border text-center transition-all ${
            activeReportType === 'geo'
              ? 'bg-slate-800 text-teal-300 border-teal-500 shadow-lg'
              : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700'
          }`}
        >
          3. Décentralisation Régionale
        </button>
        <button
          onClick={() => setActiveReportType('directory')}
          className={`p-3 rounded-xl border text-center transition-all ${
            activeReportType === 'directory'
              ? 'bg-slate-800 text-teal-300 border-teal-500 shadow-lg'
              : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700'
          }`}
        >
          4. Répertoire Exhaustif
        </button>
        <button
          onClick={() => setActiveReportType('quality')}
          className={`p-3 rounded-xl border text-center transition-all ${
            activeReportType === 'quality'
              ? 'bg-slate-800 text-teal-300 border-teal-500 shadow-lg'
              : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700'
          }`}
        >
          5. Audit de Qualité
        </button>
        <button
          onClick={() => setActiveReportType('economic')}
          className={`p-3 rounded-xl border text-center transition-all ${
            activeReportType === 'economic'
              ? 'bg-slate-800 text-emerald-300 border-emerald-500 shadow-lg'
              : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700'
          }`}
        >
          6. Bilan Économique
        </button>
      </div>

      {/* Printable Report Document Card */}
      <div className="bg-slate-850 border border-slate-700 rounded-2xl p-8 shadow-2xl space-y-6 text-slate-200 print:bg-white print:text-black print:p-0 print:border-none">
        {/* Document Header */}
        <div className="border-b border-slate-700 pb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold text-teal-400 uppercase tracking-widest">
              RÉPUBLIQUE TUNISIENNE — OBSERVATOIRE DES ICC
            </div>
            <h2 className="text-xl font-black text-white mt-1">
              {activeReportType === 'general' && 'Rapport de Synthèse Globale de l\'Écosystème ICC'}
              {activeReportType === 'sectors' && 'Rapport Statistique par Filière Culturelle & Créative'}
              {activeReportType === 'geo' && 'Rapport d\'Implantation Territoriale & Décentralisation'}
              {activeReportType === 'directory' && 'Répertoire Officiel Consolidé des Acteurs Homologués'}
              {activeReportType === 'quality' && 'Rapport d\'Audit de Complétude & Qualité des Données'}
              {activeReportType === 'economic' && 'Bilan Économique des Filières ICC en Tunisie'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Plateforme ICC Mapping Intelligence — Version 0.1 MVP • Date d'extraction :{' '}
              {new Date().toLocaleDateString('fr-FR')}
            </p>
          </div>
          <div className="text-right text-xs text-slate-400">
            <div>Acteurs pris en compte : <strong className="text-white">{reportStats.total}</strong></div>
            <div>Taux de validation : <strong className="text-emerald-400">{((reportStats.validated / (reportStats.total || 1)) * 100).toFixed(0)}%</strong></div>
          </div>
        </div>

        {/* Report Content - General */}
        {activeReportType === 'general' && (
          <div className="space-y-6 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="p-4 bg-slate-900 rounded-xl border border-slate-700">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Acteurs enregistrés</div>
                <div className="text-3xl font-black text-teal-400 mt-1">{reportStats.total}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Sur l'ensemble du territoire</div>
              </div>
              <div className="p-4 bg-slate-900 rounded-xl border border-slate-700">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Fiches Validées</div>
                <div className="text-3xl font-black text-emerald-400 mt-1">{reportStats.validated}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Contrôle éditorial effectué</div>
              </div>
              <div className="p-4 bg-slate-900 rounded-xl border border-slate-700">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Couverture Géolocalisée</div>
                <div className="text-3xl font-black text-cyan-400 mt-1">{reportStats.withCoords}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Avec coordonnées GPS exactes</div>
              </div>
              <div className="p-4 bg-slate-900 rounded-xl border border-slate-700">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Présence Numérique</div>
                <div className="text-3xl font-black text-indigo-400 mt-1">{reportStats.withWeb}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Disposant d'un site web officiel</div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-white text-sm">Synthèse exécutive</h3>
              <p className="text-slate-300 leading-relaxed">
                Le présent rapport consolide l'état des lieux des Industries Culturelles et Créatives en Tunisie.
                Sur les {reportStats.total} acteurs actuellement enregistrés, le Grand Tunis et les grandes métropoles côtières
                (Sousse, Sfax, Nabeul) concentrent la majorité des initiatives privées, tandis que les régions de l'Intérieur
                et du Sud présentent un maillage remarquable axé sur le patrimoine vivant, les métiers d'art et les tiers-lieux émergents.
              </p>
            </div>
          </div>
        )}

        {/* Report Content - Sectors */}
        {activeReportType === 'sectors' && (
          <div className="space-y-4">
            <h3 className="font-bold text-white text-sm">Ventilation par branche sectorielle</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left text-slate-300">
                <thead className="bg-slate-900 text-slate-400 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Secteur ICC</th>
                    <th className="py-2.5 px-3 text-center">Effectif</th>
                    <th className="py-2.5 px-3 text-center">Part (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {ICC_SECTORS.map((s) => {
                    const count = reportStats.sectorCounts[s.name] || 0;
                    const pct = ((count / (reportStats.total || 1)) * 100).toFixed(1);
                    return (
                      <tr key={s.name}>
                        <td className="py-2.5 px-3 font-semibold text-white flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                          {s.name}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-teal-400">{count}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-400">{pct}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Report Content - Geo */}
        {activeReportType === 'geo' && (
          <div className="space-y-4">
            <h3 className="font-bold text-white text-sm">Répartition par Gouvernorat (24 régions)</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {GOVERNORATES.map((g) => {
                const count = reportStats.govCounts[g.name] || 0;
                return (
                  <div key={g.name} className="p-3 bg-slate-900 rounded-lg border border-slate-800 flex justify-between items-center">
                    <span className="font-semibold text-slate-300">{g.name}</span>
                    <span className={`px-2 py-0.5 rounded font-bold font-mono text-[11px] ${count > 0 ? 'bg-teal-500/20 text-teal-300' : 'bg-slate-800 text-slate-500'}`}>
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Report Content - Directory */}
        {activeReportType === 'directory' && (
          <div className="space-y-4">
            <h3 className="font-bold text-white text-sm">Liste d'émargement des acteurs enregistrés ({filteredActors.length})</h3>
            <div className="overflow-x-auto max-h-[400px] overflow-y-auto border border-slate-700 rounded-xl">
              <table className="w-full text-xs text-left text-slate-300">
                <thead className="bg-slate-900 sticky top-0 text-slate-400 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2 px-3">Nom</th>
                    <th className="py-2 px-3">Gouvernorat</th>
                    <th className="py-2 px-3">Secteur</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredActors.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 px-3 font-semibold text-white">{a.officialName}</td>
                      <td className="py-2 px-3">{a.governorate}</td>
                      <td className="py-2 px-3 text-teal-400">{a.mainSector.split(',')[0]}</td>
                      <td className="py-2 px-3 text-slate-400">{a.organizationType.split('(')[0]}</td>
                      <td className="py-2 px-3 font-medium text-emerald-400">{a.validationStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Report Content - Quality */}
        {activeReportType === 'quality' && (
          <div className="space-y-4">
            <h3 className="font-bold text-white text-sm">Audit Qualité & Fiabilité des Métadonnées</h3>
            <div className="p-4 bg-slate-900 rounded-xl border border-slate-700 flex items-center justify-between text-xs">
              <div>
                <div className="font-bold text-white">Score de conformité globale :</div>
                <div className="text-slate-400 mt-0.5">
                  Basé sur la détection des coordonnées GPS, des contacts publics et des formats d'URL.
                </div>
              </div>
              <div className="text-2xl font-black text-teal-400">
                {Math.round(100 - (qualityIssues.length / (filteredActors.length * 3 || 1)) * 100)}%
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-400 uppercase">
                {qualityIssues.length} anomalies identifiées :
              </div>
              <div className="divide-y divide-slate-800 max-h-[300px] overflow-y-auto border border-slate-700 rounded-xl">
                {qualityIssues.map((issue) => (
                  <div key={issue.id} className="p-3 bg-slate-900/40 flex items-start gap-2.5 text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-semibold text-white">
                        {issue.actorName} ({issue.governorate})
                      </div>
                      <div className="text-slate-400">{issue.description}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Report Content - Economic Intelligence (EI-07) */}
        {activeReportType === 'economic' && (
          <div className="space-y-6">
            {economicLoading && (
              <div className="py-12 text-center text-xs text-slate-400">
                Génération du bilan économique et calcul des agrégats financiers certifiés...
              </div>
            )}

            {economicError && (
              <div className="p-4 bg-amber-950/40 border border-amber-600/40 rounded-xl text-xs text-amber-200">
                {economicError}
              </div>
            )}

            {economicData && (
              <>
                {economicData.metadata?.schemaPending && (
                  <div className="p-3.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-slate-300">
                    <b className="text-white">Module en attente d&apos;initialisation SQL :</b>{' '}
                    {economicData.metadata.schemaNotice ||
                      'Les tables économiques (migration 003) ne sont pas encore déployées sur Supabase.'}
                  </div>
                )}

                {/* 1. Macro-Financial Synthesis */}
                <div className="space-y-3">
                  <h3 className="font-bold text-white text-sm uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-700/80 pb-2">
                    <DollarSign className="w-4 h-4 text-emerald-400" />
                    1. Synthèse Macro-Financière Nationale des Financements ICC
                  </h3>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">1. Sollicité</div>
                      <div className="text-sm font-black text-slate-200 mt-1 font-mono">
                        {economicData.totals.isMasked ? '[Masqué k<5]' : formatTnd(economicData.totals.requestedAmountTnd)}
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">Demandes initiales</div>
                    </div>

                    <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">2. Annoncé</div>
                      <div className="text-sm font-black text-sky-400 mt-1 font-mono">
                        {economicData.totals.isMasked ? '[Masqué k<5]' : formatTnd(economicData.totals.announcedAmountTnd)}
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">Engagements publics</div>
                    </div>

                    <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">3. Accordé</div>
                      <div className="text-sm font-black text-teal-400 mt-1 font-mono">
                        {economicData.totals.isMasked ? '[Masqué k<5]' : formatTnd(economicData.totals.awardedAmountTnd)}
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">Comités de sélection</div>
                    </div>

                    <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center ring-1 ring-emerald-500/40">
                      <div className="text-[10px] text-emerald-400 uppercase font-semibold">4. Contracté</div>
                      <div className="text-sm font-black text-emerald-300 mt-1 font-mono">
                        {economicData.totals.isMasked ? '[Masqué k<5]' : formatTnd(economicData.totals.contractedAmountTnd)}
                      </div>
                      <div className="text-[9px] text-emerald-400/80 mt-0.5">Plafonds juridiques</div>
                    </div>

                    <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center ring-1 ring-cyan-500/40">
                      <div className="text-[10px] text-cyan-400 uppercase font-semibold">5. Décaissé Net</div>
                      <div className="text-sm font-black text-cyan-300 mt-1 font-mono">
                        {economicData.totals.isMasked ? '[Masqué k<5]' : formatTnd(economicData.totals.netDisbursedTnd)}
                      </div>
                      <div className="text-[9px] text-cyan-400/80 mt-0.5">Trésorerie versée</div>
                    </div>

                    <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">Taux d'Exécution</div>
                      <div className="text-sm font-black text-white mt-1 font-mono">
                        {economicData.totals.isMasked ? '[Masqué]' : economicData.totals.globalExecutionRatePct !== null ? `${economicData.totals.globalExecutionRatePct} %` : 'N/A'}
                      </div>
                      <div className="text-[9px] text-teal-400 mt-0.5">Décaissé / Contracté</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 pt-1">
                    <span><b>Bénéficiaires recensés :</b> {economicData.totals.distinctBeneficiariesCount} acteurs distincts</span>
                    <span>•</span>
                    <span><b>Conventions signées :</b> {economicData.totals.allocationsCount} actes</span>
                    <span>•</span>
                    <span><b>Emplois déclarés :</b> {economicData.totals.totalPermanentEmployees || 0} CDI/Perm. • {economicData.totals.totalTemporaryEmployees || 0} saisonniers ({economicData.totals.totalDeclaredFte || 0} ETP)</span>
                  </div>
                </div>

                {/* 2. Tableau Comparatif par Filière */}
                <div className="space-y-3">
                  <h3 className="font-bold text-white text-sm uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-700/80 pb-2">
                    <TrendingUp className="w-4 h-4 text-teal-400" />
                    2. Ventilation Statistique des Engagements et Décaissements par Filière ICC
                  </h3>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="bg-slate-900 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-700">
                        <tr>
                          <th className="py-2.5 px-3">Filière Culturelle & Créative</th>
                          <th className="py-2.5 px-3 text-center">Bénéficiaires</th>
                          <th className="py-2.5 px-3 text-center">Actes</th>
                          <th className="py-2.5 px-3 text-right">Contracté (TND)</th>
                          <th className="py-2.5 px-3 text-right">Décaissé Net (TND)</th>
                          <th className="py-2.5 px-3 text-center">Taux Exéc.</th>
                          <th className="py-2.5 px-3 text-center">ETP</th>
                          <th className="py-2.5 px-3 text-center">Statut Confidentialité</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 text-[11px] font-mono">
                        {economicData.bySector.map((s) => (
                          <tr key={s.sector} className="hover:bg-slate-750">
                            <td className="py-2.5 px-3 font-sans font-semibold text-white">{s.sector}</td>
                            <td className="py-2.5 px-3 text-center text-teal-400 font-bold">{s.distinctBeneficiariesCount}</td>
                            <td className="py-2.5 px-3 text-center text-slate-400">{s.allocationsCount}</td>
                            <td className="py-2.5 px-3 text-right text-emerald-400 font-bold">
                              {s.isMasked ? <span className="text-amber-400 text-[10px] font-sans">Masqué k&lt;5</span> : formatTnd(s.contractedAmountTnd)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-cyan-300">
                              {s.isMasked ? <span className="text-amber-400 text-[10px] font-sans">Masqué</span> : formatTnd(s.netDisbursedTnd)}
                            </td>
                            <td className="py-2.5 px-3 text-center font-bold text-white">
                              {s.isMasked ? '—' : s.executionRatePct !== null ? `${s.executionRatePct}%` : 'N/A'}
                            </td>
                            <td className="py-2.5 px-3 text-center text-slate-300">
                              {s.isMasked ? '—' : s.declaredFte ?? '—'}
                            </td>
                            <td className="py-2.5 px-3 text-center font-sans text-[10px]">
                              {s.isMasked ? (
                                <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-600/40 text-amber-300 font-semibold">
                                  Confidentiel (&lt;5)
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-600/40 text-emerald-300 font-semibold">
                                  Divulgué (k ≥ 5)
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 3. Décentralisation Territoriale */}
                <div className="space-y-3">
                  <h3 className="font-bold text-white text-sm uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-700/80 pb-2">
                    <MapPin className="w-4 h-4 text-cyan-400" />
                    3. Implantation Régionale et Décentralisation des Financements
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-300">
                        <thead className="bg-slate-900 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-700">
                          <tr>
                            <th className="py-2 px-3">Gouvernorat</th>
                            <th className="py-2 px-3 text-center">Bénéficiaires</th>
                            <th className="py-2 px-3 text-right">Contracté (TND)</th>
                            <th className="py-2 px-3 text-right">Décaissé (TND)</th>
                            <th className="py-2 px-3 text-center">Taux</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 text-[11px] font-mono">
                          {economicData.byTerritory.map((t) => (
                            <tr key={t.governorate} className="hover:bg-slate-750">
                              <td className="py-2 px-3 font-sans font-semibold text-white">{t.governorate}</td>
                              <td className="py-2 px-3 text-center text-teal-400">{t.distinctBeneficiariesCount}</td>
                              <td className="py-2 px-3 text-right text-emerald-400 font-bold">
                                {t.isMasked ? <span className="text-amber-400 text-[10px] font-sans">Masqué k&lt;5</span> : formatTnd(t.contractedAmountTnd)}
                              </td>
                              <td className="py-2 px-3 text-right text-cyan-300">
                                {t.isMasked ? <span className="text-amber-400 text-[10px] font-sans">Masqué</span> : formatTnd(t.netDisbursedTnd)}
                              </td>
                              <td className="py-2 px-3 text-center text-white">
                                {t.isMasked ? '—' : t.executionRatePct !== null ? `${t.executionRatePct}%` : 'N/A'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Chronologie Annuelle */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-300">
                        <thead className="bg-slate-900 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-700">
                          <tr>
                            <th className="py-2 px-3">Exercice</th>
                            <th className="py-2 px-3 text-right">Contracté</th>
                            <th className="py-2 px-3 text-right">Décaissé Net</th>
                            <th className="py-2 px-3 text-right">CA Déclaré</th>
                            <th className="py-2 px-3 text-center">Observations</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 text-[11px] font-mono">
                          {economicData.annualTimeline.map((y) => (
                            <tr key={y.year} className="hover:bg-slate-750">
                              <td className="py-2 px-3 font-sans font-bold text-white">{y.year}</td>
                              <td className="py-2 px-3 text-right text-emerald-400">{formatTnd(y.contractedAmountTnd)}</td>
                              <td className="py-2 px-3 text-right text-cyan-300 font-bold">{formatTnd(y.netDisbursedTnd)}</td>
                              <td className="py-2 px-3 text-right text-purple-300">
                                {y.isRevenueMasked ? <span className="text-amber-400 text-[10px] font-sans">Masqué</span> : formatTnd(y.cumulativeRevenueTnd)}
                              </td>
                              <td className="py-2 px-3 text-center text-slate-400 font-sans text-[10px]">
                                {y.observedActorsWithRevenueCount} bilans
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* 4. Notes Méthodologiques et Juridiques */}
                <div className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-2 text-xs text-slate-400">
                  <div className="font-bold text-white flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
                    <ShieldCheck className="w-4 h-4 text-teal-400" />
                    Cadre Méthodologique & Règles de Confidentialité (EI-06-A / EI-07)
                  </div>
                  <ul className="list-disc list-inside space-y-1 leading-relaxed text-[11px]">
                    <li><b>Distinction stricte des natures :</b> Les montants sollicités correspondent aux requêtes de candidatures. Le montant contracté scelle le plafond légal. Seuls les décaissements nets constituent de la trésorerie effectivement versée.</li>
                    <li><b>Règle de non-réidentification (Seuil k=5) :</b> Tout sous-ensemble regroupant strictement moins de 5 acteurs distincts voit ses montants monétaires systématiquement masqués afin de protéger le secret des affaires et les déclarations comptables individuelles.</li>
                    <li><b>Immuabilité du Grand Livre :</b> Les décaissements sont enregistrés de façon atomique via la procédure PostgreSQL sécurisée <code>fn_record_disbursement_atomic</code> et audités dans <code>public.audit_history</code>.</li>
                  </ul>
                </div>
              </>
            )}
          </div>
        )}

        {/* Official Signature stamp footer */}
        <div className="border-t border-slate-700 pt-6 flex items-center justify-between text-[11px] text-slate-500">
          <div>Document généré électroniquement • Validité légale sous réserve d'homologation</div>
          <div className="font-mono text-teal-400 font-bold">EMPREINTE : {new Date().getTime().toString(16).toUpperCase()}</div>
        </div>
      </div>
    </div>
  );
};
