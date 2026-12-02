import { ICCActor, ValidationStatus } from '../models/types';

export const TUNISIA_BBOX = {
  minLat: 30.0,
  maxLat: 37.5,
  minLng: 7.5,
  maxLng: 11.6,
} as const;

export function isWithinTunisiaBoundingBox(
  lat: unknown,
  lng: unknown
): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return (
    lat >= TUNISIA_BBOX.minLat &&
    lat <= TUNISIA_BBOX.maxLat &&
    lng >= TUNISIA_BBOX.minLng &&
    lng <= TUNISIA_BBOX.maxLng
  );
}

export function isValidEmail(email?: string): boolean {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Validates standard 8-digit Tunisian phone numbers (optionally prefixed with +216 or 00216).
 */
export function isValidTunisianPhone(phone?: string): boolean {
  if (!phone) return false;
  let digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('00216')) digits = digits.slice(5);
  else if (digits.startsWith('216') && digits.length === 11) digits = digits.slice(3);
  return digits.length === 8;
}

export interface QualityCriterionResult {
  key: 'identity' | 'classification' | 'contact' | 'geolocation' | 'legal';
  label: string;
  points: number;
  passed: boolean;
  missingHint?: string;
}

export interface ActorQualityEvaluation {
  score: number; // 0..100 in steps of 20
  hasValidTunisiaGeo: boolean;
  criteria: QualityCriterionResult[];
  missingCriteria: string[];
  qualifiesForZeroTouchValidation: boolean;
  recommendedStatus: ValidationStatus;
}

/**
 * Evaluates actor completeness & integrity (Quality Score 0–100%)
 * and applies Zero-Touch Auto-Validation when score >= 80% with valid geolocation.
 */
export function computeActorQualityScore(
  actor: Partial<ICCActor>
): ActorQualityEvaluation {
  const hasIdentity = Boolean(actor.officialName && actor.officialName.trim().length >= 2);
  const hasClassification = Boolean(actor.organizationType && actor.mainSector);
  const hasContact = isValidEmail(actor.publicEmail) || isValidTunisianPhone(actor.publicPhone);

  const bboxOk = isWithinTunisiaBoundingBox(actor.latitude, actor.longitude);
  const preciseGeoFlag =
    actor.geoPrecision === 'exact_address' || actor.geoPrecision === 'approximate_locality';
  const hasValidTunisiaGeo = bboxOk && preciseGeoFlag;

  const hasLegalOrId = Boolean(
    (actor.legalStatus &&
      actor.legalStatus !== 'Autre' &&
      actor.legalStatus !== 'En cours de constitution') ||
      (actor.taxRegistrationNumber && actor.taxRegistrationNumber.trim().length >= 3)
  );

  const criteria: QualityCriterionResult[] = [
    {
      key: 'identity',
      label: 'Raison sociale / Nom',
      points: hasIdentity ? 20 : 0,
      passed: hasIdentity,
      missingHint: hasIdentity ? undefined : 'Raison sociale / Nom manquant',
    },
    {
      key: 'classification',
      label: 'Typologie & filière ICC',
      points: hasClassification ? 20 : 0,
      passed: hasClassification,
      missingHint: hasClassification ? undefined : 'Typologie ou filière ICC manquante',
    },
    {
      key: 'contact',
      label: 'Contact vérifié (Email ou Tél. 8 chiffres)',
      points: hasContact ? 20 : 0,
      passed: hasContact,
      missingHint: hasContact
        ? undefined
        : 'Email valide ou téléphone tunisien à 8 chiffres requis',
    },
    {
      key: 'geolocation',
      label: 'Géolocalisation précise (Tunisie)',
      points: hasValidTunisiaGeo ? 20 : 0,
      passed: hasValidTunisiaGeo,
      missingHint: hasValidTunisiaGeo
        ? undefined
        : 'Coordonnées GPS précises dans la zone Tunisie requises',
    },
    {
      key: 'legal',
      label: 'Statut juridique ou matricule unique',
      points: hasLegalOrId ? 20 : 0,
      passed: hasLegalOrId,
      missingHint: hasLegalOrId
        ? undefined
        : 'Statut juridique précis (hors "Autre") ou matricule fiscal / RNE manquant',
    },
  ];

  const score = criteria.reduce((sum, c) => sum + c.points, 0);
  const missingCriteria = criteria
    .map((c) => c.missingHint)
    .filter((m): m is string => Boolean(m));

  const qualifiesForZeroTouchValidation = score >= 80 && hasValidTunisiaGeo;

  return {
    score,
    hasValidTunisiaGeo,
    criteria,
    missingCriteria,
    qualifiesForZeroTouchValidation,
    recommendedStatus: qualifiesForZeroTouchValidation ? 'Validé' : 'En attente',
  };
}
