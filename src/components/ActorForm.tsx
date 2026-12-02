import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActorICC,
  BusinessModel,
  CanonicalActorStatus,
  CanonicalGeocodingPrecision,
  Governorate,
  ICCActor,
  ICCSector,
  LegalStatus,
  OrganizationType,
} from '../models/types';
import {
  BUSINESS_MODELS,
  GOVERNORATES,
  ICC_SECTORS,
  LEGAL_STATUSES,
  ORGANIZATION_TYPES,
} from '../models/constants';
import {
  canonicalPrecisionToGeoPrecision,
  fromActorICC,
  isValidTunisianPostalCode,
  toActorICC,
} from '../models/actorCanonical';
import { geocodeAddress, GeocodeResponse } from '../services/geocodingService';
import { computeActorQualityScore, isWithinTunisiaBoundingBox } from '../utils/qualityScore';
import { useApp } from '../context/AppContext';
import { DraggableGeoPreviewMap } from './DraggableGeoPreviewMap';
import { EcosystemRelationsBlock, EcosystemRelationsValue } from './EcosystemRelationsBlock';
import {
  AlertTriangle,
  Building,
  CheckCircle2,
  Eye,
  FileCheck,
  Globe,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  RotateCcw,
  Save,
  Share2,
  Wrench,
  XCircle,
} from 'lucide-react';

export type ActorFormMode = 'create' | 'edit' | 'drawer';

export interface ActorFormProps {
  mode: ActorFormMode;
  initialActor?: Partial<ICCActor> | null;
  /** Optional external coordinate override when map marker is dragged on Leaflet */
  externalCoords?: {
    latitude: number;
    longitude: number;
    geocoding_precision?: CanonicalGeocodingPrecision;
    seq: number;
  } | null;
  /** Create / Edit submit callback receiving normalized ICCActor updates */
  onSave?: (
    actorPatch: Partial<ICCActor>,
    meta: { contributorName: string; auditNote: string; canonical: ActorICC }
  ) => Promise<void> | void;
  onCancel?: () => void;
  /** Drawer-specific moderation callbacks */
  onDrawerAction?: (
    action: 'consolidate' | 'validate' | 'reject' | 'revision',
    actorPatch: Partial<ICCActor>,
    meta: { auditNote: string; canonical: ActorICC }
  ) => Promise<void> | void;
  onOpenFullActor?: () => void;
  onGeocodeFlyTo?: (lat: number, lng: number, isCentroid: boolean) => void;
  saving?: boolean;
  submitLabel?: string;
}

const DEFAULT_CREATE_CANONICAL = (): ActorICC => ({
  id: '',
  nom: '',
  sigle_acronyme: '',
  matricule_fiscal: '',
  description: '',
  typologie_organisation: ORGANIZATION_TYPES[0],
  statut_juridique: LEGAL_STATUSES[0],
  filiere_icc_principale: 'Arts visuels & Plastiques',
  filieres_secondaires: [],
  email: '',
  telephone: '',
  site_web: '',
  reseaux_sociaux: { facebook: '', instagram: '', linkedin: '', youtube: '' },
  adresse_physique: '',
  code_postal: '',
  delegation: '',
  gouvernorat: 'Tunis',
  latitude: undefined,
  longitude: undefined,
  geocoding_precision: 'city_centroid',
  status: 'pending',
  source_acquisition: 'manual_creation',
  quality_score: 0,
  infrastructures: [],
  initiatives_associees: [],
  relations_partenariats: [],
});

