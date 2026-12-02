import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ICCActor,
  Governorate,
  ICCSector,
  OrganizationType,
  LegalStatus,
  BusinessModel,
  GeographicPrecision,
  ProjectEvent,
  InitiativeTypology,
  InitiativeRecurrence,
} from '../models/types';
import {
  ICC_SECTORS,
  GOVERNORATES,
  INITIATIVE_TYPES,
  INITIATIVE_RECURRENCES,
} from '../models/constants';
import { geocodeAddress, GeocodeResponse } from '../services/geocodingService';
import { DraggableGeoPreviewMap } from '../components/DraggableGeoPreviewMap';
import { ActorForm } from '../components/ActorForm';
import {
  PlusCircle,
  Save,
  CheckCircle2,
  Building,
  MapPin,
  AlertTriangle,
  Sparkles,
  Calendar,
  Search,
  Loader2,
  Navigation,
} from 'lucide-react';

type CollectionMode = 'actor' | 'initiative';

export const DataCollectionPage: React.FC = () => {
  const {
    actors,
    createActor,
    createProjectEvent,
    setActiveTab,
    setSelectedActorForDetail,
  } = useApp();

  const [collectionMode, setCollectionMode] = useState<CollectionMode>('actor');

  // =========================================================================
  // 1. FICHE ACTEUR ICC STATE (via Unified ActorForm)
  // =========================================================================
  const [actorFormResetKey, setActorFormResetKey] = useState(0);
  const [savingActor, setSavingActor] = useState(false);
  const [successSubmitted, setSuccessSubmitted] = useState<ICCActor | null>(null);

  // =========================================================================
  // 2. FICHE INITIATIVE CULTURELLE STATE
  // =========================================================================
  const [initTitle, setInitTitle] = useState('');
  const [initType, setInitType] = useState<InitiativeTypology>('Festival');
  const [initSectors, setInitSectors] = useState<ICCSector[]>(['Musique, Spectacle vivant & Théâtre']);
  const [initDescription, setInitDescription] = useState('');
  const [promoterQuery, setPromoterQuery] = useState('');
  const [selectedPromoterId, setSelectedPromoterId] = useState<string>('');
  const [showPromoterDropdown, setShowPromoterDropdown] = useState(false);
  const [initRecurrence, setInitRecurrence] = useState<InitiativeRecurrence>('Annuel');
  const [initStartDate, setInitStartDate] = useState('');
  const [initEndDate, setInitEndDate] = useState('');
  const [initPeriod, setInitPeriod] = useState('');
  const [initGovernorate, setInitGovernorate] = useState<Governorate>('Tunis');
  const [initDelegation, setInitDelegation] = useState('');
  const [initAddress, setInitAddress] = useState('');
  const [initLat, setInitLat] = useState<number | undefined>(undefined);
  const [initLng, setInitLng] = useState<number | undefined>(undefined);
  const [initGeoPrecision, setInitGeoPrecision] = useState<GeographicPrecision>('unknown');
  const [initSourceUrl, setInitSourceUrl] = useState('');
  const [initGeocodeStatus, setInitGeocodeStatus] = useState<GeocodeResponse | null>(null);
  const [geocodingInit, setGeocodingInit] = useState(false);
  const [initErrors, setInitErrors] = useState<Record<string, string>>({});
  const [successInitiative, setSuccessInitiative] = useState<ProjectEvent | null>(null);

  const initGeoTimerRef = useRef<number | null>(null);

  const matchingPromoters = useMemo(() => {
    const q = promoterQuery.trim().toLowerCase();
    const list = q
      ? actors.filter(
          (a) =>
            a.officialName.toLowerCase().includes(q) ||
            (a.alternativeName && a.alternativeName.toLowerCase().includes(q)) ||
            a.governorate.toLowerCase().includes(q)
        )
      : actors;
    return list.slice(0, 12);
  }, [actors, promoterQuery]);

  // Helper to get active preview coordinates (either geocoded/adjusted or governorate centroid)
  const getPreviewCoords = (
    lat: number | undefined,
    lng: number | undefined,
    gov: Governorate | undefined
  ) => {
    if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
      return { lat, lng };
    }
    const g = GOVERNORATES.find((x) => x.name === gov) || GOVERNORATES[0];
    return { lat: g.centroidLat, lng: g.centroidLng };
  };

  // =========================================================================
  // AUTOMATIC NOMINATIM GEOCODING (INITIATIVE)
  // =========================================================================
  const runInitiativeGeocode = async (
    address?: string,
    delegation?: string,
    governorate?: Governorate
  ) => {
    if (!address?.trim() && !delegation?.trim()) return;
    setGeocodingInit(true);
    try {
      const res = await geocodeAddress({ address, delegation, governorate });
      setInitGeocodeStatus(res);
      setInitLat(res.latitude);
      setInitLng(res.longitude);
      setInitGeoPrecision(res.geoPrecision);
    } catch {
      const govMeta =
        GOVERNORATES.find((g) => g.name === (governorate || 'Tunis')) || GOVERNORATES[0];
      setInitGeocodeStatus({
        found: false,
        latitude: govMeta.centroidLat,
        longitude: govMeta.centroidLng,
        geoPrecision: 'governorate_centroid',
        isFallbackCentroid: true,
        consolidationAlert: true,
        provider: 'governorate_centroid_fallback',
        displayName: `Barycentre — ${govMeta.name}`,
        queryUsed: address || govMeta.name,
        message: `Adresse non reconnue : barycentre (${govMeta.name}) assigné avec alerte consolidation.`,
      });
      setInitLat(govMeta.centroidLat);
      setInitLng(govMeta.centroidLng);
      setInitGeoPrecision('governorate_centroid');
    } finally {
      setGeocodingInit(false);
    }
  };

  useEffect(() => {
    if (collectionMode !== 'initiative') return;
    if (!initAddress.trim() || initAddress.trim().length < 5) return;
    if (initGeoTimerRef.current) window.clearTimeout(initGeoTimerRef.current);
    initGeoTimerRef.current = window.setTimeout(() => {
      runInitiativeGeocode(initAddress, initDelegation, initGovernorate);
    }, 900);
    return () => {
      if (initGeoTimerRef.current) window.clearTimeout(initGeoTimerRef.current);
    };
  }, [initAddress, initDelegation, initGovernorate, collectionMode]);

  // =========================================================================
  // HANDLERS: ACTOR (via Unified ActorForm)
  // =========================================================================
  const handleResetActorForm = () => {
    setActorFormResetKey((k) => k + 1);
    setSuccessSubmitted(null);
  };

  // =========================================================================
  // HANDLERS: INITIATIVE CULTURELLE
  // =========================================================================
  const toggleInitiativeSector = (sec: ICCSector) => {
    setInitSectors((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec]
    );
  };

  const handleSubmitInitiative = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!initTitle.trim()) {
      errs.title = "Le nom de l'initiative / événement est obligatoire.";
    }
    if (initSectors.length === 0) {
      errs.sectors = 'Sélectionnez au moins une filière ICC concernée.';
    }
    setInitErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const govMeta = GOVERNORATES.find((g) => g.name === initGovernorate) || GOVERNORATES[0];
    const hasCustomCoords =
      typeof initLat === 'number' &&
      typeof initLng === 'number' &&
      !Number.isNaN(initLat) &&
      !Number.isNaN(initLng);

    const newInitiative: ProjectEvent = {
      id: `init-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: initTitle.trim(),
      eventType: initType,
      organizerActorId: selectedPromoterId || undefined,
      organizerName: promoterQuery.trim() || 'Porteur de projet à préciser',
      sectors: initSectors,
      governorates: [initGovernorate],
      governorate: initGovernorate,
      delegation: initDelegation.trim() || undefined,
      address: initAddress.trim() || undefined,
      venue: initAddress.trim() || undefined,
      latitude: hasCustomCoords ? initLat : govMeta.centroidLat,
      longitude: hasCustomCoords ? initLng : govMeta.centroidLng,
      geoPrecision: hasCustomCoords ? initGeoPrecision : 'governorate_centroid',
      startDate: initStartDate || undefined,
      endDate: initEndDate || undefined,
      programmingPeriod: initPeriod.trim() || undefined,
      periodicity: initRecurrence,
      status: 'En préparation',
      validationStatus: 'En attente',
      description: initDescription.trim(),
      sourceUrl: initSourceUrl.trim() || undefined,
      history: [
        {
          id: `hp-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: 'creation',
          author: 'Contributeur ICC',
          details: 'Création initiale de la Fiche Initiative Culturelle',
        },
      ],
    };

    await createProjectEvent(newInitiative);
    setSuccessInitiative(newInitiative);
  };

  const handleResetInitiative = () => {
    setInitTitle('');
    setInitType('Festival');
    setInitSectors(['Musique, Spectacle vivant & Théâtre']);
    setInitDescription('');
    setPromoterQuery('');
    setSelectedPromoterId('');
    setInitRecurrence('Annuel');
    setInitStartDate('');
    setInitEndDate('');
    setInitPeriod('');
    setInitGovernorate('Tunis');
    setInitDelegation('');
    setInitAddress('');
    setInitLat(undefined);
    setInitLng(undefined);
    setInitGeoPrecision('unknown');
    setInitSourceUrl('');
    setInitGeocodeStatus(null);
    setInitErrors({});
    setSuccessInitiative(null);
  };

  const initPreviewCoords = getPreviewCoords(initLat, initLng, initGovernorate);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <PlusCircle className="w-6 h-6 text-emerald-400" />
            Collecte de Données — Référentiel Unifié ICC
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Modèles standardisés Acteur ICC & Initiative Culturelle avec géodétection GPS OpenStreetMap Nominatim.
          </p>
        </div>

        <div className="inline-flex bg-slate-900 border border-slate-700 rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={() => setCollectionMode('actor')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              collectionMode === 'actor'
                ? 'bg-teal-500 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            Fiche Acteur ICC
          </button>
          <button
            type="button"
            onClick={() => setCollectionMode('initiative')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              collectionMode === 'initiative'
                ? 'bg-indigo-500 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Fiche Initiative Culturelle
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODE 1 : FICHE ACTEUR ICC                                             */}
      {/* ===================================================================== */}
      {collectionMode === 'actor' && (
        <>
          {successSubmitted && (
            <div className="bg-emerald-950/70 border border-emerald-500/50 rounded-2xl p-6 text-emerald-200 shadow-xl space-y-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <span>Acteur enregistré avec succès !</span>
                    <span
                      className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                        successSubmitted.validationStatus === 'Validé'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}
                    >
                      {successSubmitted.validationStatus === 'Validé'
                        ? `Zero-Touch Auto-Validé (${successSubmitted.qualityScore ?? 100}%)`
                        : `En attente de consolidation (${successSubmitted.qualityScore ?? 0}%)`}
                    </span>
                  </h3>
                  <p className="text-xs text-emerald-300">
                    L'acteur <strong>{successSubmitted.officialName}</strong> ({successSubmitted.governorate}) a été sauvegardé (précision :{' '}
                    <strong>« {successSubmitted.geoPrecision} »</strong>) et placé sur la carte.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedActorForDetail(successSubmitted)}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Consulter la fiche créée
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('map')}
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Voir sur la cartographie
                </button>
                <button
                  type="button"
                  onClick={handleResetActorForm}
                  className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Ajouter un autre acteur
                </button>
              </div>
            </div>
          )}

          <ActorForm
            mode="create"
            key={actorFormResetKey}
            saving={savingActor}
            onSave={async (patch, meta) => {
              setSavingActor(true);
              try {
                const created = await createActor(
                  {
                    ...patch,
                    isDemoData: false,
                    dataProvenance: 'contributed',
                    acquisitionMethod: 'manual_contribution',
                    sourceAcquisition: 'manual_creation',
                  },
                  meta.contributorName
                );
                setSuccessSubmitted(created);
              } finally {
                setSavingActor(false);
              }
            }}
          />
        </>
      )}

      {/* ===================================================================== */}
      {/* MODE 2 : FICHE INITIATIVE CULTURELLE                                  */}
      {/* ===================================================================== */}
      {collectionMode === 'initiative' && (
        <>
          {successInitiative && (
            <div className="bg-indigo-950/70 border border-indigo-500/50 rounded-2xl p-6 text-indigo-100 shadow-xl space-y-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-white">
                    Fiche Initiative Culturelle enregistrée !
                  </h3>
                  <p className="text-xs text-indigo-200">
                    <strong>{successInitiative.title}</strong> ({successInitiative.eventType} •{' '}
                    {successInitiative.governorate}) — Porteur :{' '}
                    <strong>{successInitiative.organizerName}</strong>.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('map')}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Afficher dans la Couche Initiatives (Cartographie)
                </button>
                <button
                  type="button"
                  onClick={handleResetInitiative}
                  className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Nouvelle initiative culturelle
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmitInitiative} className="space-y-6">
            {/* 1. Identité de l'Initiative */}
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-lg space-y-4">
              <div className="flex items-center gap-2 text-white font-bold text-sm border-b border-slate-700 pb-3">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <span>1. Identité de l'Initiative Culturelle</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Nom de l'initiative / événement *
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Festival International des Arts Numériques de Carthage"
                    value={initTitle}
                    onChange={(e) => setInitTitle(e.target.value)}
                    className={`w-full bg-slate-900 border rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 ${
                      initErrors.title ? 'border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {initErrors.title && (
                    <span className="text-rose-400 text-[11px] mt-1 block">{initErrors.title}</span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Typologie *</label>
                  <select
                    aria-label="Typologie d'initiative"
                    value={initType}
                    onChange={(e) => setInitType(e.target.value as InitiativeTypology)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                  >
                    {INITIATIVE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Filière(s) ICC concernée(s) *
                </label>
                <div className="flex flex-wrap gap-2">
                  {ICC_SECTORS.map((sec) => {
                    const active = initSectors.includes(sec.name);
                    return (
                      <button
                        key={sec.name}
                        type="button"
                        onClick={() => toggleInitiativeSector(sec.name)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-500/25 text-indigo-200 border-indigo-400'
                            : 'bg-slate-900 text-slate-400 border-slate-700 hover:border-slate-600'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {sec.name}
                      </button>
                    );
                  })}
                </div>
                {initErrors.sectors && (
                  <span className="text-rose-400 text-[11px] mt-1 block">{initErrors.sectors}</span>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Description / Objectifs
                </label>
                <textarea
                  rows={3}
                  placeholder="Objectifs artistiques, public visé, impact territorial, partenaires..."
                  value={initDescription}
                  onChange={(e) => setInitDescription(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* 2. Gouvernance & Liaison Acteur + 3. Temporalité */}
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-lg space-y-4">
              <div className="flex items-center gap-2 text-white font-bold text-sm border-b border-slate-700 pb-3">
                <Calendar className="w-4 h-4 text-amber-400" />
                <span>2. Gouvernance (Porteur de Projet) & Temporalité</span>
              </div>

              {/* Dynamic autocomplete Porteur de projet */}
              <div className="relative">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Porteur de projet (Relation vers la base Acteurs ICC)
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Rechercher un acteur ICC existant (ex: L'Art Rue, CNCI, El Jem)..."
                    value={promoterQuery}
                    onFocus={() => setShowPromoterDropdown(true)}
                    onChange={(e) => {
                      setPromoterQuery(e.target.value);
                      setSelectedPromoterId('');
                      setShowPromoterDropdown(true);
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                {selectedPromoterId && (
                  <div className="mt-1.5 text-[11px] text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Lié à la fiche acteur : <code>{selectedPromoterId}</code>
                  </div>
                )}
                {showPromoterDropdown && matchingPromoters.length > 0 && (
                  <div className="mt-1 bg-slate-950 border border-slate-700 rounded-xl shadow-2xl max-h-48 overflow-y-auto divide-y divide-slate-800 z-20">
                    {matchingPromoters.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setSelectedPromoterId(a.id);
                          setPromoterQuery(a.officialName);
                          setShowPromoterDropdown(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-semibold text-slate-100">{a.officialName}</span>
                        <span className="text-[10px] text-slate-400">
                          {a.governorate} • {a.mainSector.split(',')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Type de récurrence
                  </label>
                  <select
                    value={initRecurrence}
                    onChange={(e) => setInitRecurrence(e.target.value as InitiativeRecurrence)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    {INITIATIVE_RECURRENCES.map((rec) => (
                      <option key={rec} value={rec}>
                        {rec}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Date de début</label>
                  <input
                    type="date"
                    value={initStartDate}
                    onChange={(e) => setInitStartDate(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Date de fin</label>
                  <input
                    type="date"
                    value={initEndDate}
                    onChange={(e) => setInitEndDate(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Période de programmation
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Octobre / Été 2026"
                    value={initPeriod}
                    onChange={(e) => setInitPeriod(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            </div>

            {/* 4. Localisation & Géodétection Nominatim */}
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-3">
                <div className="flex items-center gap-2 text-white font-bold text-sm">
                  <MapPin className="w-4 h-4 text-emerald-400" />
                  <span>3. Localisation, Géocodage Automatique & Ajustement Carte</span>
                </div>
                <button
                  type="button"
                  onClick={() => runInitiativeGeocode(initAddress, initDelegation, initGovernorate)}
                  disabled={geocodingInit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {geocodingInit ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Navigation className="w-3.5 h-3.5" />
                  )}
                  Géodétecter GPS automatiquement
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Gouvernorat *
                  </label>
                  <select
                    value={initGovernorate}
                    onChange={(e) => setInitGovernorate(e.target.value as Governorate)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    {GOVERNORATES.map((g) => (
                      <option key={g.name} value={g.name}>
                        {g.name} ({g.region})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Délégation</label>
                  <input
                    type="text"
                    placeholder="Ex: Carthage, Médina, El Jem..."
                    value={initDelegation}
                    onChange={(e) => setInitDelegation(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Source / Lien officiel
                  </label>
                  <input
                    type="text"
                    placeholder="https://..."
                    value={initSourceUrl}
                    onChange={(e) => setInitSourceUrl(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Adresse physique / Lieu de déroulement
                </label>
                <input
                  type="text"
                  placeholder="Ex: Cité de la Culture, Avenue Mohamed V, Tunis"
                  value={initAddress}
                  onChange={(e) => setInitAddress(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>

              {initGeocodeStatus && (
                <div
                  className={`rounded-xl p-3 text-xs border flex items-start gap-2.5 ${
                    initGeocodeStatus.consolidationAlert
                      ? 'bg-rose-950/50 border-rose-500/50 text-rose-200'
                      : 'bg-emerald-950/50 border-emerald-500/50 text-emerald-200'
                  }`}
                >
                  {initGeocodeStatus.consolidationAlert ? (
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-bold">
                      {initGeocodeStatus.consolidationAlert
                        ? 'Alerte Consolidation Requise (Barycentre assigné)'
                        : `Lieu géocodé (${initGeocodeStatus.geoPrecision})`}
                    </div>
                    <div className="text-[11px] opacity-90">{initGeocodeStatus.message}</div>
                  </div>
                </div>
              )}

              <DraggableGeoPreviewMap
                latitude={initPreviewCoords.lat}
                longitude={initPreviewCoords.lng}
                isAlertCentroid={
                  initGeoPrecision === 'governorate_centroid' || initGeoPrecision === 'unknown'
                }
                onCoordinatesChange={(lat, lng) => {
                  setInitLat(lat);
                  setInitLng(lng);
                  setInitGeoPrecision('approximate_locality');
                  setInitGeocodeStatus(null);
                }}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleResetInitiative}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Réinitialiser
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Enregistrer Fiche Initiative Culturelle
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
};
