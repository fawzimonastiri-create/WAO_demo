import {
  ActorICC,
  ActorPartnershipItem,
  ActorRelationship,
  CanonicalAcquisitionSource,
  CanonicalActorStatus,
  CanonicalGeocodingPrecision,
  GeographicPrecision,
  ICCActor,
  ICCSector,
  Infrastructure,
  InitiativeRole,
  LegalStatus,
  LinkedInitiativeItem,
  ManagedInfrastructureItem,
  ManagedSpaceType,
  OrganizationType,
  PartnershipLinkType,
  ProjectEvent,
  RelationshipType,
  SocialLinks,
  ValidationStatus,
} from './types';
import {
  GOVERNORATES,
  ICC_SECTORS,
  LEGAL_STATUSES,
  ORGANIZATION_TYPES,
} from './constants';
import { computeActorQualityScore, isWithinTunisiaBoundingBox } from '../utils/qualityScore';

export const CANONICAL_ORGANIZATION_TYPES: OrganizationType[] = [...ORGANIZATION_TYPES];
export const CANONICAL_LEGAL_STATUSES: LegalStatus[] = [...LEGAL_STATUSES];

export const CANONICAL_MANAGED_SPACE_TYPES: ManagedSpaceType[] = [
  'Salle de spectacle',
  "Galerie d'exposition",
  "Studio d'enregistrement",
  'Atelier',
  'Espace polyvalent',
];

export const CANONICAL_INITIATIVE_ROLES: InitiativeRole[] = [
  'Organisateur principal',
  'Coproducteur',
  'Partenaire technique',
  "Lieu d'accueil",
];

export const CANONICAL_PARTNERSHIP_TYPES: PartnershipLinkType[] = [
  'Financement / Bailleur',
  'Coproduction',
  'Réseau professionnel',
  'Fédération',
  'Partenariat institutionnel',
];

