import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { ICC_SECTORS, GOVERNORATES } from '../models/constants';
import { ICCSector } from '../models/types';
import { OfficialSectorClassification } from '../models/nationalStrategyTypes';
import { NationalStrategyService } from '../services/nationalStrategyService';
import { EChartWrapper } from '../components/EChartWrapper';
import {
  Layers,
  Building,
  MapPin,
  TrendingUp,
  Briefcase,
  Users,
  Eye,
  PieChart,
  BarChart3,
  CheckCircle,
  BookMarked,
} from 'lucide-react';
import { SectorEconomicAnalysis } from '../components/SectorEconomicAnalysis';

export const SectorAnalysisPage: React.FC = () => {
  const { filteredActors, setSelectedActorForDetail, setActiveTab } = useApp();
  const [selectedSectorName, setSelectedSectorName] = useState<ICCSector>('Arts visuels & Plastiques');
  const [nationalContext, setNationalContext] = useState<OfficialSectorClassification[]>([]);

  useEffect(() => {
    NationalStrategyService.getSectorContext(selectedSectorName)
      .then((res) => setNationalContext(res.matchedSectors || []))
      .catch(() => setNationalContext([]));
  }, [selectedSectorName]);

  const selectedSectorMeta = ICC_SECTORS.find((s) => s.name === selectedSectorName);

  // Sector actors
  const sectorActors = useMemo(() => {
    return filteredActors.filter((a) => a.mainSector === selectedSectorName);
  }, [filteredActors, selectedSectorName]);

  // Sector Stats
  const sectorStats = useMemo(() => {
    const total = sectorActors.length;
    const validated = sectorActors.filter((a) => a.validationStatus === 'Validé').length;
    const privateCount = sectorActors.filter(
      (a) =>
        a.organizationType === 'Entreprise privée / Société commerciale' ||
        a.organizationType === 'Entreprise privée (SARL, SUARL, SA)' ||
        a.organizationType === 'Start-up ICC / Tech créative'
    ).length;
    const nonProfitCount = sectorActors.filter(
      (a) =>
        a.organizationType === 'Association culturelle / ONG' ||
        a.organizationType === "Collectif d'artistes / Tiers-lieu indépendant" ||
        a.organizationType === "Collectif d'artistes / Tiers-lieu"
    ).length;
    const publicCount = sectorActors.filter(
      (a) =>
        a.organizationType === 'Établissement public / Institution étatique' ||
        a.organizationType === 'Établissement public / Ministère / Centre'
    ).length;

    // Gov counts
    const govCounts: Record<string, number> = {};
    sectorActors.forEach((a) => {
      govCounts[a.governorate] = (govCounts[a.governorate] || 0) + 1;
    });

    const topGovernorates = Object.entries(govCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return {
      total,
      validated,
      privateCount,
      nonProfitCount,
      publicCount,
      topGovernorates,
    };
  }, [sectorActors]);

  // Chart 1: Sector Governorates Bar
  const govChartOption = useMemo(() => {
    const sorted = sectorStats.topGovernorates.slice(0, 8);
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'item' },
      grid: { left: '3%', right: '4%', bottom: '10%', top: '10%', containLabel: true },
      xAxis: {
        type: 'category',
        data: sorted.map((s) => s.name),
        axisLine: { lineStyle: { color: '#475569' } },
        axisLabel: { color: '#cbd5e1', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#1e293b' } },
        axisLabel: { color: '#94a3b8' },
      },
      series: [
        {
          type: 'bar',
          data: sorted.map((s) => s.count),
          itemStyle: {
            color: selectedSectorMeta?.color || '#0d9488',
            borderRadius: [4, 4, 0, 0],
          },
        },
      ],
    };
  }, [sectorStats, selectedSectorMeta]);

  // Chart 2: Business Models breakdown
  const bmChartOption = useMemo(() => {
    const counts: Record<string, number> = {};
    sectorActors.forEach((a) => {
      const bm = a.businessModel || 'Non spécifié';
      counts[bm] = (counts[bm] || 0) + 1;
    });

    const data = Object.entries(counts).map(([name, value]) => ({
      name,
      value,
    }));

    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      legend: {
        orient: 'vertical',
        right: '0%',
        top: 'middle',
        textStyle: { color: '#cbd5e1', fontSize: 10 },
      },
      series: [
        {
          type: 'pie',
          radius: ['40%', '70%'],
          center: ['35%', '50%'],
          data,
          itemStyle: {
            borderRadius: 6,
            borderColor: '#0f172a',
            borderWidth: 2,
          },
          label: { show: false },
        },
      ],
    };
  }, [sectorActors]);

  // Cross-sector comparative summary table
  const allSectorsSummary = useMemo(() => {
    return ICC_SECTORS.map((sec) => {
      const actorsInSec = filteredActors.filter((a) => a.mainSector === sec.name);
      const govMap: Record<string, number> = {};
      actorsInSec.forEach((a) => {
        govMap[a.governorate] = (govMap[a.governorate] || 0) + 1;
      });
      const topGov = Object.entries(govMap).sort((a, b) => b[1] - a[1])[0];

      return {
        name: sec.name,
        color: sec.color,
        count: actorsInSec.length,
        topGovernorate: topGov ? `${topGov[0]} (${topGov[1]})` : '—',
        share: filteredActors.length > 0 ? ((actorsInSec.length / filteredActors.length) * 100).toFixed(1) : '0',
      };
    }).sort((a, b) => b.count - a.count);
  }, [filteredActors]);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
          <Layers className="w-6 h-6 text-cyan-400" />
          Analyse Sectorielle Approfondie des ICC
        </h1>
        <p className="text-slate-400 text-xs mt-1">
          Étude transversale des 10 filières culturelles et créatives tunisiennes et dynamiques économiques.
        </p>
      </div>

      {/* Sector Pill Selector */}
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
        {ICC_SECTORS.map((sec) => {
          const isSelected = sec.name === selectedSectorName;
          const count = filteredActors.filter((a) => a.mainSector === sec.name).length;
          return (
            <button
              key={sec.name}
              onClick={() => setSelectedSectorName(sec.name)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all flex items-center gap-2 border ${
                isSelected
                  ? 'bg-slate-800 text-white border-teal-500 shadow-md'
                  : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sec.color }} />
              <span>{sec.name.split(',')[0]}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-slate-950 text-[10px] text-teal-300 font-mono">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Sector Focus Banner */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div
          className="absolute -right-10 -bottom-10 w-48 h-48 rounded-full opacity-10 pointer-events-none"
          style={{ backgroundColor: selectedSectorMeta?.color }}
        />
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: selectedSectorMeta?.color }}
            />
            <h2 className="text-xl font-bold text-white">{selectedSectorMeta?.name}</h2>
          </div>
          <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
            {selectedSectorMeta?.description}
          </p>
        </div>

        {/* Mini stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
          <div className="bg-slate-900/90 p-3.5 rounded-xl border border-slate-700">
            <div className="text-xs text-slate-400 font-semibold uppercase">Acteurs Recensés</div>
            <div className="text-2xl font-black text-white mt-1">{sectorStats.total}</div>
            <div className="text-[11px] text-teal-400 mt-0.5">{sectorStats.validated} validés</div>
          </div>

          <div className="bg-slate-900/90 p-3.5 rounded-xl border border-slate-700">
            <div className="text-xs text-slate-400 font-semibold uppercase">Entreprises & Startups</div>
            <div className="text-2xl font-black text-white mt-1">{sectorStats.privateCount}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Secteur privé marchand</div>
          </div>

          <div className="bg-slate-900/90 p-3.5 rounded-xl border border-slate-700">
            <div className="text-xs text-slate-400 font-semibold uppercase">Associations & Tiers-lieux</div>
            <div className="text-2xl font-black text-white mt-1">{sectorStats.nonProfitCount}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Société civile & collectifs</div>
          </div>

          <div className="bg-slate-900/90 p-3.5 rounded-xl border border-slate-700">
            <div className="text-xs text-slate-400 font-semibold uppercase">Établissements Publics</div>
            <div className="text-2xl font-black text-white mt-1">{sectorStats.publicCount}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Sous tutelle étatique</div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-2">
            Implantation géographique du secteur
          </h3>
          <EChartWrapper option={govChartOption} style={{ height: '300px' }} />
        </div>

        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-2">
            Modèles économiques pratiqués
          </h3>
          <EChartWrapper option={bmChartOption} style={{ height: '300px' }} />
        </div>
      </div>

      {/* Economic Intelligence Sector Performance Section (EI-07) */}
      <SectorEconomicAnalysis selectedSectorName={selectedSectorName} />

      {/* National Strategy Benchmark Context (Tfanen / MAC) */}
      {nationalContext.length > 0 && (
        <div className="bg-slate-800/80 border border-teal-500/30 rounded-2xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-teal-300 uppercase tracking-wider flex items-center gap-2">
              <BookMarked className="w-4 h-4" />
              Cadrage National de Référence (Feuille de Route Tfanen / MAC)
            </h3>
            <button
              onClick={() => setActiveTab('strategy')}
              className="text-[11px] font-bold text-teal-300 hover:underline self-start"
            >
              Ouvrir l&apos;Assise Stratégique complète →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {nationalContext.map((nat) => (
              <div key={nat.id} className="bg-slate-900/90 border border-slate-700 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{nat.officialName}</span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-950 text-cyan-300 border border-slate-800">
                    {nat.nat2009Codes.join(', ')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300">
                  Aides MAC 2019 :{' '}
                  <strong className="text-white">
                    {nat.publicFunding2019MillionTnd === null
                      ? 'Non isolé dans le tableau 2019'
                      : `${nat.publicFunding2019MillionTnd} M TND (${nat.publicFunding2019SharePct} %)`}
                  </strong>{' '}
                  • Intensité GAR : <span className="text-teal-300">{nat.roadmapIntensity}</span>
                </div>
                <div className="text-[11px] text-amber-300">Limite statistique : {nat.statisticalBlindSpots}</div>
                <ul className="list-disc list-inside text-[11px] text-slate-300 pt-1">
                  {nat.keyRoadmapMeasures.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actors in this sector */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider">
          Acteurs emblématiques dans le secteur ({sectorActors.length})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sectorActors.map((actor) => (
            <div
              key={actor.id}
              onClick={() => setSelectedActorForDetail(actor)}
              className="p-3 bg-slate-900/80 hover:bg-slate-900 rounded-xl border border-slate-700/70 hover:border-teal-500/60 cursor-pointer transition-all space-y-2 group"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-bold text-xs text-white group-hover:text-teal-300">
                  {actor.officialName}
                </span>
                <span className="text-[10px] text-slate-400 shrink-0">📍 {actor.governorate}</span>
              </div>
              <p className="text-[11px] text-slate-400 line-clamp-2">
                {actor.description || actor.subsector || 'Organisme culturel répertorié.'}
              </p>
              <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-slate-800">
                <span>{actor.organizationType.split('(')[0]}</span>
                <span className="text-teal-400 font-semibold flex items-center gap-1">
                  Voir <Eye className="w-2.5 h-2.5" />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Cross-sector Comparative Table */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider">
          Tableau Comparatif Intersectoriel ICC Tunisie
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-900 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-700">
              <tr>
                <th className="py-2.5 px-4">Secteur ICC</th>
                <th className="py-2.5 px-4 text-center">Effectif d'Acteurs</th>
                <th className="py-2.5 px-4 text-center">Part du Référentiel</th>
                <th className="py-2.5 px-4">Pôle Régional Dominant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {allSectorsSummary.map((sec) => (
                <tr key={sec.name} className="hover:bg-slate-750 transition-colors">
                  <td className="py-3 px-4 flex items-center gap-2 font-semibold text-white">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sec.color }} />
                    {sec.name}
                  </td>
                  <td className="py-3 px-4 text-center font-bold text-teal-400">{sec.count}</td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-20 bg-slate-900 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${sec.share}%`, backgroundColor: sec.color }}
                        />
                      </div>
                      <span className="text-[11px] font-mono text-slate-300">{sec.share}%</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-300 font-medium">{sec.topGovernorate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
