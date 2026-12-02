import { ICCActor, ProjectEvent, QualityIssue } from '../models/types';
import { GOVERNORATES } from '../models/constants';
import { computeActorQualityScore, isWithinTunisiaBoundingBox } from './qualityScore';

export type ModerationVisualState =
  | 'validated'
  | 'consolidated'
  | 'pending'
  | 'incomplete_alert'
  | 'revision_requested';

export interface ActorModerationAnomaly {
  code: string;
  severity: 'critical' | 'warning';
  label: string;
  field: 'geolocation' | 'legalStatus' | 'source' | 'activities' | 'quality' | 'status';
}

export interface ActorModerationMeta {
  state: ModerationVisualState;
  label: string;
  shortLabel: string;
  colorHex: string;
  textColorHex: string;
  isAlert: boolean;
  isPulse: boolean;
  anomalies: ActorModerationAnomaly[];
}

export function hasPreciseCoordinates(actor: ICCActor): boolean {
  return (
    isWithinTunisiaBoundingBox(actor.latitude, actor.longitude) &&
    actor.geoPrecision !== 'governorate_centroid' &&
    actor.geoPrecision !== 'unknown'
  );
}

export function detectActorAnomalies(
  actor: ICCActor,
  qualityIssues: QualityIssue[] = []
): ActorModerationAnomaly[] {
  const anomalies: ActorModerationAnomaly[] = [];

  if (!hasPreciseCoordinates(actor)) {
    anomalies.push({
      code: 'MISSING_OR_IMPRECISE_GEO',
      severity: 'critical',
      field: 'geolocation',
      label:
        actor.geoPrecision === 'governorate_centroid'
          ? 'Géolocalisation imprécise (centroïde de gouvernorat uniquement)'
          : 'Coordonnées GPS absentes ou non vérifiées',
    });
  }

  if (
    !actor.legalStatus ||
    actor.legalStatus === 'Autre' ||
    actor.legalStatus === 'En cours de constitution'
  ) {
    anomalies.push({
      code: 'MISSING_OR_GENERIC_LEGAL_STATUS',
      severity: 'critical',
      field: 'legalStatus',
      label: !actor.legalStatus
        ? 'Statut juridique manquant'
        : `Statut juridique à préciser (« ${actor.legalStatus} »)`,
    });
  }

  if (!actor.isSourceVerified && !actor.sourceUrl?.trim() && !actor.sourceReference?.trim()) {
    anomalies.push({
      code: 'MISSING_SOURCE',
      severity: actor.validationStatus === 'Validé' ? 'warning' : 'critical',
      field: 'source',
      label: 'Source documentaire / URL de vérification absente',
    });
  }

  if (!actor.activities || actor.activities.length === 0) {
    anomalies.push({
      code: 'MISSING_ACTIVITIES',
      severity: 'warning',
      field: 'activities',
      label: 'Aucune activité créative déclarée',
    });
  }

  if (actor.validationStatus === 'Rejeté') {
    anomalies.push({
      code: 'STATUS_REJECTED',
      severity: 'critical',
      field: 'status',
      label: 'Fiche précédemment rejetée — réexamen ou correction nécessaire',
    });
  }

  for (const qi of qualityIssues) {
    if (qi.actorId === actor.id) {
      anomalies.push({
        code: qi.type.toUpperCase(),
        severity: qi.severity === 'high' ? 'critical' : 'warning',
        field: 'quality',
        label: qi.description,
      });
    }
  }

  return anomalies;
}

export function getActorModerationState(
  actor: ICCActor,
  qualityIssues: QualityIssue[] = []
): ActorModerationMeta {
  const anomalies = detectActorAnomalies(actor, qualityIssues);
  const hasCritical = anomalies.some((a) => a.severity === 'critical');

  // Bleu : Modification ou révision demandée
  if (actor.validationStatus === 'Révision demandée') {
    return {
      state: 'revision_requested',
      label: 'Modification / Révision demandée',
      shortLabel: 'Révision',
      colorHex: '#3b82f6',
      textColorHex: '#93c5fd',
      isAlert: true,
      isPulse: false,
      anomalies,
    };
  }

  // Vert : Fiche validée et clôturée (visible grand public) — toujours affichée et préservée
  if (actor.validationStatus === 'Validé') {
    return {
      state: 'validated',
      label: 'Validée et clôturée (Public)',
      shortLabel: 'Validé',
      colorHex: '#10b981',
      textColorHex: '#6ee7b7',
      isAlert: false,
      isPulse: false,
      anomalies,
    };
  }

  // Sarcelle / Vert : Fiche consolidée prête (statut explicite Consolidé)
  if (actor.validationStatus === 'Consolidé') {
    return {
      state: 'consolidated',
      label: 'Fiche consolidée',
      shortLabel: 'Consolidé',
      colorHex: '#14b8a6',
      textColorHex: '#5eead4',
      isAlert: false,
      isPulse: false,
      anomalies,
    };
  }

  // Si qualité < 80% ou coordonnées manquantes -> Rouge pulsant (En attente de consolidation)
  const evalResult = computeActorQualityScore(actor);
  if (
    actor.validationStatus === 'Rejeté' ||
    hasCritical ||
    evalResult.score < 80 ||
    !hasPreciseCoordinates(actor)
  ) {
    return {
      state: 'incomplete_alert',
      label: `En attente de consolidation (Score ${evalResult.score}%)`,
      shortLabel: 'À consolider',
      colorHex: '#ef4444',
      textColorHex: '#fca5a5',
      isAlert: true,
      isPulse: true,
      anomalies,
    };
  }

  // Orange / Ambre : Fiche complète en attente d'instruction initiale
  return {
    state: 'pending',
    label: `En attente d’instruction (Score ${evalResult.score}%)`,
    shortLabel: 'En attente',
    colorHex: '#f59e0b',
    textColorHex: '#fcd34d',
    isAlert: true,
    isPulse: false,
    anomalies,
  };
}

