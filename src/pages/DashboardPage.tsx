import React, { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { EChartWrapper } from '../components/EChartWrapper';
import { ICC_SECTORS, GOVERNORATES } from '../models/constants';
import {
  Users,
  Grid,
  Building,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  AlertTriangle,
  Upload,
  PlusCircle,
  Map,
  ShieldCheck,
  FileSpreadsheet,
  ArrowRight,
} from 'lucide-react';
import { EconomicOverviewSection } from '../components/EconomicOverviewSection';

export const DashboardPage: React.FC = () => {
  const { filteredActors, actors, news, qualityIssues, setActiveTab, filterDemo, setFilterDemo } = useApp();

  // Metrics
  const metrics = useMemo(() => {
    const total = filteredActors.length;
    const validated = filteredActors.filter((a) => a.validationStatus === 'Validé').length;
    const pending = filteredActors.filter((a) => a.validationStatus === 'En attente').length;
    const newRecords = filteredActors.filter((a) => a.validationStatus === 'Nouveau').length;
    const demoCount = actors.filter((a) => a.isDemoData).length;
    const realCount = actors.filter((a) => !a.isDemoData).length;

    // Distinct sectors represented
    const sectorSet = new Set(filteredActors.map((a) => a.mainSector));
    const coveredSectorsCount = sectorSet.size;

    // Physical infrastructures / spaces / centers
    const infrastructuresCount = filteredActors.filter(
      (a) =>
        a.organizationType === 'Établissement public / Ministère / Centre' ||
        a.organizationType === "Collectif d'artistes / Tiers-lieu" ||
        a.mainSector === 'Tiers-lieux & Fablabs culturels' ||
        a.mainSector === 'Patrimoine culturel & Musées'
    ).length;

    // Projects & events from news + ecosystem
    const eventsCount = news.length;

    return {
      total,
      validated,
      pending,
      newRecords,
      demoCount,
      realCount,
      coveredSectorsCount,
      infrastructuresCount,
      eventsCount,
    };
  }, [filteredActors, actors, news]);

  // Chart 1: Actors by Sector
  const sectorChartOption = useMemo(() => {
    const counts: Record<string, number> = {};
    ICC_SECTORS.forEach((s) => {
      counts[s.name] = 0;
    });
    filteredActors.forEach((a) => {
      if (counts[a.mainSector] !== undefined) {
        counts[a.mainSector]++;
      } else {
        counts[a.mainSector] = 1;
      }
    });

    const data = ICC_SECTORS.map((s) => ({
      name: s.name.split(',')[0],
      fullName: s.name,
      value: counts[s.name] || 0,
      itemStyle: { color: s.color },
    })).sort((a, b) => a.value - b.value);

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: any) => {
          const item = params[0];
          return `<div style="font-size:12px; font-weight:600;">${item.name}</div><div style="color:#0ea5e9;">${item.value} acteurs enregistrés</div>`;
        },
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '3%',
        top: '6%',
        containLabel: true,
      },
      xAxis: {
        type: 'value',
        axisLine: { lineStyle: { color: '#475569' } },
        splitLine: { lineStyle: { color: '#1e293b' } },
        axisLabel: { color: '#94a3b8' },
      },
      yAxis: {
        type: 'category',
        data: data.map((d) => d.name),
        axisLine: { lineStyle: { color: '#475569' } },
        axisLabel: { color: '#cbd5e1', fontSize: 11 },
      },
      series: [
        {
          name: 'Acteurs',
          type: 'bar',
          data: data,
          barWidth: '60%',
          itemStyle: { borderRadius: [0, 4, 4, 0] },
        },
      ],
    };
  }, [filteredActors]);

  // Chart 2: Geographic Distribution (Governorates)
  const governorateChartOption = useMemo(() => {
    const counts: Record<string, number> = {};
    GOVERNORATES.forEach((g) => {
      counts[g.name] = 0;
    });
    filteredActors.forEach((a) => {
      counts[a.governorate] = (counts[a.governorate] || 0) + 1;
    });

    const sorted = Object.entries(counts)
      .map(([name, count]) => ({ name, value: count }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10); // top 10

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        formatter: '{b}: <b>{c}</b> acteurs',
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '12%',
        top: '10%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: sorted.map((s) => s.name),
        axisLine: { lineStyle: { color: '#475569' } },
        axisLabel: { color: '#cbd5e1', rotate: 30, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#1e293b' } },
        axisLabel: { color: '#94a3b8' },
      },
      series: [
        {
          type: 'bar',
          data: sorted.map((s) => s.value),
          itemStyle: {
            color: '#14b8a6', // teal-500
            borderRadius: [4, 4, 0, 0],
          },
        },
      ],
    };
  }, [filteredActors]);

  // Chart 3: Organization Type breakdown (Donut)
  const orgTypeChartOption = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredActors.forEach((a) => {
      const type = a.organizationType || 'Autre';
      counts[type] = (counts[type] || 0) + 1;
    });

    const data = Object.entries(counts).map(([name, value]) => ({
      name: name.split('(')[0].trim(),
      value,
    }));

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c} ({d}%)',
      },
      legend: {
        orient: 'vertical',
        right: '5%',
        top: 'middle',
        textStyle: { color: '#cbd5e1', fontSize: 11 },
      },
      series: [
        {
          name: 'Type d\'organisation',
          type: 'pie',
          radius: ['45%', '70%'],
          center: ['35%', '50%'],
          avoidLabelOverlap: false,
          itemStyle: {
            borderRadius: 6,
            borderColor: '#0f172a',
            borderWidth: 2,
          },
          label: { show: false },
          emphasis: {
            label: {
              show: true,
              fontSize: 12,
              fontWeight: 'bold',
              color: '#ffffff',
            },
          },
          data,
        },
      ],
    };
  }, [filteredActors]);

  // Chart 4: Validation Status
  const validationChartOption = useMemo(() => {
    const valCount = filteredActors.filter((a) => a.validationStatus === 'Validé').length;
    const penCount = filteredActors.filter((a) => a.validationStatus === 'En attente').length;
    const newCount = filteredActors.filter((a) => a.validationStatus === 'Nouveau').length;
    const rejCount = filteredActors.filter((a) => a.validationStatus === 'Rejeté').length;

    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'item' },
      series: [
        {
          name: 'Statut',
          type: 'pie',
          radius: '65%',
          center: ['50%', '50%'],
          data: [
            { value: valCount, name: 'Validés', itemStyle: { color: '#10b981' } },
            { value: penCount, name: 'En attente', itemStyle: { color: '#f59e0b' } },
            { value: newCount, name: 'Nouveaux', itemStyle: { color: '#6366f1' } },
            { value: rejCount, name: 'Rejetés', itemStyle: { color: '#ef4444' } },
          ],
          label: {
            color: '#cbd5e1',
            fontSize: 11,
            formatter: '{b}: {c}',
          },
        },
      ],
    };
  }, [filteredActors]);

  // Chart 5: Timeline Data Collection
  const collectionTimelineOption = useMemo(() => {
    const monthlyCounts: Record<string, number> = {};
    filteredActors.forEach((a) => {
      const month = (a.collectionDate || '2024-01').substring(0, 7);
      monthlyCounts[month] = (monthlyCounts[month] || 0) + 1;
    });

    const sortedMonths = Object.keys(monthlyCounts).sort();
    const values = sortedMonths.map((m) => monthlyCounts[m]);

    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis' },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '8%',
        top: '12%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: sortedMonths.length > 0 ? sortedMonths : ['2024-01', '2024-02', '2024-03', '2024-04'],
        axisLine: { lineStyle: { color: '#475569' } },
        axisLabel: { color: '#94a3b8' },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#1e293b' } },
        axisLabel: { color: '#94a3b8' },
      },
      series: [
        {
          name: 'Entrées collectées',
          type: 'line',
          smooth: true,
          data: values.length > 0 ? values : [5, 8, 4, 3],
          lineStyle: { color: '#06b6d4', width: 3 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(6, 182, 212, 0.4)' },
                { offset: 1, color: 'rgba(6, 182, 212, 0.0)' },
              ],
            },
          },
          itemStyle: { color: '#06b6d4' },
        },
      ],
    };
  }, [filteredActors]);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header Banner & Demo data separation */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border border-slate-700/80 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-teal-500/10 via-transparent to-transparent pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/10 text-teal-300 border border-teal-500/30 text-xs font-semibold mb-2">
              <ShieldCheck className="w-3.5 h-3.5" />
              Observatoire National des Industries Culturelles & Créatives (ICC)
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight">
              Tableau de bord de veille & cartographie
            </h1>
            <p className="text-slate-400 text-sm mt-1 max-w-2xl">
              Indicateurs statistiques consolidés sur les infrastructures culturelles, entreprises créatives, associations
              et collectifs répertoriés à travers les 24 gouvernorats tunisiens.
            </p>
          </div>

          {/* Demonstration Data Separation Toggle */}
          <div className="bg-slate-950/80 border border-slate-700 p-2.5 rounded-xl flex flex-col gap-1.5 shrink-0">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Segmentation des données :
            </span>
            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
              <button
                onClick={() => setFilterDemo('all')}
                className={`px-3 py-1 text-xs rounded-md font-medium transition-all ${
                  filterDemo === 'all' ? 'bg-teal-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Toutes ({metrics.total})
              </button>
              <button
                onClick={() => setFilterDemo('real-only')}
                className={`px-3 py-1 text-xs rounded-md font-medium transition-all ${
                  filterDemo === 'real-only'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Contributions terrain ({metrics.realCount})
              </button>
              <button
                onClick={() => setFilterDemo('demo-only')}
                className={`px-3 py-1 text-xs rounded-md font-medium transition-all ${
                  filterDemo === 'demo-only'
                    ? 'bg-amber-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Jeu Démo ({metrics.demoCount})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Primary KPI Grid (7 indicators as requested) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {/* Total Actors */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase">Acteurs ICC</span>
            <Users className="w-4 h-4 text-teal-400" />
          </div>
          <div className="text-2xl font-black text-white">{metrics.total}</div>
          <div className="text-[11px] text-teal-400/90 mt-1 font-medium">Répertoriés</div>
        </div>

        {/* ICC Sectors */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase">Secteurs ICC</span>
            <Grid className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-black text-white">{metrics.coveredSectorsCount} / 10</div>
          <div className="text-[11px] text-cyan-400/90 mt-1 font-medium">Actifs en Tunisie</div>
        </div>

        {/* Infrastructures */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase">Infrastructures</span>
            <Building className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-white">{metrics.infrastructuresCount}</div>
          <div className="text-[11px] text-amber-400/90 mt-1 font-medium">Lieux physiques</div>
        </div>

        {/* Projects & Events */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase">Projets & Veille</span>
            <CalendarCheck className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-white">{metrics.eventsCount}</div>
          <div className="text-[11px] text-purple-400/90 mt-1 font-medium">Appels & festivals</div>
        </div>

        {/* Validated records */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase">Validés</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">{metrics.validated}</div>
          <div className="text-[11px] text-slate-400 mt-1 font-medium">Certifiés par l'équipe</div>
        </div>

        {/* Awaiting validation */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase">En attente</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-400">{metrics.pending}</div>
          <div className="text-[11px] text-slate-400 mt-1 font-medium">À instruire</div>
        </div>

        {/* New records */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase">Nouveaux</span>
            <Sparkles className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-black text-indigo-400">{metrics.newRecords}</div>
          <div className="text-[11px] text-slate-400 mt-1 font-medium">Récents</div>
        </div>
      </div>

      {/* Quick Action Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <button
          onClick={() => setActiveTab('map')}
          className="flex items-center justify-between p-3.5 bg-slate-800/70 hover:bg-slate-800 border border-slate-700 rounded-xl text-left transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-500/20 text-teal-400 flex items-center justify-center">
              <Map className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white group-hover:text-teal-300">Carte Interactive</div>
              <div className="text-[11px] text-slate-400">Visualiser les acteurs par région</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-teal-400 transition-transform group-hover:translate-x-1" />
        </button>

        <button
          onClick={() => setActiveTab('collect')}
          className="flex items-center justify-between p-3.5 bg-slate-800/70 hover:bg-slate-800 border border-slate-700 rounded-xl text-left transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white group-hover:text-emerald-300">Nouvel Acteur</div>
              <div className="text-[11px] text-slate-400">Enregistrer une contribution</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition-transform group-hover:translate-x-1" />
        </button>

        <button
          onClick={() => setActiveTab('import')}
          className="flex items-center justify-between p-3.5 bg-slate-800/70 hover:bg-slate-800 border border-slate-700 rounded-xl text-left transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white group-hover:text-cyan-300">Importer Excel / CSV</div>
              <div className="text-[11px] text-slate-400">Chargement en masse avec mapping</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 transition-transform group-hover:translate-x-1" />
        </button>

        <button
          onClick={() => setActiveTab('admin')}
          className="flex items-center justify-between p-3.5 bg-slate-800/70 hover:bg-slate-800 border border-slate-700 rounded-xl text-left transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white group-hover:text-amber-300">Qualité des Données</div>
              <div className="text-[11px] text-slate-400">{qualityIssues.length} anomalies détectées</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400 transition-transform group-hover:translate-x-1" />
        </button>
      </div>

      {/* Economic Intelligence Overview Section (EI-07) */}
      <EconomicOverviewSection
        onNavigateToSectors={() => setActiveTab('sectors')}
        onNavigateToReports={() => setActiveTab('reports')}
      />

      {/* Interactive Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Actors by Sector */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Acteurs par Secteur ICC</h3>
              <p className="text-xs text-slate-400">Distribution par branche d'activité créative</p>
            </div>
            <span className="text-xs text-teal-400 font-semibold">{metrics.total} acteurs</span>
          </div>
          <EChartWrapper option={sectorChartOption} style={{ height: '340px' }} />
        </div>

        {/* Geographic Distribution (Top Governorates) */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Distribution Géographique (Top 10 Gouvernorats)
              </h3>
              <p className="text-xs text-slate-400">Acteurs par région administrative</p>
            </div>
            <button
              onClick={() => setActiveTab('map')}
              className="text-xs text-teal-400 hover:underline flex items-center gap-1 font-medium"
            >
              Voir sur la carte ➔
            </button>
          </div>
          <EChartWrapper option={governorateChartOption} style={{ height: '340px' }} />
        </div>
      </div>

      {/* Interactive Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Actors by Org Type */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg">
          <div className="mb-2">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Typologie d'Organisations</h3>
            <p className="text-xs text-slate-400">Statuts et formes juridiques</p>
          </div>
          <EChartWrapper option={orgTypeChartOption} style={{ height: '280px' }} />
        </div>

        {/* Validation Status */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg">
          <div className="mb-2">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Statut de Validation</h3>
            <p className="text-xs text-slate-400">Flux d'homologation des fiches</p>
          </div>
          <EChartWrapper option={validationChartOption} style={{ height: '280px' }} />
        </div>

        {/* Data Collection Timeline */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg">
          <div className="mb-2">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Collecte dans le temps</h3>
            <p className="text-xs text-slate-400">Évolution mensuelle des enregistrements</p>
          </div>
          <EChartWrapper option={collectionTimelineOption} style={{ height: '280px' }} />
        </div>
      </div>
    </div>
  );
};
