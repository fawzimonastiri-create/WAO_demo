import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { NationalReferenceStudy } from '../models/nationalStrategyTypes';
import { NationalStrategyService } from '../services/nationalStrategyService';
import { EChartWrapper } from '../components/EChartWrapper';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookMarked,
  CheckCircle2,
  Compass,
  Database,
  FilePlus2,
  GitBranch,
  Globe2,
  Landmark,
  Layers,
  Loader2,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';

export const NationalStrategyPage: React.FC = () => {
  const {
    actors,
    fundingMechanisms,
    relationships,
    createActor,
    createFundingMechanism,
    createRelationship,
    setActiveTab,
    refreshData,
  } = useApp();

  const [studies, setStudies] = useState<NationalReferenceStudy[]>([]);
  const [selectedStudyId, setSelectedStudyId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [subTab, setSubTab] = useState<'nomenclature' | 'gar' | 'governance' | 'methodology'>('nomenclature');
  const [showAddStudy, setShowAddStudy] = useState(false);
  const [newStudyTitle, setNewStudyTitle] = useState('');
  const [newStudyTerritory, setNewStudyTerritory] = useState('Tunisie');
  const [newStudyPeriod, setNewStudyPeriod] = useState('2026–2030');
  const [newStudyVision, setNewStudyVision] = useState('');
  const [newStudyDef, setNewStudyDef] = useState('');

  useEffect(() => {
    setLoading(true);
    NationalStrategyService.listStudies()
      .then((list) => {
        setStudies(list);
        if (list.length > 0) setSelectedStudyId(list[0].id);
      })
      .catch((err) => setStatusBanner({ ok: false, text: err.message }))
      .finally(() => setLoading(false));
  }, []);

  const study = useMemo(
    () => studies.find((s) => s.id === selectedStudyId) || studies[0] || null,
    [studies, selectedStudyId]
  );

  // Graphique 1 : Subventions publiques MAC 2019 (46,3 M TND)
  const subsidiesChartOption = useMemo(() => {
    if (!study) return null;
    const funded = study.officialSectors.filter((s) => typeof s.publicFunding2019MillionTnd === 'number');
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        formatter: (params: any) => {
          const item = Array.isArray(params) ? params[0] : params;
          const sec = funded[item.dataIndex];
          return `${sec.officialName}<br/><strong>${sec.publicFunding2019MillionTnd} M TND</strong> (${sec.publicFunding2019SharePct ?? 0} %)`;
        },
      },
      grid: { left: '3%', right: '5%', top: '8%', bottom: '8%', containLabel: true },
      xAxis: {
        type: 'value',
        name: 'M TND',
        axisLabel: { color: '#94a3b8', fontSize: 10 },
        splitLine: { lineStyle: { color: '#1e293b' } },
      },
      yAxis: {
        type: 'category',
        data: funded.map((s) => s.officialName),
        axisLabel: { color: '#cbd5e1', fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          data: funded.map((s) => ({
            value: s.publicFunding2019MillionTnd,
            itemStyle: {
              color: s.publicFunding2019MillionTnd === 0 ? '#f43f5e' : '#14b8a6',
              borderRadius: [0, 4, 4, 0],
            },
          })),
        },
      ],
    };
  }, [study]);

  // Graphique 2 : Chronogramme & Priorités GAR (108 activités)
  const garTimelineChartOption = useMemo(() => {
    if (!study || study.garEffects.length === 0) return null;
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis' },
      legend: {
        top: 0,
        textStyle: { color: '#cbd5e1', fontSize: 10 },
      },
      grid: { left: '3%', right: '3%', top: '16%', bottom: '8%', containLabel: true },
      xAxis: {
        type: 'category',
        data: study.garEffects.map((e) => `Effet ${e.number}`),
        axisLabel: { color: '#cbd5e1', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#94a3b8' },
        splitLine: { lineStyle: { color: '#1e293b' } },
      },
      series: [
        {
          name: '2022 (Urgence)',
          type: 'bar',
          stack: 'timeline',
          data: study.garEffects.map((e) => e.timelineDistribution.y2022),
          itemStyle: { color: '#10b981' },
        },
        {
          name: '2023 (Déploiement)',
          type: 'bar',
          stack: 'timeline',
          data: study.garEffects.map((e) => e.timelineDistribution.y2023),
          itemStyle: { color: '#06b6d4' },
        },
        {
          name: '2025 (Consolidation)',
          type: 'bar',
          stack: 'timeline',
          data: study.garEffects.map((e) => e.timelineDistribution.y2025),
          itemStyle: { color: '#8b5cf6' },
        },
        {
          name: '2030 (Long terme)',
          type: 'bar',
          stack: 'timeline',
          data: study.garEffects.map((e) => e.timelineDistribution.y2030),
          itemStyle: { color: '#f59e0b' },
        },
      ],
    };
  }, [study]);

  const handleSeedObservatory = async () => {
    setBusyMsg('Injection des institutions, dispositifs et relations dans l’Observatoire...');
    setStatusBanner(null);
    try {
      const seed = await NationalStrategyService.getObservatorySeedEntities();
      const existingActorNames = new Set(actors.map((a) => a.officialName.toLowerCase()));
      const existingFundNames = new Set(fundingMechanisms.map((f) => f.name.toLowerCase()));
      const existingRelKeys = new Set(
        relationships.map((r) => `${r.sourceActorName.toLowerCase()}|${r.targetActorName.toLowerCase()}`)
      );

      let addedActors = 0;
      let addedFunds = 0;
      let addedRels = 0;

      for (const a of seed.actors) {
        if (!existingActorNames.has(a.officialName.toLowerCase())) {
          await createActor(a, 'Assise Stratégique Tfanen/MAC');
          addedActors++;
        }
      }
      for (const f of seed.fundingMechanisms) {
        if (!existingFundNames.has(f.name.toLowerCase())) {
          await createFundingMechanism(f);
          addedFunds++;
        }
      }
      for (const r of seed.relationships) {
        const k = `${r.sourceActorName.toLowerCase()}|${r.targetActorName.toLowerCase()}`;
        if (!existingRelKeys.has(k)) {
          await createRelationship(r);
          addedRels++;
        }
      }
      await refreshData();
      setStatusBanner({
        ok: true,
        text: `Observatoire alimenté depuis l’étude : ${addedActors} acteur(s), ${addedFunds} dispositif(s) et ${addedRels} relation(s) ajoutés (sans doublon).`,
      });
    } catch (err: any) {
      setStatusBanner({ ok: false, text: err.message });
    } finally {
      setBusyMsg(null);
    }
  };

  const handleOpenMacroDossier = async () => {
    setBusyMsg('Initialisation du Dossier Chaîne de Valeur Macro (9 parties)...');
    setStatusBanner(null);
    try {
      await NationalStrategyService.seedMacroValueChainDossier();
      setActiveTab('ai-assistant');
    } catch (err: any) {
      setStatusBanner({ ok: false, text: err.message });
    } finally {
      setBusyMsg(null);
    }
  };

  const handleCreateStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudyTitle.trim()) return;
    setBusyMsg('Enregistrement de la nouvelle étude stratégique...');
    try {
      const saved = await NationalStrategyService.saveStudy({
        title: newStudyTitle.trim(),
        shortName: newStudyTitle.trim().slice(0, 60),
        territory: newStudyTerritory.trim() || 'Tunisie',
        referencePeriod: newStudyPeriod.trim() || '2026',
        visionGlobale: newStudyVision.trim() || 'Développement des Industries Culturelles et Créatives.',
        officialIccDefinition: newStudyDef.trim() || study?.officialIccDefinition || '',
        officialSectors: [],
        garEffects: [],
        interinstitutionalDependencies: [],
        methodologicalReservations: [],
      });
      setStudies((prev) => [...prev, saved]);
      setSelectedStudyId(saved.id);
      setShowAddStudy(false);
      setNewStudyTitle('');
      setNewStudyVision('');
      setNewStudyDef('');
      setStatusBanner({ ok: true, text: `Nouvelle étude « ${saved.shortName} » enregistrée dans l'Assise Stratégique.` });
    } catch (err: any) {
      setStatusBanner({ ok: false, text: err.message });
    } finally {
      setBusyMsg(null);
    }
  };

  if (loading) {
    return (
      <div className="p-10 flex items-center justify-center gap-3 text-slate-300 text-xs">
        <Loader2 className="w-5 h-5 animate-spin text-teal-400" />
        Chargement de l&apos;Assise Stratégique &amp; Référentiel National ICC...
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <BookMarked className="w-6 h-6 text-teal-400" />
            Assise Stratégique Nationale &amp; Référentiel GAR
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Socle documentaire officiel de l&apos;Observatoire : nomenclature des 11 filières, diagnostic empirique, subventions publiques et matrice GAR / GBO.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedStudyId}
            onChange={(e) => setSelectedStudyId(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
          >
            {studies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shortName}
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowAddStudy(!showAddStudy)}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg font-semibold flex items-center gap-1.5"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-cyan-400" />
            Accueillir une étude
          </button>
          <button
            onClick={handleSeedObservatory}
            disabled={busyMsg !== null}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-teal-500/40 text-teal-200 rounded-lg font-bold flex items-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5 text-teal-400" />
            Alimenter l&apos;Observatoire
          </button>
          <button
            onClick={handleOpenMacroDossier}
            disabled={busyMsg !== null}
            className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold flex items-center gap-1.5 shadow"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Dossier Macro (9 parties)
          </button>
        </div>
      </div>

      {busyMsg && (
        <div className="bg-slate-900 border border-teal-500/40 rounded-xl px-4 py-2.5 text-xs text-teal-300 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          {busyMsg}
        </div>
      )}

      {statusBanner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between ${
            statusBanner.ok
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {statusBanner.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertTriangle className="w-4 h-4 text-rose-400" />}
            {statusBanner.text}
          </span>
          <button onClick={() => setStatusBanner(null)} className="text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {showAddStudy && (
        <form onSubmit={handleCreateStudy} className="bg-slate-900 border border-cyan-500/40 rounded-2xl p-5 space-y-3 text-xs">
          <div className="font-bold text-white text-sm">Enregistrer une nouvelle étude stratégique de référence</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Titre complet de l'étude *"
              value={newStudyTitle}
              onChange={(e) => setNewStudyTitle(e.target.value)}
              className="md:col-span-2 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Territoire (ex: Tunisie, Sfax...)"
              value={newStudyTerritory}
              onChange={(e) => setNewStudyTerritory(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Période (ex: 2026–2030)"
              value={newStudyPeriod}
              onChange={(e) => setNewStudyPeriod(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Vision globale"
              value={newStudyVision}
              onChange={(e) => setNewStudyVision(e.target.value)}
              className="md:col-span-2 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Définition ou cadrage conceptuel clé"
            value={newStudyDef}
            onChange={(e) => setNewStudyDef(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddStudy(false)} className="px-3 py-1.5 text-slate-400">Annuler</button>
            <button type="submit" className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-bold">Enregistrer l&apos;étude</button>
          </div>
        </form>
      )}

      {study && (
        <>
          {/* Strategic Banner */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-teal-400">
                  {study.frameworkProgram}
                </div>
                <h2 className="text-lg font-bold text-white">{study.title}</h2>
                <p className="text-xs text-slate-300 leading-relaxed max-w-4xl">
                  <strong>Vision :</strong> {study.visionGlobale} — {study.officialIccDefinition}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-slate-900 border border-slate-700 text-[11px] text-slate-300 shrink-0">
                Période : {study.referencePeriod}
              </span>
            </div>

            {/* Empirical KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2">
              <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-3">
                <div className="text-[10px] uppercase font-semibold text-slate-400">Enquête terrain {study.empiricalSurvey.year}</div>
                <div className="text-2xl font-black text-white mt-0.5">{study.empiricalSurvey.respondentsCount}</div>
                <div className="text-[11px] text-teal-400">professionnels interrogés</div>
              </div>
              <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-3">
                <div className="text-[10px] uppercase font-semibold text-slate-400">Cadre juridique inadapté</div>
                <div className="text-2xl font-black text-amber-300 mt-0.5">{study.empiricalSurvey.inadequateLegalFrameworkPct} %</div>
                <div className="text-[11px] text-slate-400">
                  {study.empiricalSurvey.inadequateLegalBreakdown.stronglyAgreePct}% tout à fait · {study.empiricalSurvey.inadequateLegalBreakdown.moderatelyAgreePct}% moy.
                </div>
              </div>
              <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-3">
                <div className="text-[10px] uppercase font-semibold text-slate-400">Subventions dysfonctionnelles</div>
                <div className="text-2xl font-black text-rose-300 mt-0.5">{study.empiricalSurvey.dysfunctionalSubsidiesPct} %</div>
                <div className="text-[11px] text-slate-400">des répondants l&apos;attestent</div>
              </div>
              <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-3">
                <div className="text-[10px] uppercase font-semibold text-slate-400">Aides MAC analysées (2019)</div>
                <div className="text-2xl font-black text-white mt-0.5">{study.empiricalSurvey.analyzedDisbursedEnvelope2019MillionTnd} M TND</div>
                <div className="text-[11px] text-slate-400">sur ~{study.empiricalSurvey.annualStateBudgetApproxMillionTnd} M TND/an</div>
              </div>
              <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-3">
                <div className="text-[10px] uppercase font-semibold text-slate-400">Plan d&apos;action GAR</div>
                <div className="text-2xl font-black text-cyan-300 mt-0.5">
                  {study.garEffects.reduce((acc, e) => acc + e.totalActivities, 0)} activités
                </div>
                <div className="text-[11px] text-slate-400">5 Effets · 18 Produits · 22 P1</div>
              </div>
            </div>
          </div>

          {/* Charts */}
          {(subsidiesChartOption || garTimelineChartOption) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {subsidiesChartOption && (
                <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-teal-400" />
                    Aides publiques MAC décaissées 2019 (46,3 M TND) — 0 % Jeux vidéo &amp; Design
                  </h3>
                  <EChartWrapper option={subsidiesChartOption} style={{ height: '290px' }} />
                </div>
              )}
              {garTimelineChartOption && (
                <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-2">
                    <Target className="w-4 h-4 text-cyan-400" />
                    Chronogramme d&apos;exécution GAR 2022–2030 (108 activités par Effet)
                  </h3>
                  <EChartWrapper option={garTimelineChartOption} style={{ height: '290px' }} />
                </div>
              )}
            </div>
          )}

          {/* Sub-tabs */}
          <div className="flex flex-wrap gap-2 bg-slate-900 border border-slate-800 p-1.5 rounded-xl text-xs">
            {[
              { id: 'nomenclature', label: `Nomenclature Officielle (${study.officialSectors.length} filières)` },
              { id: 'gar', label: `Matrice GAR (${study.garEffects.length} Effets · 108 activités)` },
              { id: 'governance', label: 'Dépendances & Limites Méthodologiques' },
              { id: 'methodology', label: 'Protocole Phase 1 & Benchmark International' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as any)}
                className={`px-3.5 py-2 rounded-lg font-bold transition-all ${
                  subTab === t.id ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab 1: Nomenclature */}
          {subTab === 'nomenclature' && (
            <div className="space-y-4">
              <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-700 text-slate-400">
                      <th className="py-2 pr-3">Filière officielle (11)</th>
                      <th className="py-2 pr-3">Codes NAT 2009</th>
                      <th className="py-2 pr-3">Aides MAC 2019</th>
                      <th className="py-2 pr-3">Intensité GAR</th>
                      <th className="py-2">Mesures phares &amp; angle mort statistique</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {study.officialSectors.map((sec) => (
                      <tr key={sec.id} className="align-top hover:bg-slate-900/50">
                        <td className="py-3 pr-3">
                          <div className="font-bold text-white">{sec.officialName}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{sec.perimeterDescription}</div>
                        </td>
                        <td className="py-3 pr-3 font-mono text-[11px] text-cyan-300">
                          {sec.nat2009Codes.join(', ')}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          {sec.publicFunding2019MillionTnd === null ? (
                            <span className="text-slate-500">Non isolé</span>
                          ) : (
                            <span className="font-bold text-white">
                              {sec.publicFunding2019MillionTnd} M TND ({sec.publicFunding2019SharePct} %)
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-teal-300">
                            {sec.roadmapIntensity}
                          </span>
                        </td>
                        <td className="py-3 space-y-1">
                          <ul className="list-disc list-inside text-slate-200 text-[11px]">
                            {sec.keyRoadmapMeasures.map((m, i) => (
                              <li key={i}>{m}</li>
                            ))}
                          </ul>
                          <div className="text-[10px] text-amber-300">Limite INS/NAT : {sec.statisticalBlindSpots}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {study.explicitExclusions.length > 0 && (
                <div className="bg-amber-950/30 border border-amber-500/30 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-bold text-amber-300 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4" />
                    Frontières explicites du champ conceptuel tunisien
                  </div>
                  {study.explicitExclusions.map((ex, i) => (
                    <div key={i} className="text-slate-200">
                      <strong>{ex.domain}</strong> (Tutelle : {ex.governingAuthority}) — {ex.rationale}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: GAR */}
          {subTab === 'gar' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {study.scoringMethodology.priorityThresholds.map((p) => (
                  <div key={p.code} className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-1">
                    <div className="font-bold text-teal-400">{p.label}</div>
                    <div className="text-xl font-black text-white">{p.count} activités</div>
                    <div className="text-[11px] text-slate-400">{p.rule}</div>
                  </div>
                ))}
              </div>

              {study.garEffects.map((eff) => (
                <div key={eff.id} className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">
                      Effet {eff.number} : {eff.title}
                    </h3>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-300">{eff.totalActivities} activités</span>
                      <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300">P1: {eff.priorityDistribution.p1}</span>
                      <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300">P2: {eff.priorityDistribution.p2}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">P3: {eff.priorityDistribution.p3}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {eff.products.map((prod) => (
                      <div key={prod.code} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5">
                        <div className="font-bold text-cyan-300">
                          Produit {prod.code} — {prod.title}
                        </div>
                        <ul className="list-disc list-inside text-slate-300 text-[11px] space-y-0.5">
                          {prod.keyMeasures.map((m, i) => (
                            <li key={i}>{m}</li>
                          ))}
                        </ul>
                        <div className="text-[10px] text-slate-400">
                          Pilotes : {prod.leadInstitutions.join(', ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Tab 3: Governance & Reservations */}
          {subTab === 'governance' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-rose-400" />
                  Dépendances interministérielles critiques (&gt;50 % des activités)
                </h3>
                {study.interinstitutionalDependencies.map((dep) => (
                  <div key={dep.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{dep.externalAuthority}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300">
                        Risque {dep.riskLevel}
                      </span>
                    </div>
                    <div className="text-slate-300">Leviers : {dep.criticalLevers.join(' · ')}</div>
                    <div className="text-[11px] text-amber-300">Impact : {dep.blockedProductsOrReforms.join(', ')}</div>
                  </div>
                ))}
              </div>

              <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  Limites méthodologiques &amp; réserves consignées
                </h3>
                {study.methodologicalReservations.map((res) => (
                  <div key={res.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
                    <div className="text-[10px] font-bold uppercase text-amber-400">{res.category}</div>
                    <div className="font-bold text-white">{res.title}</div>
                    <p className="text-slate-300">{res.description}</p>
                    <div className="text-[11px] text-emerald-300">Condition de levée : {res.mitigationCondition}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 4: Methodology */}
          {subTab === 'methodology' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-2">
                <h3 className="font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-teal-400" />
                  5 Sources Phase 1
                </h3>
                <ul className="list-disc list-inside text-slate-300 space-y-1">
                  {study.empiricalSurvey.phase1SourcesSummary.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-2">
                <h3 className="font-bold text-white flex items-center gap-2">
                  <Compass className="w-4 h-4 text-cyan-400" />
                  6 Modèles de classification analysés
                </h3>
                <ul className="list-disc list-inside text-slate-300 space-y-1">
                  {study.theoreticalModelsBenchmarked.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-2">
                <h3 className="font-bold text-white flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-emerald-400" />
                  Benchmark 12 pays
                </h3>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {study.countriesBenchmarked.map((c) => (
                    <span key={c} className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