function stripAccents(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function isValidTunisianPostalCode(postalCode?: string): boolean {
  if (!postalCode) return false;
  return /^\d{4}$/.test(postalCode.trim());
}

export function normalizeCanonicalOrganizationType(raw?: string): OrganizationType {
  const clean = stripAccents(raw || '');
  for (const ot of ORGANIZATION_TYPES) {
    if (stripAccents(ot) === clean) return ot;
  }
  if (!clean) return 'Entreprise privée / Société commerciale';
  if (
    clean.includes('ifi') ||
    clean.includes('bailleur') ||
    clean.includes('etranger') ||
    clean.includes('financiere internationale') ||
    clean.includes('cooperation')
  ) {
    return 'Institutions financières internationales et coopération';
  }
  if (
    clean.includes('onus') ||
    clean.includes('unesco') ||
    clean.includes('onud') ||
    clean.includes('pnud') ||
    clean.includes('organisation internationale')
  ) {
    return 'Agences onusiennes et organisations internationales';
  }
  if (clean.includes('capital') || clean.includes('risque') || clean.includes('impact')) {
    return 'Acteurs nationaux, capital-risque et impact';
  }
  if (clean.includes('participatif') || clean.includes('crowdfund')) {
    return 'Structure de financement participatif';
  }
  if (clean.includes('financement') || clean.includes('accompagnement') || clean.includes('incubat')) {
    return 'Structure de financement et accompagnement';
  }
  if (
    clean.includes('public') ||
    clean.includes('ministere') ||
    clean.includes('etatique') ||
    clean.includes('centre national') ||
    clean.includes('epna')
  ) {
    return 'Établissement public / Institution étatique';
  }
  if (
    clean.includes('collectif') ||
    clean.includes('tiers') ||
    clean.includes('assoc') ||
    clean.includes('ong') ||
    clean.includes('independant') ||
    clean.includes('freelance') ||
    clean.includes('artisan')
  ) {
    return "Collectif d'artistes / Tiers-lieu indépendant";
  }
  return 'Entreprise privée / Société commerciale';
}

export function normalizeCanonicalLegalStatus(raw?: string): LegalStatus {
  const clean = stripAccents(raw || '');
  for (const ls of LEGAL_STATUSES) {
    if (stripAccents(ls) === clean) return ls;
  }
  if (!clean || clean === 'autre') return 'Initiative culturelle';
  if (clean.includes('assoc') || clean.includes('ong') || clean.includes('88')) {
    return 'Organisation non gouvernementale / Association';
  }
  if (clean.includes('initiative')) {
    return 'Initiative culturelle';
  }
  if (clean.includes('sarl') || clean.includes('suarl') || clean.includes('anonyme') || /\bsa\b/.test(clean)) {
    return 'SARL / SUARL / SA';
  }
  if (clean.includes('physique') || clean.includes('auto') || clean.includes('patente')) {
    return 'Personne physique / Auto-entrepreneur';
  }
  if (clean.includes('epic') || clean.includes('epa') || clean.includes('public')) {
    return 'Établissement public (EPIC/EPA)';
  }
  return 'Initiative culturelle';
}

export function normalizeCanonicalGeocodingPrecision(
  actor: Partial<ICCActor>
): CanonicalGeocodingPrecision {
  if (actor.geocodingPrecision === 'manual_drag') return 'manual_drag';
  if (actor.geocodingPrecision === 'exact_address') return 'exact_address';
  if (
    actor.geocodingPrecision === 'city_centroid' ||
    actor.geocodingPrecision === 'city_level'
  ) {
    return 'city_centroid';
  }
  if (actor.geoPrecision === 'exact_address') return 'exact_address';
  return 'city_centroid';
}

export function canonicalPrecisionToGeoPrecision(
  precision: CanonicalGeocodingPrecision
): GeographicPrecision {
  if (precision === 'exact_address') return 'exact_address';
  return 'approximate_locality';
}

export function normalizeCanonicalStatus(actor: Partial<ICCActor>): CanonicalActorStatus {
  if (actor.canonicalStatus) return actor.canonicalStatus;
  if (actor.validationStatus === 'Validé' || actor.validationStatus === 'Consolidé') {
    return 'validated';
  }
  if (
    actor.validationStatus === 'Révision demandée' ||
    actor.validationStatus === 'Rejeté' ||
    actor.acquisitionMethod === 'file_import' ||
    actor.sourceAcquisition === 'csv_import'
  ) {
    return 'needs_review';
  }
  return 'pending';
}

export function canonicalStatusToValidationStatus(
  status: CanonicalActorStatus,
  currentValidationStatus?: ValidationStatus
): ValidationStatus {
  if (status === 'validated') return 'Validé';
  if (status === 'needs_review') {
    if (
      currentValidationStatus === 'Révision demandée' ||
      currentValidationStatus === 'Rejeté'
    ) {
      return currentValidationStatus;
    }
    return 'En attente';
  }
  return 'En attente';
}

export function normalizeCanonicalSourceAcquisition(
  actor: Partial<ICCActor>
): CanonicalAcquisitionSource {
  if (actor.sourceAcquisition) return actor.sourceAcquisition;
  if (actor.acquisitionMethod === 'file_import') return 'csv_import';
  if (actor.acquisitionMethod === 'manual_contribution') return 'manual_creation';
  if (actor.acquisitionMethod === 'web_scraping' || actor.acquisitionMethod === 'institutional_archive') {
    return 'external_contribution';
  }
  return 'manual_creation';
}

export function canonicalAcquisitionToMethod(
  src: CanonicalAcquisitionSource
): ICCActor['acquisitionMethod'] {
  if (src === 'csv_import') return 'file_import';
  if (src === 'manual_creation') return 'manual_contribution';
  if (src === 'open_budget') return 'institutional_archive';
  return 'field_survey';
}

export function mapSpaceTypeToInfrastructureType(
  spaceType: ManagedSpaceType
): Infrastructure['infrastructureType'] {
  switch (spaceType) {
    case 'Salle de spectacle':
      return 'Salle de spectacle';
    case "Galerie d'exposition":
      return "Galerie d'art";
    case "Studio d'enregistrement":
      return "Studio d'enregistrement";
    case 'Atelier':
      return 'Atelier de création';
    case 'Espace polyvalent':
    default:
      return 'Centre culturel';
  }
}

export function mapInfrastructureTypeToSpaceType(
  infraType: Infrastructure['infrastructureType']
): ManagedSpaceType {
  switch (infraType) {
    case 'Salle de spectacle':
    case 'Cinéma':
      return 'Salle de spectacle';
    case "Galerie d'art":
    case 'Musée / Monument':
      return "Galerie d'exposition";
    case "Studio d'enregistrement":
      return "Studio d'enregistrement";
    case 'Atelier de création':
      return 'Atelier';
    default:
      return 'Espace polyvalent';
  }
}

export function mapPartnershipToRelationshipType(
  linkType: PartnershipLinkType
): RelationshipType {
  switch (linkType) {
    case 'Financement / Bailleur':
      return 'funded_by';
    case 'Coproduction':
      return 'collaborator';
    case 'Réseau professionnel':
    case 'Fédération':
      return 'network_member';
    case 'Partenariat institutionnel':
    default:
      return 'partner';
  }
}

export function mapRelationshipTypeToPartnership(
  relType: RelationshipType
): PartnershipLinkType {
  switch (relType) {
    case 'funded_by':
      return 'Financement / Bailleur';
    case 'collaborator':
      return 'Coproduction';
    case 'network_member':
    case 'member_of':
      return 'Réseau professionnel';
    case 'subsidiary_of':
    case 'parent_of':
      return 'Fédération';
    case 'incubated_by':
    case 'partner':
    default:
      return 'Partenariat institutionnel';
  }
}

/**
 * Projects any internal ICCActor (+ optional linked relational records)
 * onto the Single Source of Truth `ActorICC` canonical schema.
 */
export function toActorICC(
  actor: Partial<ICCActor>,
  contextRelations?: {
    infrastructures?: Infrastructure[];
    projects?: ProjectEvent[];
    relationships?: ActorRelationship[];
  }
): ActorICC {
  const actorId = actor.id || '';
  const evalResult = computeActorQualityScore(actor);

  const infrastructures: ManagedInfrastructureItem[] =
    actor.managedInfrastructures && actor.managedInfrastructures.length > 0
      ? actor.managedInfrastructures
      : (contextRelations?.infrastructures || [])
          .filter((inf) => actorId && inf.actorId === actorId)
          .map((inf) => ({
            id: inf.id,
            nom_lieu: inf.name,
            type_espace: mapInfrastructureTypeToSpaceType(inf.infrastructureType),
            capacite_accueil: inf.capacity,
            adresse_specifique: inf.address,
          }));

  const initiatives_associees: LinkedInitiativeItem[] =
    actor.linkedInitiatives && actor.linkedInitiatives.length > 0
      ? actor.linkedInitiatives
      : (contextRelations?.projects || [])
          .filter((p) => actorId && p.organizerActorId === actorId)
          .map((p) => ({
            initiative_id: p.id,
            initiative_title: p.title,
            role: 'Organisateur principal' as InitiativeRole,
          }));

  const relations_partenariats: ActorPartnershipItem[] =
    actor.linkedPartnerships && actor.linkedPartnerships.length > 0
      ? actor.linkedPartnerships
      : (contextRelations?.relationships || [])
          .filter(
            (r) => actorId && (r.sourceActorId === actorId || r.targetActorId === actorId)
          )
          .map((r) => {
            const isSource = r.sourceActorId === actorId;
            return {
              id: r.id,
              target_actor_id: isSource ? r.targetActorId : r.sourceActorId,
              target_actor_name: isSource ? r.targetActorName : r.sourceActorName,
              type_lien: mapRelationshipTypeToPartnership(r.relationshipType),
              description: r.description,
            };
          });

  const validCoords = isWithinTunisiaBoundingBox(actor.latitude, actor.longitude);

  return {
    id: actorId,
    nom: actor.officialName || '',
    sigle_acronyme: actor.alternativeName || '',
    matricule_fiscal: actor.taxRegistrationNumber || '',
    description: actor.description || '',
    typologie_organisation: normalizeCanonicalOrganizationType(actor.organizationType),
    statut_juridique: normalizeCanonicalLegalStatus(actor.legalStatus),
    filiere_icc_principale: (actor.mainSector || ICC_SECTORS[0].name) as ICCSector,
    filieres_secondaires: actor.secondarySectors || [],
    email: actor.publicEmail || '',
    telephone: actor.publicPhone || '',
    site_web: actor.website || '',
    reseaux_sociaux: {
      facebook: actor.socialLinks?.facebook || '',
      instagram: actor.socialLinks?.instagram || '',
      linkedin: actor.socialLinks?.linkedin || '',
      youtube: actor.socialLinks?.youtube || '',
    },
    adresse_physique: actor.address || '',
    code_postal: actor.postalCode || '',
    delegation: actor.delegation || '',
    gouvernorat: actor.governorate || GOVERNORATES[0].name,
    latitude: validCoords ? actor.latitude : undefined,
    longitude: validCoords ? actor.longitude : undefined,
    geocoding_precision: normalizeCanonicalGeocodingPrecision(actor),
    status: normalizeCanonicalStatus(actor),
    source_acquisition: normalizeCanonicalSourceAcquisition(actor),
    quality_score: actor.qualityScore ?? evalResult.score,
    infrastructures,
    initiatives_associees,
    relations_partenariats,
  };
}

/**
 * Hydrates an internal `Partial<ICCActor>` from the Single Source of Truth `ActorICC`
 * without dropping any existing metadata or relational structures.
 */
export function fromActorICC(
  canonical: Partial<ActorICC>,
  existing?: Partial<ICCActor>
): Partial<ICCActor> {
  const socialLinks: SocialLinks | undefined = canonical.reseaux_sociaux
    ? {
        facebook: canonical.reseaux_sociaux.facebook?.trim() || undefined,
        instagram: canonical.reseaux_sociaux.instagram?.trim() || undefined,
        linkedin: canonical.reseaux_sociaux.linkedin?.trim() || undefined,
        youtube: canonical.reseaux_sociaux.youtube?.trim() || undefined,
      }
    : existing?.socialLinks;

  const hasValidCoords = isWithinTunisiaBoundingBox(canonical.latitude, canonical.longitude);
  const canonicalPrec =
    canonical.geocoding_precision ||
    (existing ? normalizeCanonicalGeocodingPrecision(existing) : 'city_centroid');

  const sourceAcquisition =
    canonical.source_acquisition ||
    (existing ? normalizeCanonicalSourceAcquisition(existing) : 'manual_creation');

  const canonicalStatus =
    canonical.status || (existing ? normalizeCanonicalStatus(existing) : 'pending');

  const merged: Partial<ICCActor> = {
    ...existing,
    ...(canonical.id ? { id: canonical.id } : {}),
    officialName: canonical.nom ?? existing?.officialName ?? '',
    alternativeName: canonical.sigle_acronyme ?? existing?.alternativeName,
    taxRegistrationNumber: canonical.matricule_fiscal ?? existing?.taxRegistrationNumber,
    description: canonical.description ?? existing?.description ?? '',
    organizationType: canonical.typologie_organisation
      ? normalizeCanonicalOrganizationType(canonical.typologie_organisation)
      : existing?.organizationType
      ? normalizeCanonicalOrganizationType(existing.organizationType)
      : ORGANIZATION_TYPES[0],
    legalStatus: canonical.statut_juridique
      ? normalizeCanonicalLegalStatus(canonical.statut_juridique)
      : existing?.legalStatus
      ? normalizeCanonicalLegalStatus(existing.legalStatus)
      : LEGAL_STATUSES[0],
    mainSector: canonical.filiere_icc_principale ?? existing?.mainSector ?? ICC_SECTORS[0].name,
    secondarySectors: canonical.filieres_secondaires ?? existing?.secondarySectors ?? [],
    publicEmail: canonical.email ?? existing?.publicEmail,
    publicPhone: canonical.telephone ?? existing?.publicPhone,
    website: canonical.site_web ?? existing?.website,
    socialLinks,
    address: canonical.adresse_physique ?? existing?.address,
    postalCode: canonical.code_postal ?? existing?.postalCode,
    delegation: canonical.delegation ?? existing?.delegation,
    governorate: canonical.gouvernorat ?? existing?.governorate ?? GOVERNORATES[0].name,
    latitude: hasValidCoords ? canonical.latitude : existing?.latitude,
    longitude: hasValidCoords ? canonical.longitude : existing?.longitude,
    geocodingPrecision: canonicalPrec,
    geoPrecision: hasValidCoords
      ? canonicalPrecisionToGeoPrecision(canonicalPrec)
      : existing?.geoPrecision || 'unknown',
    canonicalStatus,
    sourceAcquisition,
    acquisitionMethod: canonicalAcquisitionToMethod(sourceAcquisition),
    managedInfrastructures: canonical.infrastructures ?? existing?.managedInfrastructures ?? [],
    linkedInitiatives: canonical.initiatives_associees ?? existing?.linkedInitiatives ?? [],
    linkedPartnerships: canonical.relations_partenariats ?? existing?.linkedPartnerships ?? [],
  };

  return merged;
}