export const ActorForm: React.FC<ActorFormProps> = ({
  mode,
  initialActor,
  externalCoords,
  onSave,
  onCancel,
  onDrawerAction,
  onOpenFullActor,
  onGeocodeFlyTo,
  saving = false,
  submitLabel,
}) => {
  const { infrastructures, projectsEvents, relationships } = useApp();
  const compact = mode === 'drawer';

  const buildInitialCanonical = (): ActorICC => {
    if (!initialActor) return DEFAULT_CREATE_CANONICAL();
    return toActorICC(initialActor, {
      infrastructures,
      projects: projectsEvents,
      relationships,
    });
  };

  const [canonical, setCanonical] = useState<ActorICC>(buildInitialCanonical);
  const [locality, setLocality] = useState<string>(initialActor?.locality || '');
  const [subsector, setSubsector] = useState<string>(initialActor?.subsector || '');
  const [activities, setActivities] = useState<string[]>(initialActor?.activities || []);
  const [activityInput, setActivityInput] = useState('');
  const [businessModel, setBusinessModel] = useState<BusinessModel>(
    initialActor?.businessModel || 'Modèle hybride / Mixte'
  );
  const [sourceUrl, setSourceUrl] = useState<string>(initialActor?.sourceUrl || '');
  const [sourceReference, setSourceReference] = useState<string>(
    initialActor?.sourceReference || ''
  );
  const [confidenceLevel, setConfidenceLevel] = useState<ICCActor['confidenceLevel']>(
    initialActor?.confidenceLevel || 'Moyen'
  );
  const [contributorName, setContributorName] = useState<string>('Enquêteur de terrain ICC');
  const [auditNote, setAuditNote] = useState<string>('');

  const [geocodeStatus, setGeocodeStatus] = useState<GeocodeResponse | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const geoTimerRef = useRef<number | null>(null);

  // Sync state when switching selected actor (edit / drawer modes)
  useEffect(() => {
    if (!initialActor) {
      if (mode === 'create') {
        setCanonical(DEFAULT_CREATE_CANONICAL());
        setLocality('');
        setSubsector('');
        setActivities([]);
        setSourceUrl('');
        setSourceReference('');
        setAuditNote('');
      }
      return;
    }
    const next = toActorICC(initialActor, {
      infrastructures,
      projects: projectsEvents,
      relationships,
    });
    setCanonical(next);
    setLocality(initialActor.locality || '');
    setSubsector(initialActor.subsector || '');
    setActivities(initialActor.activities || []);
    setBusinessModel(initialActor.businessModel || 'Modèle hybride / Mixte');
    setSourceUrl(initialActor.sourceUrl || '');
    setSourceReference(initialActor.sourceReference || '');
    setConfidenceLevel(initialActor.confidenceLevel || 'Moyen');
    setAuditNote('');
    setErrors({});
  }, [initialActor?.id, mode]);

  // Apply external coordinate drags from main Leaflet map
  useEffect(() => {
    if (!externalCoords) return;
    setCanonical((prev) => ({
      ...prev,
      latitude: externalCoords.latitude,
      longitude: externalCoords.longitude,
      geocoding_precision: externalCoords.geocoding_precision || 'manual_drag',
    }));
  }, [externalCoords?.seq]);

  const draftActorForEval: Partial<ICCActor> = useMemo(() => {
    const base = fromActorICC(canonical, initialActor || undefined);
    return {
      ...base,
      locality,
      subsector,
      activities,
      businessModel,
      sourceUrl,
      sourceReference,
      confidenceLevel,
    };
  }, [
    canonical,
    initialActor,
    locality,
    subsector,
    activities,
    businessModel,
    sourceUrl,
    sourceReference,
    confidenceLevel,
  ]);

  const qualityEval = useMemo(
    () => computeActorQualityScore(draftActorForEval),
    [draftActorForEval]
  );

  const previewCoords = useMemo(() => {
    if (isWithinTunisiaBoundingBox(canonical.latitude, canonical.longitude)) {
      return { lat: canonical.latitude!, lng: canonical.longitude! };
    }
    const gov = GOVERNORATES.find((g) => g.name === canonical.gouvernorat) || GOVERNORATES[0];
    return { lat: gov.centroidLat, lng: gov.centroidLng };
  }, [canonical.latitude, canonical.longitude, canonical.gouvernorat]);

  // Nominatim structured geocoding trigger
  const runGeocode = async (override?: {
    address?: string;
    locality?: string;
    delegation?: string;
    governorate?: Governorate;
  }) => {
    const address = override?.address ?? canonical.adresse_physique;
    const loc = override?.locality ?? locality;
    const del = override?.delegation ?? canonical.delegation;
    const gov = override?.governorate ?? canonical.gouvernorat;
    if (!address?.trim() && !loc?.trim() && !del?.trim() && mode === 'create') return;

    setGeocoding(true);
    try {
      const res = await geocodeAddress({
        address,
        locality: loc,
        delegation: del,
        governorate: gov,
      });
      setGeocodeStatus(res);

      const isGovOnly = res.geocodingPrecision === 'governorate_centroid';
      const mappedCanonicalPrec: CanonicalGeocodingPrecision =
        res.geocodingPrecision === 'exact_address' ? 'exact_address' : 'city_centroid';

      setCanonical((prev) => ({
        ...prev,
        latitude: isGovOnly ? prev.latitude : res.latitude,
        longitude: isGovOnly ? prev.longitude : res.longitude,
        geocoding_precision: mappedCanonicalPrec,
      }));

      if (onGeocodeFlyTo) {
        onGeocodeFlyTo(res.latitude, res.longitude, res.isFallbackCentroid);
      }
    } catch {
      const govMeta = GOVERNORATES.find((g) => g.name === gov) || GOVERNORATES[0];
      setGeocodeStatus({
        found: false,
        latitude: govMeta.centroidLat,
        longitude: govMeta.centroidLng,
        geoPrecision: 'governorate_centroid',
        geocodingPrecision: 'governorate_centroid',
        isFallbackCentroid: true,
        consolidationAlert: true,
        provider: 'governorate_centroid_fallback',
        displayName: `${govMeta.name}, Tunisie`,
        queryUsed: gov,
        message: 'Service Nominatim indisponible — ajustez manuellement sur la carte.',
      });
    } finally {
      setGeocoding(false);
    }
  };

  // Debounced auto-geocoding when typing address/delegation/locality in create mode
  useEffect(() => {
    if (mode !== 'create') return;
    if (
      !canonical.adresse_physique?.trim() &&
      !locality.trim() &&
      !canonical.delegation?.trim()
    ) {
      return;
    }
    if (geoTimerRef.current) window.clearTimeout(geoTimerRef.current);
    geoTimerRef.current = window.setTimeout(() => {
      runGeocode();
    }, 950);
    return () => {
      if (geoTimerRef.current) window.clearTimeout(geoTimerRef.current);
    };
  }, [canonical.adresse_physique, locality, canonical.delegation, canonical.gouvernorat, mode]);

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!canonical.nom.trim()) {
      errs.nom = "La dénomination officielle de l'acteur est requise.";
    }
    if (canonical.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(canonical.email.trim())) {
      errs.email = "Format d'adresse email non valide.";
    }
    if (
      canonical.site_web?.trim() &&
      !/^https?:\/\//i.test(canonical.site_web.trim())
    ) {
      errs.site_web = "L'URL du site web doit commencer par http:// ou https://";
    }
    if (
      canonical.code_postal?.trim() &&
      !isValidTunisianPostalCode(canonical.code_postal)
    ) {
      errs.code_postal = 'Le code postal tunisien doit comporter exactement 4 chiffres.';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const buildSubmissionPayload = (overrideStatus?: CanonicalActorStatus): {
    actorPatch: Partial<ICCActor>;
    canonicalSnapshot: ActorICC;
  } => {
    const nextStatus = overrideStatus || canonical.status;
    const canonicalSnapshot: ActorICC = {
      ...canonical,
      status: nextStatus,
      quality_score: qualityEval.score,
    };

    const actorPatch: Partial<ICCActor> = {
      ...fromActorICC(canonicalSnapshot, initialActor || undefined),
      locality: locality.trim() || undefined,
      subsector: subsector.trim() || undefined,
      activities,
      businessModel,
      sourceUrl: sourceUrl.trim() || undefined,
      sourceReference: sourceReference.trim() || undefined,
      isSourceVerified: Boolean(sourceUrl.trim() || sourceReference.trim()),
      confidenceLevel,
      geoPrecision: isWithinTunisiaBoundingBox(canonicalSnapshot.latitude, canonicalSnapshot.longitude)
        ? canonicalPrecisionToGeoPrecision(canonicalSnapshot.geocoding_precision)
        : initialActor?.geoPrecision || 'unknown',
      qualityScore: qualityEval.score,
    };

    return { actorPatch, canonicalSnapshot };
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || !onSave) return;
    const { actorPatch, canonicalSnapshot } = buildSubmissionPayload();
    await onSave(actorPatch, {
      contributorName: contributorName.trim() || 'Contributeur ICC',
      auditNote: auditNote.trim() || 'Enregistrement via ActorForm unifié',
      canonical: canonicalSnapshot,
    });
  };

  const triggerDrawerAction = async (
    action: 'consolidate' | 'validate' | 'reject' | 'revision'
  ) => {
    if (!onDrawerAction) return;
    const nextStatus: CanonicalActorStatus =
      action === 'validate' ? 'validated' : action === 'consolidate' ? canonical.status : 'needs_review';
    const { actorPatch, canonicalSnapshot } = buildSubmissionPayload(nextStatus);
    await onDrawerAction(action, actorPatch, {
      auditNote: auditNote.trim(),
      canonical: canonicalSnapshot,
    });
  };

  const toggleSecondarySector = (sec: ICCSector) => {
    setCanonical((prev) => {
      const exists = prev.filieres_secondaires.includes(sec);
      return {
        ...prev,
        filieres_secondaires: exists
          ? prev.filieres_secondaires.filter((s) => s !== sec)
          : [...prev.filieres_secondaires, sec],
      };
    });
  };

  const handleAddActivity = () => {
    const trimmed = activityInput.trim();
    if (!trimmed) return;
    if (!activities.includes(trimmed)) {
      setActivities([...activities, trimmed]);
    }
    setActivityInput('');
  };

  const cardCls = compact
    ? 'bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-2.5'
    : 'bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 sm:p-6 shadow-lg space-y-4';

  const inputCls =
    'w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-teal-500';

  const ecosystemValue: EcosystemRelationsValue = {
    infrastructures: canonical.infrastructures,
    initiatives_associees: canonical.initiatives_associees,
    relations_partenariats: canonical.relations_partenariats,
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      data-testid="unified-actor-form"
      data-actor-form-mode={mode}
      className={compact ? 'space-y-3.5 text-xs' : 'space-y-6 text-sm'}
    >
      {/* Canonical Workflow Status & Quality Score Summary */}
      <div
        data-testid="collect-quality-score-card"
        className={`rounded-xl p-3.5 border space-y-2 ${
          qualityEval.qualifiesForZeroTouchValidation
            ? 'bg-emerald-950/35 border-emerald-500/45'
            : 'bg-slate-900/80 border-amber-500/40'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-white flex items-center gap-2">
            <span>Quality Score (Complétude)</span>
            <span
              className={`px-2 py-0.5 rounded-full font-black ${
                qualityEval.qualifiesForZeroTouchValidation
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {qualityEval.score} %
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
            <span className="px-2 py-0.5 rounded bg-slate-950 text-slate-300 border border-slate-700">
              status: {canonical.status}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-950 text-cyan-300 border border-slate-700">
              source: {canonical.source_acquisition}
            </span>
          </div>
        </div>

        <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all ${
              qualityEval.score >= 80 ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
            style={{ width: `${qualityEval.score}%` }}
          />
        </div>

        {mode === 'create' && (
          <div className="text-[11px] font-semibold text-slate-300">
            {qualityEval.qualifiesForZeroTouchValidation
              ? 'Zero-Touch : Validation automatique immédiate (Marqueur Vert)'
              : 'Score < 80% ou GPS imprécis : En attente de consolidation (Marqueur Orange/Rouge)'}
          </div>
        )}

        {qualityEval.missingCriteria.length > 0 && (
          <div className="text-[10px] text-amber-300">
            Manquant : {qualityEval.missingCriteria.join(' • ')}
          </div>
        )}
      </div>

      {/* SECTION A: Identité & Typologie (Modèle Canonique ActorICC) */}
      <div className={cardCls}>
        <div className="flex items-center gap-2 text-white font-bold text-xs sm:text-sm border-b border-slate-700/80 pb-2">
          <Building className="w-4 h-4 text-teal-400 shrink-0" />
          <span>A. Identité &amp; Typologie Canonique (ActorICC)</span>
        </div>

        <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'}`}>
          <div className={compact ? '' : 'md:col-span-2'}>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Dénomination officielle (nom) *
            </label>
            <input
              type="text"
              placeholder="Ex: Centre d'Art Contemporain Dar El Hena"
              value={canonical.nom}
              onChange={(e) => setCanonical({ ...canonical, nom: e.target.value })}
              className={`${inputCls} ${errors.nom ? 'border-rose-500' : ''}`}
            />
            {errors.nom && <span className="text-rose-400 text-[11px] mt-1 block">{errors.nom}</span>}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Sigle / Acronyme
            </label>
            <input
              type="text"
              placeholder="Ex: CNCI, B7L9"
              value={canonical.sigle_acronyme || ''}
              onChange={(e) => setCanonical({ ...canonical, sigle_acronyme: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>

        <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'}`}>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Typologie d&apos;organisation
            </label>
            <select
              aria-label="Typologie d'organisation"
              value={canonical.typologie_organisation}
              onChange={(e) =>
                setCanonical({
                  ...canonical,
                  typologie_organisation: e.target.value as OrganizationType,
                })
              }
              className={inputCls}
            >
              {ORGANIZATION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Statut juridique
            </label>
            <select
              aria-label="Statut juridique"
              value={canonical.statut_juridique}
              onChange={(e) =>
                setCanonical({ ...canonical, statut_juridique: e.target.value as LegalStatus })
              }
              className={inputCls}
            >
              {LEGAL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Matricule fiscal / RNE
            </label>
            <input
              type="text"
              placeholder="Ex: 1234567/A/M/000"
              value={canonical.matricule_fiscal || ''}
              onChange={(e) => setCanonical({ ...canonical, matricule_fiscal: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>

        <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Filière ICC principale *
            </label>
            <select
              aria-label="Filière ICC principale"
              value={canonical.filiere_icc_principale}
              onChange={(e) =>
                setCanonical({
                  ...canonical,
                  filiere_icc_principale: e.target.value as ICCSector,
                })
              }
              className={inputCls}
            >
              {ICC_SECTORS.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Modèle économique
            </label>
            <select
              aria-label="Modèle économique"
              value={businessModel}
              onChange={(e) => setBusinessModel(e.target.value as BusinessModel)}
              className={inputCls}
            >
              {BUSINESS_MODELS.map((bm) => (
                <option key={bm} value={bm}>
                  {bm}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
            Filières secondaires (sélection multiple)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {ICC_SECTORS.filter((s) => s.name !== canonical.filiere_icc_principale).map((sec) => {
              const isSelected = canonical.filieres_secondaires.includes(sec.name);
              return (
                <button
                  key={sec.name}
                  type="button"
                  onClick={() => toggleSecondarySector(sec.name)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-teal-500/20 text-teal-300 border-teal-500/50'
                      : 'bg-slate-900 text-slate-400 border-slate-700 hover:border-slate-600'
                  }`}
                >
                  {isSelected ? '✓ ' : '+ '}
                  {sec.name.split(',')[0]}
                </button>
              );
            })}
          </div>
        </div>

        {!compact && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Sous-secteur / Spécialisation
              </label>
              <input
                type="text"
                placeholder="Ex: Studio d'animation 2D/3D, Céramique d'art..."
                value={subsector}
                onChange={(e) => setSubsector(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Activités concrètes
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Ex: Expositions, Résidences..."
                  value={activityInput}
                  onChange={(e) => setActivityInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddActivity();
                    }
                  }}
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={handleAddActivity}
                  className="px-2.5 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                >
                  Ajouter
                </button>
              </div>
              {activities.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {activities.map((act, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 bg-slate-900 text-teal-300 border border-teal-500/30 rounded text-[11px] flex items-center gap-1"
                    >
                      {act}
                      <button
                        type="button"
                        onClick={() => setActivities(activities.filter((_, idx) => idx !== i))}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            Description institutionnelle &amp; mission
          </label>
          <textarea
            rows={compact ? 2 : 3}
            placeholder="Présentation des missions culturelles, vocation, public cible..."
            value={canonical.description || ''}
            onChange={(e) => setCanonical({ ...canonical, description: e.target.value })}
            className={inputCls}
          />
        </div>
      </div>

      {/* SECTION B: Contact & Présence Numérique */}
      <div className={cardCls}>
        <div className="flex items-center gap-2 text-white font-bold text-xs sm:text-sm border-b border-slate-700/80 pb-2">
          <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>B. Contact &amp; Présence Numérique</span>
        </div>

        <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'}`}>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Email public professionnel
            </label>
            <input
              type="email"
              placeholder="contact@exemple.tn"
              value={canonical.email || ''}
              onChange={(e) => setCanonical({ ...canonical, email: e.target.value })}
              className={`${inputCls} ${errors.email ? 'border-rose-500' : ''}`}
            />
            {errors.email && (
              <span className="text-rose-400 text-[10px] mt-0.5 block">{errors.email}</span>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Téléphone public
            </label>
            <input
              type="text"
              placeholder="+216 71 000 000"
              value={canonical.telephone || ''}
              onChange={(e) => setCanonical({ ...canonical, telephone: e.target.value })}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Site Web officiel
            </label>
            <input
              type="text"
              placeholder="https://www.exemple.tn"
              value={canonical.site_web || ''}
              onChange={(e) => setCanonical({ ...canonical, site_web: e.target.value })}
              className={`${inputCls} ${errors.site_web ? 'border-rose-500' : ''}`}
            />
            {errors.site_web && (
              <span className="text-rose-400 text-[10px] mt-0.5 block">{errors.site_web}</span>
            )}
          </div>
        </div>

        <div className="pt-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 mb-1.5">
            <Share2 className="w-3.5 h-3.5 text-cyan-400" />
            <span>Réseaux sociaux</span>
          </div>
          <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-4'}`}>
            <input
              type="text"
              placeholder="Facebook URL"
              aria-label="Réseau social Facebook"
              value={canonical.reseaux_sociaux.facebook || ''}
              onChange={(e) =>
                setCanonical({
                  ...canonical,
                  reseaux_sociaux: { ...canonical.reseaux_sociaux, facebook: e.target.value },
                })
              }
              className={inputCls}
            />
            <input
              type="text"
              placeholder="Instagram URL"
              aria-label="Réseau social Instagram"
              value={canonical.reseaux_sociaux.instagram || ''}
              onChange={(e) =>
                setCanonical({
                  ...canonical,
                  reseaux_sociaux: { ...canonical.reseaux_sociaux, instagram: e.target.value },
                })
              }
              className={inputCls}
            />
            <input
              type="text"
              placeholder="LinkedIn URL"
              aria-label="Réseau social LinkedIn"
              value={canonical.reseaux_sociaux.linkedin || ''}
              onChange={(e) =>
                setCanonical({
                  ...canonical,
                  reseaux_sociaux: { ...canonical.reseaux_sociaux, linkedin: e.target.value },
                })
              }
              className={inputCls}
            />
            <input
              type="text"
              placeholder="YouTube URL"
              aria-label="Réseau social YouTube"
              value={canonical.reseaux_sociaux.youtube || ''}
              onChange={(e) =>
                setCanonical({
                  ...canonical,
                  reseaux_sociaux: { ...canonical.reseaux_sociaux, youtube: e.target.value },
                })
              }
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* SECTION C: Localisation & Données Spatiales (BBox Tunisie [30..37.5, 7.5..11.6]) */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 pb-2">
          <div className="flex items-center gap-2 text-white font-bold text-xs sm:text-sm">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>C. Localisation &amp; Données Spatiales (Tunisie)</span>
          </div>
          <button
            type="button"
            onClick={() => runGeocode()}
            disabled={geocoding}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-[11px] font-bold cursor-pointer disabled:opacity-60"
          >
            {geocoding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Navigation className="w-3.5 h-3.5" />
            )}
            {compact ? 'Géodétecter (Nominatim)' : 'Géodétecter GPS automatiquement'}
          </button>
        </div>

        <div className={`grid gap-2.5 ${compact ? 'grid-cols-2' : 'grid-cols-1 md:grid-cols-4'}`}>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Gouvernorat *
            </label>
            <select
              aria-label="Gouvernorat"
              value={canonical.gouvernorat}
              onChange={(e) => {
                const gov = e.target.value as Governorate;
                setCanonical({ ...canonical, gouvernorat: gov });
                if (canonical.adresse_physique?.trim() || canonical.delegation?.trim()) {
                  runGeocode({ governorate: gov });
                }
              }}
              className={inputCls}
            >
              {GOVERNORATES.map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">Délégation</label>
            <input
              type="text"
              placeholder="Ex: La Marsa, Houmt Souk..."
              value={canonical.delegation || ''}
              onChange={(e) => setCanonical({ ...canonical, delegation: e.target.value })}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Ville / Localité
            </label>
            <input
              type="text"
              placeholder="Ex: Djerba, Bhar Lazreg..."
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Code postal (4 chiffres)
            </label>
            <input
              type="text"
              maxLength={4}
              placeholder="Ex: 1001"
              value={canonical.code_postal || ''}
              onChange={(e) => setCanonical({ ...canonical, code_postal: e.target.value })}
              className={`${inputCls} font-mono ${errors.code_postal ? 'border-rose-500' : ''}`}
            />
            {errors.code_postal && (
              <span className="text-rose-400 text-[10px] mt-0.5 block">{errors.code_postal}</span>
            )}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            Adresse physique
          </label>
          <input
            type="text"
            placeholder="Ex: Avenue Habib Bourguiba, Tunis"
            value={canonical.adresse_physique || ''}
            onChange={(e) => setCanonical({ ...canonical, adresse_physique: e.target.value })}
            className={inputCls}
          />
        </div>

        {geocodeStatus && (
          <div
            className={`rounded-xl p-2.5 text-[11px] border flex items-start gap-2 ${
              geocodeStatus.consolidationAlert
                ? 'bg-rose-950/45 border-rose-500/50 text-rose-200'
                : 'bg-emerald-950/45 border-emerald-500/50 text-emerald-200'
            }`}
          >
            {geocodeStatus.consolidationAlert ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-bold">
                {geocodeStatus.consolidationAlert
                  ? 'Barycentre gouvernorat utilisé (consolidation conseillée)'
                  : `Coordonnées GPS détectées (${geocodeStatus.geoPrecision})`}
              </div>
              <div className="opacity-90">{geocodeStatus.message}</div>
            </div>
          </div>
        )}

        <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'}`}>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Précision géocodage
            </label>
            <select
              aria-label="Précision géocodage"
              value={canonical.geocoding_precision}
              onChange={(e) =>
                setCanonical({
                  ...canonical,
                  geocoding_precision: e.target.value as CanonicalGeocodingPrecision,
                })
              }
              className={inputCls}
            >
              <option value="exact_address">exact_address (Adresse exacte)</option>
              <option value="city_centroid">city_centroid (Ville / Délégation)</option>
              <option value="manual_drag">manual_drag (Ajusté sur carte)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Latitude [30.0 – 37.5]
            </label>
            <input
              type="number"
              step="any"
              placeholder="Ex: 36.8065"
              value={canonical.latitude ?? ''}
              onChange={(e) =>
                setCanonical({
                  ...canonical,
                  latitude: e.target.value ? parseFloat(e.target.value) : undefined,
                })
              }
              className={`${inputCls} text-emerald-400 font-mono`}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Longitude [7.5 – 11.6]
            </label>
            <input
              type="number"
              step="any"
              placeholder="Ex: 10.1815"
              value={canonical.longitude ?? ''}
              onChange={(e) =>
                setCanonical({
                  ...canonical,
                  longitude: e.target.value ? parseFloat(e.target.value) : undefined,
                })
              }
              className={`${inputCls} text-emerald-400 font-mono`}
            />
          </div>
        </div>

        {!compact && (
          <DraggableGeoPreviewMap
            latitude={previewCoords.lat}
            longitude={previewCoords.lng}
            isAlertCentroid={
              !isWithinTunisiaBoundingBox(canonical.latitude, canonical.longitude)
            }
            onCoordinatesChange={(lat, lng) => {
              setGeocodeStatus(null);
              setCanonical((prev) => ({
                ...prev,
                latitude: lat,
                longitude: lng,
                geocoding_precision: 'manual_drag',
              }));
            }}
          />
        )}
      </div>

      {/* SECTION D: Sources, Traçabilité & Audit */}
      <div className={cardCls}>
        <div className="flex items-center gap-2 text-white font-bold text-xs sm:text-sm border-b border-slate-700/80 pb-2">
          <FileCheck className="w-4 h-4 text-indigo-400 shrink-0" />
          <span>D. Traçabilité &amp; Modération</span>
        </div>

        <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Source documentaire / URL
            </label>
            <input
              type="text"
              placeholder="https://culture.gov.tn/..."
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Référence documentaire (JORT, RNE)
            </label>
            <input
              type="text"
              placeholder="Ex: JORT n°45 ou RNE n°12345"
              value={sourceReference}
              onChange={(e) => setSourceReference(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        {compact ? (
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Note d’audit / motif modérateur
            </label>
            <input
              type="text"
              placeholder="Ex : Géolocalisation et statut validés"
              value={auditNote}
              onChange={(e) => setAuditNote(e.target.value)}
              className={inputCls}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Niveau de confiance
              </label>
              <select
                value={confidenceLevel}
                onChange={(e) =>
                  setConfidenceLevel(e.target.value as ICCActor['confidenceLevel'])
                }
                className={inputCls}
              >
                <option value="Vérifié sur le terrain">Vérifié sur le terrain</option>
                <option value="Élevé">Élevé (Source documentaire certifiée)</option>
                <option value="Moyen">Moyen (Annuaire / Média)</option>
                <option value="Faible">Faible (Déclaration spontanée)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {mode === 'create' ? "Nom de l'enquêteur / Source" : "Note d'audit"}
              </label>
              <input
                type="text"
                value={mode === 'create' ? contributorName : auditNote}
                onChange={(e) =>
                  mode === 'create'
                    ? setContributorName(e.target.value)
                    : setAuditNote(e.target.value)
                }
                placeholder={mode === 'edit' ? 'Motif de mise à jour...' : undefined}
                className={inputCls}
              />
            </div>
          </div>
        )}
      </div>

      {/* SECTION E: Bloc relationnel actif « Écosystème & Relations » dans TOUS les modes */}
      <EcosystemRelationsBlock
        currentActorId={canonical.id || undefined}
        currentActorName={canonical.nom}
        defaultGovernorate={canonical.gouvernorat}
        defaultSector={canonical.filiere_icc_principale}
        value={ecosystemValue}
        compact={compact}
        defaultOpen={!compact}
        onChange={(nextEco) =>
          setCanonical((prev) => ({
            ...prev,
            infrastructures: nextEco.infrastructures,
            initiatives_associees: nextEco.initiatives_associees,
            relations_partenariats: nextEco.relations_partenariats,
          }))
        }
      />

      {/* Footer Actions */}
      {mode === 'drawer' ? (
        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => triggerDrawerAction('consolidate')}
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-200 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Wrench className="w-3.5 h-3.5" />
              Consolider
            </button>
            <button
              type="button"
              onClick={() => triggerDrawerAction('validate')}
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Valider la fiche
            </button>
            <button
              type="button"
              onClick={() => triggerDrawerAction('reject')}
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/50 text-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              Rejeter
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => triggerDrawerAction('revision')}
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40 text-blue-300 text-[11px] font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Demander révision (Bleu)
            </button>
            {onOpenFullActor && (
              <button
                type="button"
                onClick={onOpenFullActor}
                className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                Ouvrir fiche complète
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-3 pt-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Annuler
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving
              ? 'Enregistrement...'
              : submitLabel ||
                (mode === 'create' ? 'Enregistrer Fiche Acteur' : 'Enregistrer les modifications')}
          </button>
        </div>
      )}
    </form>
  );
};
