import React, { useState, useEffect, useMemo } from 'react';
import { EconomicOverview, ICCSector } from '../models/types';
import { EconomicService } from '../services/economicService';
import { useApp } from '../context/AppContext';
import { EChartWrapper } from './EChartWrapper';
import { ICC_SECTORS } from '../models/constants';
import {
  TrendingUp,
  DollarSign,
  Briefcase,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Lock,
  BarChart3,
  Calendar,
  CheckCircle,
} from 'lucide-react';

interface SectorEconomicAnalysisProps {
  selectedSectorName: ICCSector;
}

export const SectorEconomicAnalysis: React.FC<SectorEconomicAnalysisProps> = ({
  selectedSectorName,
}) => {
  const { adminJwtToken } = useApp();
  const [data, setData] = useState<EconomicOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isAdminMode = Boolean(adminJwtToken && data?.metadata?.confidentialityBypassed);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const activeToken = adminJwtToken ? adminJwtToken : undefined;
      const overview = await EconomicService.getOverview({}, activeToken);
      setData(overview);
    } catch (err: any) {
      console.warn('Erreur chargement indicateurs économiques sectoriels:', err.message);
      setError(err.message || 'Données économiques sectorielles indisponibles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [adminJwtToken]);

  // Find the sector's specific economic entry in data.bySector
  const selectedSectorEconomic = useMemo(() => {
    if (!data) return null;
    return (
      data.bySector.find((s) => s.sector.toLowerCase() === selectedSectorName.toLowerCase()) ||
      data.bySector.find((s) => selectedSectorName.toLowerCase().includes(s.sector.toLowerCase())) ||
      null
    );
  }, [data, selectedSectorName]);

  const formatTnd = (val: number | null | undefined): string => {
    if (val === null || val === undefined) return '—';
    return new Intl.NumberFormat('fr-TN', {
      style: 'currency',
      currency: 'TND',
      maximumFractionDigits: 0,
    }).format(val);
  };

  // Chart 1: All Sectors Comparative - Contracted vs Disbursed
  const comparativeChartOption = useMemo(() => {
    if (!data || !data.bySector.length) return null;

    const sectors = data.bySector.map((s) => s.sector.split(',')[0]);
    const contractedSeries = data.bySector.map((s) => (s.isMasked ? null : s.contractedAmountTnd));
    const disbursedSeries = data.bySector.map((s) => (s.isMasked ? null : s.netDisbursedTnd));

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: any) => {
          let html = `<div style="font-size:12px; font-weight:700; margin-bottom:4px;">${params[0].name}</div>`;
          params.forEach((p: any) => {
            if (p.value === null || p.value === undefined) {
              html += `<div style="color:#f59e0b; font-size:11px;">${p.seriesName}: <b>Masqué (k &lt; 5)</b></div>`;
            } else {
              const formatted = new Intl.NumberFormat('fr-TN', { style: 'currency', currency: 'TND' }).format(p.value);
              html += `<div style="color:${p.color}; font-size:11px;">${p.seriesName}: <b>${formatted}</b></div>`;
            }
          });
          return html;
        },
      },
      legend: {
        data: ['Financements Contractés', 'Décaissements Nets Réalisés'],
        textStyle: { color: '#94a3b8', fontSize: 11 },
        top: '2%',
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '15%',
        top: '18%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: sectors,
        axisLine: { lineStyle: { color: '#475569' } },
        axisLabel: {
          color: '#cbd5e1',
          fontSize: 10,
          rotate: 20,
          interval: 0,
        },
      },
      yAxis: {
        type: 'value',
        axisLine: { lineStyle: { color: '#475569' } },
        splitLine: { lineStyle: { color: '#1e293b' } },
        axisLabel: {
          color: '#94a3b8',
          fontSize: 10,
          formatter: (v: number) => `${Math.round(v / 1000)}k`,
        },
      },
      series: [
        {
          name: 'Financements Contractés',
          type: 'bar',
          data: contractedSeries,
          itemStyle: { color: '#10b981', borderRadius: [3, 3, 0, 0] },
          barGap: '20%',
        },
        {
          name: 'Décaissements Nets Réalisés',
          type: 'bar',
          data: disbursedSeries,
          itemStyle: { color: '#06b6d4', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [data]);

  // Chart 2: Annual Timeline (Évolution annuelle des financements)
  const timelineChartOption = useMemo(() => {
    if (!data || !data.annualTimeline.length) return null;

    const years = data.annualTimeline.map((t) => `Année ${t.year}`);
    const contracted = data.annualTimeline.map((t) => t.contractedAmountTnd);
    const disbursed = data.annualTimeline.map((t) => t.netDisbursedTnd);
    const revenues = data.annualTimeline.map((t) => (t.isRevenueMasked ? null : t.cumulativeRevenueTnd));

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        formatter: (params: any) => {
          let html = `<div style="font-weight:700; font-size:12px;">${params[0].name}</div>`;
          params.forEach((p: any) => {
            if (p.value === null || p.value === undefined) {
              html += `<div style="color:#f59e0b; font-size:11px;">${p.seriesName}: <b>Masqué (&lt;5 déclarations)</b></div>`;
            } else {
              const formatted = new Intl.NumberFormat('fr-TN', { style: 'currency', currency: 'TND' }).format(p.value);
              html += `<div style="color:${p.color}; font-size:11px;">${p.seriesName}: <b>${formatted}</b></div>`;
            }
          });
          return html;
        },
      },
      legend: {
        data: ['Contracté', 'Décaissé Net', 'Chiffre d\'Affaires Déclaré'],
        textStyle: { color: '#94a3b8', fontSize: 11 },
        top: '2%',
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '8%',
        top: '18%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: years,
        axisLine: { lineStyle: { color: '#475569' } },
        axisLabel: { color: '#cbd5e1', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLine: { lineStyle: { color: '#475569' } },
        splitLine: { lineStyle: { color: '#1e293b' } },
        axisLabel: {
          color: '#94a3b8',
          fontSize: 10,
          formatter: (v: number) => `${Math.round(v / 1000)}k`,
        },
      },
      series: [
        {
          name: 'Contracté',
          type: 'line',
          smooth: true,
          data: contracted,
          itemStyle: { color: '#10b981' },
          lineStyle: { width: 3 },
        },
        {
          name: 'Décaissé Net',
          type: 'line',
          smooth: true,
          data: disbursed,
          itemStyle: { color: '#06b6d4' },
          lineStyle: { width: 3 },
        },
        {
          name: 'Chiffre d\'Affaires Déclaré',
          type: 'bar',
          data: revenues,
          itemStyle: { color: '#8b5cf6', opacity: 0.7, borderRadius: [4, 4, 0, 0] },
          barWidth: '30%',
        },
      ],
    };
  }, [data]);

  return (
    <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-700/80 pb-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            Performance Économique & Financements de la Filière
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Données financières certifiées d'après l'API backend EI-06-A (seuil de confidentialité k=5 appliqué).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdminMode ? (
            <span className="text-[11px] px-2.5 py-1 rounded bg-emerald-950/80 border border-emerald-600/50 text-emerald-300 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Mode Admin (Démasqué)
            </span>
          ) : (
            <span className="text-[11px] px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-slate-400 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-amber-400" /> Consultation Publique (k=5)
            </span>
          )}
          <button
            onClick={loadData}
            disabled={loading}
            className="p-1.5 bg-slate-900 hover:bg-slate-700 border border-slate-700 rounded text-slate-300"
            title="Rafraîchir"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-400' : ''}`} />
          </button>
        </div>
      </div>

      {loading && !data && (
        <div className="py-8 text-center text-xs text-slate-400">
          Chargement des indicateurs économiques de la filière...
        </div>
      )}

      {error && !loading && (
        <div className="p-4 bg-amber-950/30 border border-amber-600/40 rounded-xl text-xs text-amber-200">
          {error}
        </div>
      )}

      {data && (
        <>
          {data.metadata?.schemaPending && (
            <div className="p-3 bg-slate-900/90 border border-slate-700 rounded-xl text-xs text-slate-300">
              {data.metadata.schemaNotice ||
                'Les tables économiques (migration 003) ne sont pas encore déployées sur Supabase. Aucun financement enregistré.'}
            </div>
          )}

          {/* Selected Sector Focus Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {/* Contracted */}
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700">
              <div className="text-[11px] text-slate-400 uppercase font-semibold">Financements Contractés</div>
              <div className="text-lg font-black text-emerald-300 mt-1">
                {selectedSectorEconomic?.isMasked ? (
                  <span className="text-amber-400 text-xs font-semibold">[Masqué k&lt;5]</span>
                ) : (
                  formatTnd(selectedSectorEconomic?.contractedAmountTnd)
                )}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {selectedSectorEconomic?.allocationsCount || 0} convention(s) signée(s)
              </div>
            </div>

            {/* Net Disbursed */}
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700">
              <div className="text-[11px] text-slate-400 uppercase font-semibold">Décaissements Nets</div>
              <div className="text-lg font-black text-cyan-300 mt-1">
                {selectedSectorEconomic?.isMasked ? (
                  <span className="text-amber-400 text-xs font-semibold">[Masqué k&lt;5]</span>
                ) : (
                  formatTnd(selectedSectorEconomic?.netDisbursedTnd)
                )}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Trésorerie versée effective
              </div>
            </div>

            {/* Execution Rate */}
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700">
              <div className="text-[11px] text-slate-400 uppercase font-semibold">Taux d'Exécution</div>
              <div className="text-lg font-black text-white mt-1">
                {selectedSectorEconomic?.isMasked ? (
                  <span className="text-amber-400 text-xs font-semibold">[Masqué k&lt;5]</span>
                ) : selectedSectorEconomic?.executionRatePct !== null && selectedSectorEconomic?.executionRatePct !== undefined ? (
                  `${selectedSectorEconomic.executionRatePct} %`
                ) : (
                  'N/A'
                )}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {selectedSectorEconomic?.distinctBeneficiariesCount || 0} bénéficiaire(s) distinct(s)
              </div>
            </div>

            {/* Declared Employment */}
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700">
              <div className="text-[11px] text-slate-400 uppercase font-semibold">Emplois Déclarés (ETP)</div>
              <div className="text-lg font-black text-amber-300 mt-1">
                {selectedSectorEconomic?.isMasked ? (
                  <span className="text-amber-400 text-xs font-semibold">[Masqué]</span>
                ) : (
                  `${selectedSectorEconomic?.declaredFte || 0} ETP`
                )}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Derniers bilans recensés
              </div>
            </div>
          </div>

          {/* Masking notice if current sector is masked */}
          {selectedSectorEconomic?.isMasked && (
            <div className="p-3 bg-amber-950/40 border border-amber-600/40 rounded-xl text-xs text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <b>Protection de la confidentialité :</b> Cette filière compte moins de 5 bénéficiaires distincts ({selectedSectorEconomic.distinctBeneficiariesCount} acteur). Les montants financiers sont masqués conformément au seuil k=5.
              </span>
            </div>
          )}

          {/* Chart 1: Comparative Sectors */}
          <div className="bg-slate-900 p-4 rounded-xl border border-slate-700/80">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  Comparatif Intersectoriel : Financements Contractés vs Décaissements Réalisés
                </h4>
                <p className="text-[11px] text-slate-400">
                  Vue d'ensemble transversale des 10 filières ICC (valeurs masquées si k &lt; 5)
                </p>
              </div>
            </div>
            {comparativeChartOption ? (
              <EChartWrapper option={comparativeChartOption} style={{ height: '320px' }} />
            ) : (
              <div className="py-10 text-center text-xs text-slate-500">
                Aucune convention financière enregistrée par filière pour le moment.
              </div>
            )}
          </div>

          {/* Chart 2: Annual Evolution */}
          <div className="bg-slate-900 p-4 rounded-xl border border-slate-700/80">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  Évolution Chronologique Annuelle des Financements et Chiffres d'Affaires Observés
                </h4>
                <p className="text-[11px] text-slate-400">
                  Série temporelle des engagements contractuels, décaissements et chiffre d'affaires cumulé déclaré
                </p>
              </div>
            </div>
            {timelineChartOption ? (
              <EChartWrapper option={timelineChartOption} style={{ height: '280px' }} />
            ) : (
              <div className="py-10 text-center text-xs text-slate-500">
                Aucune série chronologique économique disponible pour le moment.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
