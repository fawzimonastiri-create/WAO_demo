import React, { useEffect, useRef, useState, useMemo } from 'react';
import L from 'leaflet';
import {
  ICCActor,
  EconomicOverview,
  LegalStatus,
  OrganizationType,
  GeographicPrecision,
  CanonicalGeocodingPrecision,
  ICCSector,
  Governorate,
  InitiativeTypology,
  InitiativeRecurrence,
} from '../models/types';
import { ActorForm } from './ActorForm';
import {
  ICC_SECTORS,
  GOVERNORATES,
  LEGAL_STATUSES,
  ORGANIZATION_TYPES,
  INITIATIVE_TYPES,
  INITIATIVE_RECURRENCES,
} from '../models/constants';
import { useApp } from '../context/AppContext';
import {
  getActorModerationState,
  getInitiativeModerationState,
  ModerationVisualState,
  resolveInitiativeCoordinates,
  resolveMarkerCoordinates,
} from '../utils/mapModeration';
import { geocodeAddress } from '../services/geocodingService';
import { computeActorQualityScore, isWithinTunisiaBoundingBox } from '../utils/qualityScore';
import {
  Search,
  AlertTriangle,
  Layers,
  Eye,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Wrench,
  DollarSign,
  RotateCcw,
  Map as MapIcon,
  X,
  Navigation,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { EconomicService } from '../services/economicService';

interface InteractiveMapProps {
  actors?: ICCActor[];
  onSelectActor: (actor: ICCActor) => void;
}

type TileProvider = 'osm_clair' | 'osm_standard';
type LayerMode = 'all' | 'actors' | 'initiatives';

export const InteractiveMap: React.FC<InteractiveMapProps> = ({
  actors: propActors,
  onSelectActor,
}) => {
  const {
    filteredActors: contextActors,
    projectsEvents,
    qualityIssues,
    updateActor,
    setValidationStatus,
    updateProjectEvent,
  } = useApp();

  const actors = propActors ?? contextActors;

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const economicLayerRef = useRef<L.LayerGroup | null>(null);

  // Tile provider (100% keyless OpenStreetMap Positron-muted vs OpenStreetMap Standard)
  const [tileProvider, setTileProvider] = useState<TileProvider>('osm_clair');

  // Multi-layer display toggle
  const [layerMode, setLayerMode] = useState<LayerMode>('all');

  // Economic Layer State (EI-07)
  const [showEconomicLayer, setShowEconomicLayer] = useState(false);
  const [economicOverview, setEconomicOverview] = useState<EconomicOverview | null>(null);

  // Filters state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGovernorate, setSelectedGovernorate] = useState<string>('all');
  const [selectedSector, setSelectedSector] = useState<string>('all');
  const [selectedPrecision, setSelectedPrecision] = useState<string>('all');
  const [selectedModerationState, setSelectedModerationState] = useState<string>('all');
  const [onlyValidated, setOnlyValidated] = useState(false);

  // Active drawer selection (Actor OR Cultural Initiative)
  const [moderatedActorId, setModeratedActorId] = useState<string | null>(null);
  const [moderatedInitiativeId, setModeratedInitiativeId] = useState<string | null>(null);
  const [showAlertQueueDrawer, setShowAlertQueueDrawer] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [savingModeration, setSavingModeration] = useState(false);
  const [geocodingDrawer, setGeocodingDrawer] = useState(false);

  // Unified Actor editing fields inside moderator drawer
  const [editOfficialName, setEditOfficialName] = useState<string>('');
  const [editOrganizationType, setEditOrganizationType] = useState<OrganizationType>(
    ORGANIZATION_TYPES[0]
  );
  const [editLegalStatus, setEditLegalStatus] = useState<LegalStatus>(LEGAL_STATUSES[0]);
  const [editMainSector, setEditMainSector] = useState<ICCSector>('Arts visuels & Plastiques');
  const [editGovernorate, setEditGovernorate] = useState<Governorate>('Tunis');
  const [editGeoPrecision, setEditGeoPrecision] = useState<GeographicPrecision>('exact_address');
  const [editLat, setEditLat] = useState<string>('');
  const [editLng, setEditLng] = useState<string>('');
  const [editAddress, setEditAddress] = useState<string>('');
  const [editSourceUrl, setEditSourceUrl] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');

  // External dragend coordinate bridge for Unified ActorForm in Drawer mode
  const [drawerExternalCoords, setDrawerExternalCoords] = useState<{
    latitude: number;
    longitude: number;
    geocoding_precision?: CanonicalGeocodingPrecision;
    seq: number;
  } | null>(null);

  // Unified Initiative editing fields inside moderator drawer
  const [editInitTitle, setEditInitTitle] = useState<string>('');
  const [editInitType, setEditInitType] = useState<InitiativeTypology>('Festival');
  const [editInitPromoter, setEditInitPromoter] = useState<string>('');
  const [editInitRecurrence, setEditInitRecurrence] = useState<InitiativeRecurrence>('Annuel');

  // Enrich permanent actors
  const enrichedActors = useMemo(() => {
    if (layerMode === 'initiatives') return [];
    const centroidCounters = new Map<string, number>();

    return actors
      .filter((actor) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matches =
            actor.officialName.toLowerCase().includes(q) ||
            (actor.alternativeName && actor.alternativeName.toLowerCase().includes(q)) ||
            actor.mainSector.toLowerCase().includes(q) ||
            actor.governorate.toLowerCase().includes(q) ||
            actor.organizationType.toLowerCase().includes(q) ||
            (actor.activities && actor.activities.some((act) => act.toLowerCase().includes(q)));
          if (!matches) return false;
        }
        if (selectedGovernorate !== 'all' && actor.governorate !== selectedGovernorate) return false;
        if (selectedSector !== 'all' && actor.mainSector !== selectedSector) return false;
        if (selectedPrecision !== 'all' && actor.geoPrecision !== selectedPrecision) return false;
        if (onlyValidated && actor.validationStatus !== 'Validé') return false;
        return true;
      })
      .map((actor) => {
        const mod = getActorModerationState(actor, qualityIssues);
        const govKey = (actor.governorate || 'Tunis').toLowerCase();
        const slotIdx = centroidCounters.get(govKey) || 0;
        const coords = resolveMarkerCoordinates(actor, slotIdx);
        if (coords.isFallbackCentroid) {
          centroidCounters.set(govKey, slotIdx + 1);
        }
        return { actor, mod, coords };
      })
      .filter((item) => {
        if (
          selectedModerationState !== 'all' &&
          item.mod.state !== (selectedModerationState as ModerationVisualState)
        ) {
          return false;
        }
        return true;
      });
  }, [
    layerMode,
    actors,
    qualityIssues,
    searchQuery,
    selectedGovernorate,
    selectedSector,
    selectedPrecision,
    selectedModerationState,
    onlyValidated,
  ]);

  // Enrich cultural initiatives
  const enrichedInitiatives = useMemo(() => {
    if (layerMode === 'actors') return [];
    const centroidCounters = new Map<string, number>();

    return projectsEvents
      .filter((proj) => {
        const gov = proj.governorate || proj.governorates?.[0] || 'Tunis';
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matches =
            proj.title.toLowerCase().includes(q) ||
            proj.organizerName.toLowerCase().includes(q) ||
            proj.eventType.toLowerCase().includes(q) ||
            gov.toLowerCase().includes(q) ||
            proj.sectors.some((s) => s.toLowerCase().includes(q));
          if (!matches) return false;
        }
        if (
          selectedGovernorate !== 'all' &&
          gov !== selectedGovernorate &&
          !proj.governorates?.includes(selectedGovernorate as Governorate)
        ) {
          return false;
        }
        if (selectedSector !== 'all' && !proj.sectors?.includes(selectedSector as ICCSector)) {
          return false;
        }
        if (onlyValidated && proj.validationStatus !== 'Validé') return false;
        return true;
      })
      .map((initiative) => {
        const mod = getInitiativeModerationState(initiative);
        const gov = initiative.governorate || initiative.governorates?.[0] || 'Tunis';
        const slotIdx = centroidCounters.get(gov.toLowerCase()) || 0;
        const coords = resolveInitiativeCoordinates(initiative, slotIdx);
        if (coords.isFallbackCentroid) {
          centroidCounters.set(gov.toLowerCase(), slotIdx + 1);
        }
        return { initiative, mod, coords };
      })
      .filter((item) => {
        if (
          selectedModerationState !== 'all' &&
          item.mod.state !== (selectedModerationState as ModerationVisualState)
        ) {
          return false;
        }
        return true;
      });
  }, [
    layerMode,
    projectsEvents,
    searchQuery,
    selectedGovernorate,
    selectedSector,
    selectedModerationState,
    onlyValidated,
  ]);

  const moderationStats = useMemo(() => {
    const counts = {
      validated: 0,
      consolidated: 0,
      pending: 0,
      incomplete_alert: 0,
      revision_requested: 0,
    };
    for (const item of enrichedActors) counts[item.mod.state] += 1;
    for (const item of enrichedInitiatives) counts[item.mod.state] += 1;
    return counts;
  }, [enrichedActors, enrichedInitiatives]);

  const alertItems = useMemo(() => {
    const actorAlerts = enrichedActors
      .filter((i) => i.mod.isAlert)
      .map((i) => ({
        kind: 'actor' as const,
        id: i.actor.id,
        title: i.actor.officialName,
        governorate: i.actor.governorate,
        mod: i.mod,
        coords: i.coords,
      }));
    const initAlerts = enrichedInitiatives
      .filter((i) => i.mod.isAlert)
      .map((i) => ({
        kind: 'initiative' as const,
        id: i.initiative.id,
        title: i.initiative.title,
        governorate: i.initiative.governorate || i.initiative.governorates?.[0] || 'Tunis',
        mod: i.mod,
        coords: i.coords,
      }));
    return [...actorAlerts, ...initAlerts];
  }, [enrichedActors, enrichedInitiatives]);

  const moderatedActorEntry = useMemo(
    () =>
      moderatedActorId
        ? enrichedActors.find((i) => i.actor.id === moderatedActorId) ||
          (() => {
            const raw = actors.find((a) => a.id === moderatedActorId);
            if (!raw) return null;
            return {
              actor: raw,
              mod: getActorModerationState(raw, qualityIssues),
              coords: resolveMarkerCoordinates(raw, 0),
            };
          })()
        : null,
    [moderatedActorId, enrichedActors, actors, qualityIssues]
  );

  const moderatedInitEntry = useMemo(
    () =>
      moderatedInitiativeId
        ? enrichedInitiatives.find((i) => i.initiative.id === moderatedInitiativeId) ||
          (() => {
            const raw = projectsEvents.find((p) => p.id === moderatedInitiativeId);
            if (!raw) return null;
            return {
              initiative: raw,
              mod: getInitiativeModerationState(raw),
              coords: resolveInitiativeCoordinates(raw, 0),
            };
          })()
        : null,
    [moderatedInitiativeId, enrichedInitiatives, projectsEvents]
  );

  // Sync drawer inputs when switching actor
  useEffect(() => {
    if (!moderatedActorEntry) return;
    const a = moderatedActorEntry.actor;
    setEditOfficialName(a.officialName);
    setEditOrganizationType(a.organizationType || ORGANIZATION_TYPES[0]);
    setEditLegalStatus(a.legalStatus || LEGAL_STATUSES[0]);
    setEditMainSector(a.mainSector);
    setEditGovernorate(a.governorate);
    setEditGeoPrecision(
      a.geoPrecision === 'unknown' || a.geoPrecision === 'governorate_centroid'
        ? 'approximate_locality'
        : a.geoPrecision
    );
    setEditLat(
      typeof a.latitude === 'number' && !Number.isNaN(a.latitude)
        ? String(a.latitude)
        : String(moderatedActorEntry.coords.lat)
    );
    setEditLng(
      typeof a.longitude === 'number' && !Number.isNaN(a.longitude)
        ? String(a.longitude)
        : String(moderatedActorEntry.coords.lng)
    );
    setEditAddress(a.address || '');
    setEditSourceUrl(a.sourceUrl || a.sourceReference || '');
    setEditNote('');
  }, [moderatedActorEntry?.actor.id]);

  // Sync drawer inputs when switching initiative
  useEffect(() => {
    if (!moderatedInitEntry) return;
    const p = moderatedInitEntry.initiative;
    setEditInitTitle(p.title);
    setEditInitType(
      (INITIATIVE_TYPES.includes(p.eventType as InitiativeTypology)
        ? p.eventType
        : 'Festival') as InitiativeTypology
    );
    setEditInitPromoter(p.organizerName);
    setEditInitRecurrence(
      (INITIATIVE_RECURRENCES.includes(p.periodicity as InitiativeRecurrence)
        ? p.periodicity
        : 'Annuel') as InitiativeRecurrence
    );
    setEditGovernorate(p.governorate || p.governorates?.[0] || 'Tunis');
    setEditGeoPrecision(
      !p.geoPrecision || p.geoPrecision === 'unknown' || p.geoPrecision === 'governorate_centroid'
        ? 'approximate_locality'
        : p.geoPrecision
    );
    setEditLat(String(moderatedInitEntry.coords.lat));
    setEditLng(String(moderatedInitEntry.coords.lng));
    setEditAddress(p.address || p.venue || '');
    setEditSourceUrl(p.sourceUrl || '');
    setEditNote('');
  }, [moderatedInitEntry?.initiative.id]);

  const sectorColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    ICC_SECTORS.forEach((s) => {
      map[s.name] = s.color;
    });
    return map;
  }, []);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [34.5, 9.8],
      zoom: 7,
      minZoom: 6,
      maxZoom: 19,
    });

    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;

    const econLayer = L.layerGroup().addTo(map);
    economicLayerRef.current = econLayer;

    mapInstanceRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Mount & switch 100% keyless OpenStreetMap tiles (zero API key watermark)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

    const layer = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 19,
    });

    const tilePane = map.getPane('tilePane');
    if (tilePane) {
      tilePane.style.filter =
        tileProvider === 'osm_clair'
          ? 'grayscale(72%) brightness(1.04) contrast(0.92)'
          : 'none';
    }

    let errorCount = 0;
    layer.on('tileerror', () => {
      errorCount++;
      if (errorCount >= 3) {
        layer.setUrl('https://a.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png');
      }
    });

    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [tileProvider]);

  // Load economic overview when economic layer is toggled (EI-07)
  useEffect(() => {
    if (!showEconomicLayer || economicOverview) return;
    EconomicService.getOverview()
      .then((res) => setEconomicOverview(res))
      .catch((err) => console.warn('Could not load territorial economic data for map:', err));
  }, [showEconomicLayer, economicOverview]);

  // Update Economic Layer on Map (EI-07)
  useEffect(() => {
    const layer = economicLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showEconomicLayer || !economicOverview) return;

    economicOverview.byTerritory.forEach((ter) => {
      const govMeta = GOVERNORATES.find(
        (g) => g.name.toLowerCase() === ter.governorate.toLowerCase()
      );
      if (!govMeta) return;
      const isMasked = ter.isMasked;
      const contractedStr = isMasked
        ? '<span style="color:#f59e0b; font-weight:700;">Masqué (k &lt; 5)</span>'
        : `<b>${new Intl.NumberFormat('fr-TN', { style: 'currency', currency: 'TND', maximumFractionDigits: 0 }).format(ter.contractedAmountTnd || 0)}</b>`;
      const disbursedStr = isMasked
        ? '<span style="color:#f59e0b; font-weight:700;">Masqué</span>'
        : `<b>${new Intl.NumberFormat('fr-TN', { style: 'currency', currency: 'TND', maximumFractionDigits: 0 }).format(ter.netDisbursedTnd || 0)}</b>`;

      const circle = L.circleMarker([govMeta.centroidLat, govMeta.centroidLng], {
        radius: isMasked
          ? 14
          : Math.min(32, Math.max(16, Math.sqrt((ter.contractedAmountTnd || 0) / 1000) * 1.4)),
        color: isMasked ? '#f59e0b' : '#10b981',
        fillColor: isMasked ? '#f59e0b' : '#059669',
        fillOpacity: 0.3,
        weight: 2,
      });

      circle.bindPopup(`
        <div style="padding:12px; font-family:sans-serif; min-width:220px;">
          <div style="font-size:12px; font-weight:800; color:#0f172a; text-transform:uppercase; margin-bottom:4px;">
            📍 Gouvernorat de ${ter.governorate}
          </div>
          <div style="font-size:11px; color:#475569; margin-bottom:8px;">
            ${ter.distinctBeneficiariesCount} unité(s) distincte(s) • ${ter.allocationsCount} ligne(s)
          </div>
          <div style="border-top:1px solid #e2e8f0; padding-top:6px; font-size:11px; line-height:1.6;">
            <div>Engagé / Ordonnancé : ${contractedStr}</div>
            <div>Payé / Décaissé : ${disbursedStr}</div>
            <div>Taux d'exécution : <b>${isMasked ? '—' : ter.executionRatePct !== null && ter.executionRatePct !== undefined ? `${ter.executionRatePct}%` : 'N/A'}</b></div>
          </div>
        </div>
      `);
      circle.addTo(layer);
    });
  }, [showEconomicLayer, economicOverview]);

  // Reactively re-render BOTH Actor markers and Cultural Initiative markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds = L.latLngBounds([]);

    // 1. Permanent Actors Layer (Circular Pins)
    enrichedActors.forEach(({ actor, mod, coords }) => {
      bounds.extend([coords.lat, coords.lng]);
      const sectorDot = sectorColorMap[actor.mainSector] || '#0f172a';
      const isSelected = moderatedActorId === actor.id;

      const customIcon = L.divIcon({
        className: 'custom-map-marker',
        html: `
          <div data-layer="actor" data-actor-id="${actor.id}" data-moderation-state="${mod.state}" style="
            position: relative;
            width: ${isSelected ? '36px' : '30px'};
            height: ${isSelected ? '36px' : '30px'};
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: ${isSelected ? 'grab' : 'pointer'};
            transform: translate(-50%, -50%);
          ">
            ${
              mod.isPulse || isSelected
                ? `<span style="
                    position: absolute;
                    width: 100%;
                    height: 100%;
                    border-radius: 50%;
                    background-color: ${mod.colorHex};
                    opacity: 0.45;
                    animation: ping 1.6s cubic-bezier(0, 0, 0.2, 1) infinite;
                  "></span>`
                : ''
            }
            <div style="
              position: relative;
              width: ${isSelected ? '24px' : '20px'};
              height: ${isSelected ? '24px' : '20px'};
              background-color: ${mod.colorHex};
              border: ${coords.isFallbackCentroid ? '2px dashed #0f172a' : '2.5px solid #ffffff'};
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: 0 3px 10px rgba(15, 23, 42, 0.45);
            ">
              <div style="
                width: 6px;
                height: 6px;
                border-radius: 50%;
                background-color: ${sectorDot};
                border: 1px solid rgba(255,255,255,0.85);
              "></div>
            </div>
          </div>
        `,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      const marker = L.marker([coords.lat, coords.lng], {
        icon: customIcon,
        draggable: isSelected,
      });

      if (isSelected) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          const lat = Number(pos.lat.toFixed(6));
          const lng = Number(pos.lng.toFixed(6));
          setEditLat(String(lat));
          setEditLng(String(lng));
          setEditGeoPrecision('approximate_locality');
          setDrawerExternalCoords({
            latitude: lat,
            longitude: lng,
            geocoding_precision: 'manual_drag',
            seq: Date.now(),
          });
          showToast('Coordonnées ajustées sur la carte : cliquez « Consolider » ou « Valider la fiche ».');
        });
      }

      marker.on('click', () => {
        if (mod.isAlert) {
          setShowAlertQueueDrawer(false);
          setModeratedInitiativeId(null);
          setModeratedActorId(actor.id);
        }
      });

      if (!mod.isAlert) {
        marker.bindPopup(`
          <div style="padding: 14px; min-width: 260px; max-width: 310px; font-family: sans-serif; color: #f8fafc;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
              <span style="font-size: 10px; font-weight: 700; color: #34d399; text-transform: uppercase;">
                ${actor.mainSector}
              </span>
              <span style="background: rgba(16, 185, 129, 0.2); color: #34d399; padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700;">
                ${mod.shortLabel}
              </span>
            </div>
            <h4 style="margin: 0 0 6px 0; font-size: 14px; font-weight: 700; color: #f8fafc;">
              ${actor.officialName}
            </h4>
            <div style="margin-bottom: 10px; font-size: 11px; color: #cbd5e1;">
              📍 <strong>${actor.governorate}</strong>${actor.address ? ` • ${actor.address}` : ''}
            </div>
            <div style="display: flex; gap: 6px; border-top: 1px solid #334155; padding-top: 8px;">
              <button id="btn-view-actor-${actor.id}" style="
                flex: 1; background-color: #0d9488; color: white; border: none; border-radius: 6px;
                padding: 6px 10px; font-size: 11px; font-weight: 600; cursor: pointer;
              ">Consulter ➔</button>
              <button id="btn-moderate-actor-${actor.id}" style="
                background-color: #1e293b; color: #93c5fd; border: 1px solid #334155; border-radius: 6px;
                padding: 6px 10px; font-size: 11px; font-weight: 600; cursor: pointer;
              ">Éditer / Modérer</button>
            </div>
          </div>
        `);
        marker.on('popupopen', () => {
          const btnView = document.getElementById(`btn-view-actor-${actor.id}`);
          if (btnView) btnView.onclick = () => onSelectActor(actor);
          const btnMod = document.getElementById(`btn-moderate-actor-${actor.id}`);
          if (btnMod) {
            btnMod.onclick = () => {
              marker.closePopup();
              setShowAlertQueueDrawer(false);
              setModeratedInitiativeId(null);
              setModeratedActorId(actor.id);
            };
          }
        });
      } else {
        marker.bindTooltip(
          `<strong>${actor.officialName}</strong><br/>${mod.label} (${mod.anomalies.length} anomalie(s))`,
          { direction: 'top', offset: [0, -12] }
        );
      }

      layer.addLayer(marker);
    });

    // 2. Initiatives & Events Layer (Rotated Diamond Pins)
    enrichedInitiatives.forEach(({ initiative, mod, coords }) => {
      bounds.extend([coords.lat, coords.lng]);
      const isSelected = moderatedInitiativeId === initiative.id;

      const initIcon = L.divIcon({
        className: 'custom-initiative-marker',
        html: `
          <div data-layer="initiative" data-initiative-id="${initiative.id}" data-moderation-state="${mod.state}" style="
            position: relative;
            width: ${isSelected ? '34px' : '28px'};
            height: ${isSelected ? '34px' : '28px'};
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: ${isSelected ? 'grab' : 'pointer'};
            transform: translate(-50%, -50%);
          ">
            ${
              mod.isPulse || isSelected
                ? `<span style="
                    position: absolute;
                    width: 100%;
                    height: 100%;
                    border-radius: 6px;
                    transform: rotate(45deg);
                    background-color: ${mod.colorHex};
                    opacity: 0.45;
                    animation: ping 1.6s cubic-bezier(0, 0, 0.2, 1) infinite;
                  "></span>`
                : ''
            }
            <div style="
              position: relative;
              width: ${isSelected ? '20px' : '17px'};
              height: ${isSelected ? '20px' : '17px'};
              transform: rotate(45deg);
              border-radius: 4px;
              background-color: ${mod.colorHex};
              border: ${coords.isFallbackCentroid ? '2px dashed #0f172a' : '2px solid #ffffff'};
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: 0 3px 10px rgba(15, 23, 42, 0.5);
            ">
              <div style="width: 5px; height: 5px; border-radius: 50%; background: #ffffff;"></div>
            </div>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([coords.lat, coords.lng], {
        icon: initIcon,
        draggable: isSelected,
      });

      if (isSelected) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          setEditLat(String(Number(pos.lat.toFixed(6))));
          setEditLng(String(Number(pos.lng.toFixed(6))));
          setEditGeoPrecision('approximate_locality');
          showToast('Position de l’initiative ajustée sur la carte.');
        });
      }

      marker.on('click', () => {
        if (mod.isAlert) {
          setShowAlertQueueDrawer(false);
          setModeratedActorId(null);
          setModeratedInitiativeId(initiative.id);
        }
      });

      if (!mod.isAlert) {
        marker.bindPopup(`
          <div style="padding: 14px; min-width: 260px; max-width: 310px; font-family: sans-serif; color: #f8fafc;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
              <span style="font-size: 10px; font-weight: 700; color: #a5b4fc; text-transform: uppercase;">
                Initiative • ${initiative.eventType}
              </span>
              <span style="background: rgba(16, 185, 129, 0.2); color: #34d399; padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700;">
                ${mod.shortLabel}
              </span>
            </div>
            <h4 style="margin: 0 0 6px 0; font-size: 14px; font-weight: 700; color: #f8fafc;">
              ${initiative.title}
            </h4>
            <div style="margin-bottom: 10px; font-size: 11px; color: #cbd5e1;">
              <div>🎭 Porteur : <strong>${initiative.organizerName}</strong></div>
              <div>📍 ${initiative.governorate || initiative.governorates?.[0] || 'Tunis'}${initiative.periodicity ? ` • ${initiative.periodicity}` : ''}</div>
            </div>
            <button id="btn-moderate-init-${initiative.id}" style="
              width: 100%; background-color: #4f46e5; color: white; border: none; border-radius: 6px;
              padding: 6px 10px; font-size: 11px; font-weight: 600; cursor: pointer;
            ">Éditer / Modérer l’initiative</button>
          </div>
        `);
        marker.on('popupopen', () => {
          const btnMod = document.getElementById(`btn-moderate-init-${initiative.id}`);
          if (btnMod) {
            btnMod.onclick = () => {
              marker.closePopup();
              setShowAlertQueueDrawer(false);
              setModeratedActorId(null);
              setModeratedInitiativeId(initiative.id);
            };
          }
        });
      } else {
        marker.bindTooltip(
          `<strong>[Initiative] ${initiative.title}</strong><br/>Porteur : ${initiative.organizerName}<br/>${mod.label}`,
          { direction: 'top', offset: [0, -12] }
        );
      }

      layer.addLayer(marker);
    });

    if (
      (enrichedActors.length > 0 || enrichedInitiatives.length > 0) &&
      selectedGovernorate !== 'all' &&
      bounds.isValid()
    ) {
      map.fitBounds(bounds, { maxZoom: 12, padding: [40, 40] });
    }
  }, [
    enrichedActors,
    enrichedInitiatives,
    sectorColorMap,
    moderatedActorId,
    moderatedInitiativeId,
    selectedGovernorate,
    onSelectActor,
  ]);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3500);
  };

  // Automatic Nominatim Geocoding inside Drawer (Actors & Initiatives)
  const handleGeocodeInDrawer = async () => {
    setGeocodingDrawer(true);
    try {
      const res = await geocodeAddress({
        address: editAddress,
        delegation: moderatedActorEntry?.actor.delegation || moderatedInitEntry?.initiative.delegation,
        locality: moderatedActorEntry?.actor.locality || moderatedInitEntry?.initiative.locality,
        governorate: editGovernorate,
      });
      setEditLat(String(res.latitude));
      setEditLng(String(res.longitude));
      setEditGeoPrecision(res.geoPrecision);
      mapInstanceRef.current?.flyTo([res.latitude, res.longitude], res.isFallbackCentroid ? 11 : 14, {
        duration: 0.7,
      });
      showToast(res.message);
    } catch {
      showToast('Échec temporaire du service Nominatim.');
    } finally {
      setGeocodingDrawer(false);
    }
  };

  // Safe helper ensuring empty strings or out-of-Tunisia numbers never overwrite coordinates
  const parseSafeTunisiaLatLng = () => {
    if (!editLat.trim() || !editLng.trim()) return { valid: false as const };
    const latNum = Number(editLat);
    const lngNum = Number(editLng);
    if (!isWithinTunisiaBoundingBox(latNum, lngNum)) return { valid: false as const };
    return { valid: true as const, latNum, lngNum };
  };

  // Unified Actor Moderator Handlers
  const handleConsolidateActor = async () => {
    if (!moderatedActorEntry) return;
    setSavingModeration(true);
    try {
      const a = moderatedActorEntry.actor;
      const parsedCoords = parseSafeTunisiaLatLng();

      await updateActor(
        a.id,
        {
          officialName: editOfficialName.trim() || a.officialName,
          organizationType: editOrganizationType,
          legalStatus: editLegalStatus,
          mainSector: editMainSector,
          governorate: editGovernorate,
          geoPrecision: editGeoPrecision,
          ...(parsedCoords.valid
            ? { latitude: parsedCoords.latNum, longitude: parsedCoords.lngNum }
            : {}),
          address: editAddress.trim(),
          sourceUrl: editSourceUrl.trim(),
          isSourceVerified: Boolean(editSourceUrl.trim()),
        },
        'Modérateur Cartographie',
        editNote.trim() || 'Consolidation directe via le formulaire unifié cartographique'
      );
      showToast(`Fiche "${editOfficialName.trim() || a.officialName}" consolidée avec succès.`);
    } finally {
      setSavingModeration(false);
    }
  };

  const handleValidateActor = async () => {
    if (!moderatedActorEntry) return;
    setSavingModeration(true);
    try {
      const a = moderatedActorEntry.actor;
      const parsedCoords = parseSafeTunisiaLatLng();

      await updateActor(
        a.id,
        {
          officialName: editOfficialName.trim() || a.officialName,
          organizationType: editOrganizationType,
          legalStatus: editLegalStatus !== 'Autre' ? editLegalStatus : a.legalStatus,
          mainSector: editMainSector,
          governorate: editGovernorate,
          geoPrecision:
            editGeoPrecision !== 'unknown' && editGeoPrecision !== 'governorate_centroid'
              ? editGeoPrecision
              : parsedCoords.valid
              ? 'approximate_locality'
              : a.geoPrecision,
          ...(parsedCoords.valid
            ? { latitude: parsedCoords.latNum, longitude: parsedCoords.lngNum }
            : {}),
          ...(editAddress.trim() ? { address: editAddress.trim() } : {}),
          ...(editSourceUrl.trim()
            ? { sourceUrl: editSourceUrl.trim(), isSourceVerified: true }
            : {}),
          validationStatus: 'Validé',
          confidenceLevel: 'Élevé',
        },
        'Comité de Validation / Modérateur Cartographie',
        editNote.trim() || 'Consolidation et validation directe depuis la carte interactive'
      );
      if (selectedModerationState !== 'all' && selectedModerationState !== 'validated') {
        setSelectedModerationState('all');
      }
      showToast(`Fiche "${editOfficialName.trim() || a.officialName}" validée (marqueur Vert visible sur la carte).`);
    } finally {
      setSavingModeration(false);
    }
  };

  const handleRejectActor = async () => {
    if (!moderatedActorEntry) return;
    setSavingModeration(true);
    try {
      const a = moderatedActorEntry.actor;
      await setValidationStatus(
        a.id,
        'Rejeté',
        editNote.trim() || 'Fiche rejetée lors de la modération cartographique'
      );
      showToast(`Fiche "${a.officialName}" marquée Rejetée.`);
    } finally {
      setSavingModeration(false);
    }
  };

  const handleRequestRevisionActor = async () => {
    if (!moderatedActorEntry) return;
    setSavingModeration(true);
    try {
      const a = moderatedActorEntry.actor;
      await setValidationStatus(
        a.id,
        'Révision demandée',
        editNote.trim() || 'Modification / révision demandée depuis la cartographie'
      );
      showToast(`Révision demandée pour "${a.officialName}" (marqueur passé au Bleu).`);
    } finally {
      setSavingModeration(false);
    }
  };

  // Unified Initiative Moderator Handlers
  const handleConsolidateInitiative = async () => {
    if (!moderatedInitEntry) return;
    setSavingModeration(true);
    try {
      const p = moderatedInitEntry.initiative;
      const latNum = Number(editLat);
      const lngNum = Number(editLng);
      const validLatLng = Number.isFinite(latNum) && Number.isFinite(lngNum);
      await updateProjectEvent(
        p.id,
        {
          title: editInitTitle.trim() || p.title,
          eventType: editInitType,
          organizerName: editInitPromoter.trim() || p.organizerName,
          periodicity: editInitRecurrence,
          governorate: editGovernorate,
          governorates: [editGovernorate],
          address: editAddress.trim(),
          geoPrecision: editGeoPrecision,
          ...(validLatLng ? { latitude: latNum, longitude: lngNum } : {}),
          sourceUrl: editSourceUrl.trim() || p.sourceUrl,
        },
        'Modérateur Cartographie',
        editNote.trim() || 'Consolidation de la fiche Initiative Culturelle'
      );
      showToast(`Initiative "${editInitTitle.trim() || p.title}" consolidée.`);
    } finally {
      setSavingModeration(false);
    }
  };

  const handleValidateInitiative = async () => {
    if (!moderatedInitEntry) return;
    setSavingModeration(true);
    try {
      const p = moderatedInitEntry.initiative;
      const latNum = Number(editLat);
      const lngNum = Number(editLng);
      const validLatLng = Number.isFinite(latNum) && Number.isFinite(lngNum);
      await updateProjectEvent(
        p.id,
        {
          title: editInitTitle.trim() || p.title,
          eventType: editInitType,
          organizerName: editInitPromoter.trim() || p.organizerName,
          periodicity: editInitRecurrence,
          governorate: editGovernorate,
          governorates: [editGovernorate],
          address: editAddress.trim() || p.address,
          geoPrecision:
            editGeoPrecision !== 'unknown' && editGeoPrecision !== 'governorate_centroid'
              ? editGeoPrecision
              : validLatLng
              ? 'approximate_locality'
              : p.geoPrecision,
          ...(validLatLng ? { latitude: latNum, longitude: lngNum } : {}),
          sourceUrl: editSourceUrl.trim() || p.sourceUrl,
          validationStatus: 'Validé',
          status: 'Confirmé',
        },
        'Comité de Validation ICC',
        editNote.trim() || 'Initiative validée depuis la carte interactive'
      );
      showToast(`Initiative "${editInitTitle.trim() || p.title}" validée (Vert).`);
    } finally {
      setSavingModeration(false);
    }
  };

  const handleRejectInitiative = async () => {
    if (!moderatedInitEntry) return;
    setSavingModeration(true);
    try {
      await updateProjectEvent(
        moderatedInitEntry.initiative.id,
        { validationStatus: 'Rejeté', status: 'Annulé' },
        'Modérateur Cartographie',
        editNote.trim() || 'Initiative rejetée'
      );
      showToast(`Initiative marquée Rejetée.`);
    } finally {
      setSavingModeration(false);
    }
  };

  const handleRequestRevisionInitiative = async () => {
    if (!moderatedInitEntry) return;
    setSavingModeration(true);
    try {
      await updateProjectEvent(
        moderatedInitEntry.initiative.id,
        { validationStatus: 'Révision demandée' },
        'Modérateur Cartographie',
        editNote.trim() || 'Révision demandée sur cette initiative'
      );
      showToast(`Révision demandée (Bleu).`);
    } finally {
      setSavingModeration(false);
    }
  };

  const handleGovernorateChange = (govName: string) => {
    setSelectedGovernorate(govName);
    if (govName !== 'all' && mapInstanceRef.current) {
      const gov = GOVERNORATES.find((g) => g.name === govName);
      if (gov) mapInstanceRef.current.flyTo([gov.centroidLat, gov.centroidLng], 10, { duration: 1 });
    } else if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([34.5, 9.8], 7, { duration: 1 });
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedGovernorate('all');
    setSelectedSector('all');
    setSelectedPrecision('all');
    setSelectedModerationState('all');
    setOnlyValidated(false);
    setShowEconomicLayer(false);
    setLayerMode('all');
    if (mapInstanceRef.current) mapInstanceRef.current.flyTo([34.5, 9.8], 7);
  };

  const activeModeratedHeader = moderatedActorEntry
    ? {
        title: moderatedActorEntry.actor.officialName,
        sub: `${moderatedActorEntry.actor.mainSector} • 📍 ${moderatedActorEntry.actor.governorate}`,
        statusText: moderatedActorEntry.actor.validationStatus,
        mod: moderatedActorEntry.mod,
      }
    : moderatedInitEntry
    ? {
        title: moderatedInitEntry.initiative.title,
        sub: `Initiative ${moderatedInitEntry.initiative.eventType} • 📍 ${
          moderatedInitEntry.initiative.governorate ||
          moderatedInitEntry.initiative.governorates?.[0] ||
          'Tunis'
        }`,
        statusText: moderatedInitEntry.initiative.validationStatus || 'En attente',
        mod: moderatedInitEntry.mod,
      }
    : null;

  return (
    <div className="flex flex-col min-h-[600px] h-[calc(100vh-6.5rem)] bg-slate-900 overflow-hidden">
      {/* Top Map Control Bar */}
      <div className="bg-slate-800/95 backdrop-blur border-b border-slate-700/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0 z-20">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
          {/* Multi-layer Switcher (Acteurs vs Initiatives vs Both) */}
          <div className="inline-flex bg-slate-900 border border-slate-700 rounded-lg p-0.5 text-[11px]">
            {[
              { id: 'all' as const, label: 'Toutes couches' },
              { id: 'actors' as const, label: 'Acteurs permanents' },
              { id: 'initiatives' as const, label: 'Initiatives & Événements' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setLayerMode(tab.id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  layerMode === tab.id
                    ? 'bg-teal-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[150px] max-w-xs">
            <Search className="w-4 h-4 absolute left-3 top-2 text-slate-400" />
            <input
              type="text"
              placeholder="Rechercher sur la carte..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-teal-500"
            />
          </div>

          <select
            value={selectedGovernorate}
            onChange={(e) => handleGovernorateChange(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200"
          >
            <option value="all">Tous gouvernorats (24)</option>
            {GOVERNORATES.map((g) => (
              <option key={g.name} value={g.name}>
                {g.name}
              </option>
            ))}
          </select>

          <select
            value={selectedSector}
            onChange={(e) => setSelectedSector(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 max-w-[165px] truncate"
          >
            <option value="all">Tous secteurs ICC</option>
            {ICC_SECTORS.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrer par état de modération"
            value={selectedModerationState}
            onChange={(e) => setSelectedModerationState(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200"
          >
            <option value="all">Tous états workflow (pending + validated + consolidated)</option>
            <option value="validated">Vert : Validés ({moderationStats.validated})</option>
            <option value="consolidated">Sarcelle : Consolidés ({moderationStats.consolidated})</option>
            <option value="pending">Orange : En attente ({moderationStats.pending})</option>
            <option value="incomplete_alert">
              Rouge : À consolider ({moderationStats.incomplete_alert})
            </option>
            <option value="revision_requested">
              Bleu : Révision demandée ({moderationStats.revision_requested})
            </option>
          </select>

          <button
            onClick={() =>
              setTileProvider((p) => (p === 'osm_clair' ? 'osm_standard' : 'osm_clair'))
            }
            title="Changer de fond OpenStreetMap 100% libre (sans clé API)"
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border bg-slate-900/70 text-slate-200 border-slate-700 hover:border-teal-500/60 transition cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5 text-teal-400" />
            <span>{tileProvider === 'osm_clair' ? 'OSM Positron (Épuré)' : 'OSM Standard'}</span>
          </button>

          <button
            onClick={() => setShowEconomicLayer(!showEconomicLayer)}
            className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border font-semibold transition-all cursor-pointer ${
              showEconomicLayer
                ? 'bg-emerald-600 text-white border-emerald-400 shadow-md'
                : 'bg-slate-900/60 text-slate-300 border-slate-700 hover:border-slate-500'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            <span>Financements</span>
          </button>

          {(searchQuery ||
            selectedGovernorate !== 'all' ||
            selectedSector !== 'all' ||
            selectedPrecision !== 'all' ||
            selectedModerationState !== 'all' ||
            onlyValidated ||
            showEconomicLayer ||
            layerMode !== 'all') && (
            <button
              onClick={handleResetFilters}
              className="text-xs text-slate-400 hover:text-teal-400 flex items-center gap-1 px-2 py-1.5 rounded hover:bg-slate-700/50 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>

        {/* Counters & Moderation Queue */}
        <div className="flex items-center gap-2">
          <div className="text-xs text-slate-300 font-medium bg-slate-900/80 px-3 py-1.5 rounded-lg border border-slate-700 flex items-center gap-2">
            <span className="text-teal-400 font-bold">{enrichedActors.length}</span>
            <span>acteurs</span>
            <span className="text-slate-600">+</span>
            <span className="text-indigo-300 font-bold">{enrichedInitiatives.length}</span>
            <span>initiatives</span>
          </div>

          <button
            onClick={() => {
              setModeratedActorId(null);
              setModeratedInitiativeId(null);
              setShowAlertQueueDrawer((v) => !v);
            }}
            className={`text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer ${
              showAlertQueueDrawer
                ? 'bg-rose-500/20 text-rose-200 border-rose-500/60'
                : 'bg-slate-900/80 text-rose-300 border-rose-500/40 hover:border-rose-500/70'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{alertItems.length} à instruire / alerte</span>
          </button>
        </div>
      </div>

      {/* Main Map & Drawers */}
      <div className="relative flex-1 w-full h-full">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {actionToast && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 bg-emerald-950/95 border border-emerald-500/60 text-emerald-100 text-xs font-semibold px-4 py-2 rounded-full shadow-2xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {actionToast}
          </div>
        )}

        {/* Floating Multi-Layer & Workflow Legend */}
        <div className="absolute bottom-6 left-6 z-20 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-xl p-3.5 shadow-2xl max-w-xs hidden md:block">
          <div className="text-[11px] font-bold text-slate-200 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-teal-400" />
            Légende Multi-Couches & Workflow
          </div>
          <div className="space-y-1.5 text-[11px]">
            <button
              onClick={() =>
                setSelectedModerationState((s) => (s === 'validated' ? 'all' : 'validated'))
              }
              className="w-full flex items-center justify-between gap-2 text-left hover:bg-slate-800/70 px-1.5 py-0.5 rounded cursor-pointer"
            >
              <span className="flex items-center gap-2 text-slate-200">
                <span className="w-3 h-3 rounded-full bg-emerald-500 border border-white inline-block" />
                Validé et clôturé (public)
              </span>
              <span className="text-emerald-400 font-bold">{moderationStats.validated}</span>
            </button>
            <button
              onClick={() =>
                setSelectedModerationState((s) => (s === 'pending' ? 'all' : 'pending'))
              }
              className="w-full flex items-center justify-between gap-2 text-left hover:bg-slate-800/70 px-1.5 py-0.5 rounded cursor-pointer"
            >
              <span className="flex items-center gap-2 text-slate-200">
                <span className="w-3 h-3 rounded-full bg-amber-500 border border-white inline-block" />
                En attente d’instruction
              </span>
              <span className="text-amber-400 font-bold">{moderationStats.pending}</span>
            </button>
            <button
              onClick={() =>
                setSelectedModerationState((s) =>
                  s === 'incomplete_alert' ? 'all' : 'incomplete_alert'
                )
              }
              className="w-full flex items-center justify-between gap-2 text-left hover:bg-slate-800/70 px-1.5 py-0.5 rounded cursor-pointer"
            >
              <span className="flex items-center gap-2 text-slate-200">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500 border border-white" />
                </span>
                Incomplet / Consolidation
              </span>
              <span className="text-rose-400 font-bold">{moderationStats.incomplete_alert}</span>
            </button>
            <button
              onClick={() =>
                setSelectedModerationState((s) =>
                  s === 'revision_requested' ? 'all' : 'revision_requested'
                )
              }
              className="w-full flex items-center justify-between gap-2 text-left hover:bg-slate-800/70 px-1.5 py-0.5 rounded cursor-pointer"
            >
              <span className="flex items-center gap-2 text-slate-200">
                <span className="w-3 h-3 rounded-full bg-blue-500 border border-white inline-block" />
                Révision demandée
              </span>
              <span className="text-blue-400 font-bold">
                {moderationStats.revision_requested}
              </span>
            </button>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-800 text-[10px] text-slate-400 space-y-0.5">
            <div>● Cercle = Acteur ICC • ◆ Losange = Initiative Culturelle</div>
            <div>Marqueur sélectionné = déplaçable à la souris sur la carte.</div>
          </div>
        </div>

        {/* Unified Standardized Editing & Moderation Drawer */}
        {activeModeratedHeader && (
          <div
            data-testid="map-moderation-drawer"
            className="absolute top-4 right-4 bottom-4 w-96 max-w-[92vw] z-30 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="p-4 border-b border-slate-800 flex items-start justify-between gap-2 bg-slate-950/60">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block"
                    style={{ backgroundColor: activeModeratedHeader.mod.colorHex }}
                  />
                  <span
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: activeModeratedHeader.mod.textColorHex }}
                  >
                    {activeModeratedHeader.mod.label}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white leading-snug">
                  {activeModeratedHeader.title}
                </h3>
                <div className="text-[11px] text-slate-400">{activeModeratedHeader.sub}</div>
              </div>
              <button
                onClick={() => {
                  setModeratedActorId(null);
                  setModeratedInitiativeId(null);
                }}
                aria-label="Fermer le panneau modérateur"
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">

              {/* Detected Anomalies Summary */}
              <div className="space-y-2">
                <div className="font-bold text-slate-200 uppercase text-[11px] tracking-wider flex items-center justify-between">
                  <span>Anomalies détectées ({activeModeratedHeader.mod.anomalies.length})</span>
                  <span className="text-[10px] font-mono text-slate-400">
                    Statut : {activeModeratedHeader.statusText}
                  </span>
                </div>

                {activeModeratedHeader.mod.anomalies.length === 0 ? (
                  <div className="p-2.5 rounded-lg bg-emerald-950/40 border border-emerald-700/40 text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Aucune anomalie bloquante détectée. Fiche prête pour validation.</span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activeModeratedHeader.mod.anomalies.map((anom, idx) => (
                      <div
                        key={`${anom.code}-${idx}`}
                        className={`p-2 rounded-lg border flex items-start gap-2 ${
                          anom.severity === 'critical'
                            ? 'bg-rose-950/40 border-rose-700/50 text-rose-200'
                            : 'bg-amber-950/40 border-amber-700/50 text-amber-200'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{anom.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Standardized Unified Editing Form (Actor OR Initiative) */}
              {moderatedActorEntry ? (
                <div className="pt-2 border-t border-slate-800">
                  <ActorForm
                    mode="drawer"
                    initialActor={moderatedActorEntry.actor}
                    externalCoords={drawerExternalCoords}
                    saving={savingModeration}
                    onOpenFullActor={() => onSelectActor(moderatedActorEntry.actor)}
                    onGeocodeFlyTo={(lat, lng, isCentroid) => {
                      mapInstanceRef.current?.flyTo([lat, lng], isCentroid ? 11 : 14, {
                        duration: 0.7,
                      });
                    }}
                    onDrawerAction={async (action, patch, meta) => {
                      const a = moderatedActorEntry.actor;
                      setSavingModeration(true);
                      try {
                        if (action === 'consolidate') {
                          await updateActor(
                            a.id,
                            patch,
                            'Modérateur Cartographie',
                            meta.auditNote || 'Consolidation directe via ActorForm unifié'
                          );
                          showToast(`Fiche "${patch.officialName || a.officialName}" consolidée avec succès.`);
                        } else if (action === 'validate') {
                          await updateActor(
                            a.id,
                            {
                              ...patch,
                              validationStatus: 'Validé',
                              canonicalStatus: 'validated',
                              confidenceLevel: 'Élevé',
                            },
                            'Comité de Validation / Modérateur Cartographie',
                            meta.auditNote || 'Consolidation et validation directe depuis la carte interactive'
                          );
                          if (selectedModerationState !== 'all' && selectedModerationState !== 'validated') {
                            setSelectedModerationState('all');
                          }
                          showToast(`Fiche "${patch.officialName || a.officialName}" validée (marqueur Vert visible sur la carte).`);
                        } else if (action === 'reject') {
                          await setValidationStatus(
                            a.id,
                            'Rejeté',
                            meta.auditNote || 'Fiche rejetée lors de la modération cartographique'
                          );
                          showToast(`Fiche "${a.officialName}" marquée Rejetée.`);
                        } else if (action === 'revision') {
                          await setValidationStatus(
                            a.id,
                            'Révision demandée',
                            meta.auditNote || 'Modification / révision demandée depuis la cartographie'
                          );
                          showToast(`Révision demandée pour "${a.officialName}" (marqueur passé au Bleu).`);
                        }
                      } finally {
                        setSavingModeration(false);
                      }
                    }}
                  />
                </div>
              ) : (
              <div className="space-y-2.5 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 uppercase text-[11px] tracking-wider">
                    Édition unifiée (Initiative Culturelle)
                  </span>
                  <button
                    type="button"
                    onClick={handleGeocodeInDrawer}
                    disabled={geocodingDrawer}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/40 text-teal-300 text-[10px] font-bold cursor-pointer"
                  >
                    {geocodingDrawer ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Navigation className="w-3 h-3" />
                    )}
                    Géodétecter (Nominatim)
                  </button>
                </div>

                {false ? (
                  <></>
                ) : (
                  <>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">
                        Nom de l’initiative
                      </label>
                      <input
                        type="text"
                        value={editInitTitle}
                        onChange={(e) => setEditInitTitle(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Typologie</label>
                        <select
                          value={editInitType}
                          onChange={(e) => setEditInitType(e.target.value as InitiativeTypology)}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                        >
                          {INITIATIVE_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Récurrence</label>
                        <select
                          value={editInitRecurrence}
                          onChange={(e) =>
                            setEditInitRecurrence(e.target.value as InitiativeRecurrence)
                          }
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                        >
                          {INITIATIVE_RECURRENCES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">
                        Porteur de projet
                      </label>
                      <input
                        type="text"
                        value={editInitPromoter}
                        onChange={(e) => setEditInitPromoter(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Gouvernorat</label>
                      <select
                        value={editGovernorate}
                        onChange={(e) => setEditGovernorate(e.target.value as Governorate)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      >
                        {GOVERNORATES.map((g) => (
                          <option key={g.name} value={g.name}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Adresse physique</label>
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    placeholder="Rue, ville, lieu..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Précision GPS</label>
                  <select
                    value={editGeoPrecision}
                    onChange={(e) => setEditGeoPrecision(e.target.value as GeographicPrecision)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="exact_address">Adresse exacte vérifiée</option>
                    <option value="approximate_locality">Quartier / Localité approximative</option>
                    <option value="governorate_centroid">Centroïde gouvernorat uniquement</option>
                    <option value="unknown">Inconnue</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Latitude</label>
                    <input
                      type="text"
                      value={editLat}
                      onChange={(e) => setEditLat(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Longitude</label>
                    <input
                      type="text"
                      value={editLng}
                      onChange={(e) => setEditLng(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    Source documentaire / URL
                  </label>
                  <input
                    type="text"
                    value={editSourceUrl}
                    onChange={(e) => setEditSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>

                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">
                      Note d’audit / motif modérateur
                    </label>
                    <input
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="Ex : Géolocalisation et statut validés"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Direct Moderator Action Bar (Initiatives only) */}
            {!moderatedActorEntry && (
              <div className="p-3.5 border-t border-slate-800 bg-slate-950/80 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={handleConsolidateInitiative}
                    disabled={savingModeration}
                    className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    Consolider
                  </button>
                  <button
                    onClick={handleValidateInitiative}
                    disabled={savingModeration}
                    className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Valider la fiche
                  </button>
                  <button
                    onClick={handleRejectInitiative}
                    disabled={savingModeration}
                    className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/50 text-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Rejeter
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={handleRequestRevisionInitiative}
                    disabled={savingModeration}
                    className="col-span-2 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40 text-blue-300 text-[11px] font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Demander révision (Bleu)
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Alert Queue Side Drawer */}
        {showAlertQueueDrawer && !activeModeratedHeader && (
          <div className="absolute top-4 right-4 bottom-4 w-80 z-20 bg-slate-900/95 backdrop-blur-md border border-rose-500/40 rounded-xl shadow-2xl flex flex-col overflow-hidden">
            <div className="p-3 bg-rose-950/40 border-b border-rose-500/30 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <h4 className="text-xs font-bold text-rose-200">
                  File de modération ({alertItems.length})
                </h4>
              </div>
              <button
                onClick={() => setShowAlertQueueDrawer(false)}
                className="text-slate-400 hover:text-slate-200 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800 p-2 space-y-1.5">
              {alertItems.map((item) => (
                <div
                  key={`${item.kind}-${item.id}`}
                  onClick={() => {
                    mapInstanceRef.current?.flyTo([item.coords.lat, item.coords.lng], 12, {
                      duration: 0.7,
                    });
                    setShowAlertQueueDrawer(false);
                    if (item.kind === 'actor') {
                      setModeratedInitiativeId(null);
                      setModeratedActorId(item.id);
                    } else {
                      setModeratedActorId(null);
                      setModeratedInitiativeId(item.id);
                    }
                  }}
                  className="p-2.5 rounded-lg bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-semibold text-xs text-slate-100 truncate flex items-center gap-1">
                      {item.kind === 'initiative' && (
                        <Sparkles className="w-3 h-3 text-indigo-400 shrink-0" />
                      )}
                      {item.title}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.mod.colorHex }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-400 mb-1">
                    📍 {item.governorate} • {item.mod.shortLabel}
                  </div>
                  <div className="text-[10px] text-rose-300/90">
                    {item.mod.anomalies[0]?.label || item.mod.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