export function resolveMarkerCoordinates(
  actor: ICCActor,
  centroidSlotIndex: number
): { lat: number; lng: number; isFallbackCentroid: boolean } {
  if (hasPreciseCoordinates(actor)) {
    return {
      lat: actor.latitude!,
      lng: actor.longitude!,
      isFallbackCentroid: false,
    };
  }

  const govMeta =
    GOVERNORATES.find((g) => g.name.toLowerCase() === (actor.governorate || '').toLowerCase()) ||
    GOVERNORATES.find((g) => g.name === 'Tunis')!;

  // Deterministic golden-angle offset so un-geocoded actors in the same governorate stay clickable individually
  const radius = centroidSlotIndex === 0 ? 0.004 : 0.008 * Math.sqrt(centroidSlotIndex);
  const angle = centroidSlotIndex * 2.3999632; // golden angle in radians
  return {
    lat: Number((govMeta.centroidLat + Math.sin(angle) * radius).toFixed(6)),
    lng: Number((govMeta.centroidLng + Math.cos(angle) * radius).toFixed(6)),
    isFallbackCentroid: true,
  };
}

export function hasPreciseInitiativeCoords(init: ProjectEvent): boolean {
  return (
    typeof init.latitude === 'number' &&
    typeof init.longitude === 'number' &&
    !Number.isNaN(init.latitude) &&
    !Number.isNaN(init.longitude) &&
    init.geoPrecision !== 'governorate_centroid' &&
    init.geoPrecision !== 'unknown'
  );
}

export function getInitiativeModerationState(init: ProjectEvent): ActorModerationMeta {
  const anomalies: ActorModerationAnomaly[] = [];

  if (!hasPreciseInitiativeCoords(init)) {
    anomalies.push({
      code: 'MISSING_OR_IMPRECISE_GEO',
      severity: 'critical',
      field: 'geolocation',
      label: 'Localisation de l’initiative imprécise (barycentre gouvernorat)',
    });
  }
  if (!init.organizerName?.trim()) {
    anomalies.push({
      code: 'MISSING_PROMOTER',
      severity: 'critical',
      field: 'status',
      label: 'Porteur de projet non renseigné',
    });
  }
  if (!init.sourceUrl?.trim()) {
    anomalies.push({
      code: 'MISSING_SOURCE',
      severity: init.validationStatus === 'Validé' ? 'warning' : 'critical',
      field: 'source',
      label: 'Source / lien officiel absent',
    });
  }

  const hasCritical = anomalies.some((a) => a.severity === 'critical');

  if (init.validationStatus === 'Révision demandée') {
    return {
      state: 'revision_requested',
      label: 'Modification / Révision demandée',
      shortLabel: 'Révision',
      colorHex: '#3b82f6',
      textColorHex: '#93c5fd',
      isAlert: true,
      isPulse: false,
      anomalies,
    };
  }

  if (
    init.validationStatus === 'Rejeté' ||
    (init.validationStatus !== 'Validé' && hasCritical) ||
    !hasPreciseInitiativeCoords(init)
  ) {
    return {
      state: 'incomplete_alert',
      label: 'Consolidation urgente requise',
      shortLabel: 'Alerte',
      colorHex: '#ef4444',
      textColorHex: '#fca5a5',
      isAlert: true,
      isPulse: true,
      anomalies,
    };
  }

  if (init.validationStatus === 'Validé') {
    return {
      state: 'validated',
      label: 'Initiative validée (Public)',
      shortLabel: 'Validé',
      colorHex: '#10b981',
      textColorHex: '#6ee7b7',
      isAlert: false,
      isPulse: false,
      anomalies,
    };
  }

  return {
    state: 'pending',
    label: 'Initiative en attente d’instruction',
    shortLabel: 'En attente',
    colorHex: '#f59e0b',
    textColorHex: '#fcd34d',
    isAlert: true,
    isPulse: false,
    anomalies,
  };
}

export function resolveInitiativeCoordinates(
  init: ProjectEvent,
  centroidSlotIndex: number
): { lat: number; lng: number; isFallbackCentroid: boolean } {
  if (hasPreciseInitiativeCoords(init)) {
    return {
      lat: init.latitude!,
      lng: init.longitude!,
      isFallbackCentroid: false,
    };
  }
  const govName = init.governorate || init.governorates?.[0] || 'Tunis';
  const govMeta =
    GOVERNORATES.find((g) => g.name.toLowerCase() === govName.toLowerCase()) ||
    GOVERNORATES.find((g) => g.name === 'Tunis')!;

  const radius = 0.012 + 0.007 * Math.sqrt(centroidSlotIndex);
  const angle = (centroidSlotIndex + 2) * 2.3999632;
  return {
    lat: Number((govMeta.centroidLat + Math.sin(angle) * radius).toFixed(6)),
    lng: Number((govMeta.centroidLng + Math.cos(angle) * radius).toFixed(6)),
    isFallbackCentroid: true,
  };
}
