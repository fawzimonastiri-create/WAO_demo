import { Router, Request, Response } from 'express';
import { GOVERNORATES } from '../../src/models/constants';
import { GeographicPrecision } from '../../src/models/types';
import { isWithinTunisiaBoundingBox } from '../../src/utils/qualityScore';

export type GeocodingPrecisionTag =
  | 'exact_address'
  | 'city_level'
  | 'governorate_centroid'
  | 'unknown';

export interface GeocodeResult {
  found: boolean;
  latitude: number;
  longitude: number;
  geoPrecision: GeographicPrecision;
  geocodingPrecision: GeocodingPrecisionTag;
  isFallbackCentroid: boolean;
  consolidationAlert: boolean;
  provider:
    | 'nominatim_osm_structured'
    | 'nominatim_osm_city'
    | 'city_delegation_fallback'
    | 'governorate_centroid_fallback';
  displayName: string;
  queryUsed: string;
  message: string;
  rejectedOutOfBounds?: number;
}

interface NominatimHit {
  lat: string;
  lon: string;
  display_name?: string;
  type?: string;
  class?: string;
  addresstype?: string;
}

const CITY_DELEGATION_CENTROIDS: Array<{
  aliases: string[];
  label: string;
  governorate: string;
  lat: number;
  lng: number;
}> = [
  { aliases: ['djerba', 'houmt souk', 'houmet souk', 'el houch'], label: 'Houmt Souk (Djerba), Médenine', governorate: 'Médenine', lat: 33.8758, lng: 10.8575 },
  { aliases: ['midoun', 'djerba midoun'], label: 'Midoun (Djerba), Médenine', governorate: 'Médenine', lat: 33.8081, lng: 10.9923 },
  { aliases: ['ajim', 'djerba ajim'], label: 'Ajim (Djerba), Médenine', governorate: 'Médenine', lat: 33.7224, lng: 10.7525 },
  { aliases: ['guellala'], label: 'Guellala (Djerba), Médenine', governorate: 'Médenine', lat: 33.7294, lng: 10.8647 },
  { aliases: ['zarzis'], label: 'Zarzis, Médenine', governorate: 'Médenine', lat: 33.504, lng: 11.1122 },
  { aliases: ['la marsa', 'marsa', 'gammarth'], label: 'La Marsa, Tunis', governorate: 'Tunis', lat: 36.8764, lng: 10.3253 },
  { aliases: ['carthage', 'byrsa'], label: 'Carthage, Tunis', governorate: 'Tunis', lat: 36.8529, lng: 10.3233 },
  { aliases: ['sidi bou said', 'sidi bou saïd'], label: 'Sidi Bou Saïd, Tunis', governorate: 'Tunis', lat: 36.8706, lng: 10.3414 },
  { aliases: ['medina', 'médina', 'bab bhar', 'lafayette'], label: 'Centre / Médina, Tunis', governorate: 'Tunis', lat: 36.7989, lng: 10.1714 },
  { aliases: ['el jem', 'el djem'], label: 'El Jem, Mahdia', governorate: 'Mahdia', lat: 35.2964, lng: 10.7069 },
  { aliases: ['hammamet'], label: 'Hammamet, Nabeul', governorate: 'Nabeul', lat: 36.4, lng: 10.6167 },
  { aliases: ['kelibia', 'kélibia'], label: 'Kélibia, Nabeul', governorate: 'Nabeul', lat: 36.8476, lng: 11.0939 },
  { aliases: ['tabarka'], label: 'Tabarka, Jendouba', governorate: 'Jendouba', lat: 36.9544, lng: 8.7581 },
  { aliases: ['nefta'], label: 'Nefta, Tozeur', governorate: 'Tozeur', lat: 33.8731, lng: 7.8777 },
  { aliases: ['douz'], label: 'Douz, Kébili', governorate: 'Kébili', lat: 33.4663, lng: 9.0203 },
  { aliases: ['matmata'], label: 'Matmata, Gabès', governorate: 'Gabès', lat: 33.5444, lng: 9.9714 },
  { aliases: ['kerkennah'], label: 'Kerkennah, Sfax', governorate: 'Sfax', lat: 34.7031, lng: 11.1476 },
  { aliases: ['sbeitla'], label: 'Sbeïtla, Kasserine', governorate: 'Kasserine', lat: 35.2333, lng: 9.1333 },
];

async function queryStructuredNominatim(params: {
  street?: string;
  city?: string;
  state?: string;
  q?: string;
}): Promise<{ hits: NominatimHit[]; urlUsed: string }> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('format', 'json');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('limit', '5');
  url.searchParams.set('countrycodes', 'tn');

  if (params.street || params.city || params.state) {
    if (params.street) url.searchParams.set('street', params.street);
    if (params.city) url.searchParams.set('city', params.city);
    if (params.state) url.searchParams.set('state', params.state);
    url.searchParams.set('country', 'Tunisia');
  } else if (params.q) {
    url.searchParams.set('q', params.q);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ICC-Mapping-Intelligence-Tunisie/1.0 (Observatoire ICC)',
        'Accept-Language': 'fr,en,ar',
      },
    });
    if (!res.ok) return { hits: [], urlUsed: url.toString() };
    const data = await res.json();
    return {
      hits: Array.isArray(data) ? (data as NominatimHit[]) : [],
      urlUsed: url.toString(),
    };
  } catch {
    return { hits: [], urlUsed: url.toString() };
  } finally {
    clearTimeout(timer);
  }
}

function findLocalCityDelegationFallback(
  text: string,
  governorate: string
): (typeof CITY_DELEGATION_CENTROIDS)[number] | undefined {
  const lower = text.toLowerCase();
  return CITY_DELEGATION_CENTROIDS.find(
    (entry) =>
      entry.aliases.some((alias) => lower.includes(alias)) &&
      (!governorate ||
        entry.governorate.toLowerCase() === governorate.toLowerCase() ||
        lower.includes(entry.aliases[0]))
  );
}

/**
 * Structured OpenStreetMap Nominatim Geocoding with Tunisia Bounding Box guard
 * (`Lat [30.0, 37.5]`, `Lng [7.5, 11.6]`) and city/delegation fallback (`city_level`).
 */
export async function geocodeTunisiaAddress(params: {
  address?: string;
  locality?: string;
  delegation?: string;
  governorate?: string;
}): Promise<GeocodeResult> {
  const address = (params.address || '').trim();
  const locality = (params.locality || '').trim();
  const delegation = (params.delegation || '').trim();
  const governorate = (params.governorate || 'Tunis').trim();

  const cityOrDelegation = locality || delegation;
  const govMeta =
    GOVERNORATES.find((g) => g.name.toLowerCase() === governorate.toLowerCase()) ||
    GOVERNORATES.find((g) => g.name === 'Tunis')!;

  let rejectedOutOfBounds = 0;

  // Step 1: Structured Nominatim query with street + city + state + country=Tunisia
  if (address) {
    const { hits, urlUsed } = await queryStructuredNominatim({
      street: address,
      city: cityOrDelegation || govMeta.name,
      state: govMeta.name,
    });

    const validHit = hits.find((h) => {
      const lat = Number(h.lat);
      const lng = Number(h.lon);
      if (!isWithinTunisiaBoundingBox(lat, lng)) {
        rejectedOutOfBounds++;
        return false;
      }
      return true;
    });

    if (validHit) {
      const lat = Number(Number(validHit.lat).toFixed(6));
      const lng = Number(Number(validHit.lon).toFixed(6));
      return {
        found: true,
        latitude: lat,
        longitude: lng,
        geoPrecision: 'exact_address',
        geocodingPrecision: 'exact_address',
        isFallbackCentroid: false,
        consolidationAlert: false,
        provider: 'nominatim_osm_structured',
        displayName: validHit.display_name || `${address}, ${govMeta.name}`,
        queryUsed: urlUsed,
        rejectedOutOfBounds,
        message: 'Adresse géocodée via Nominatim structuré dans la zone Tunisie.',
      };
    }
  }

  // Step 2: City / Delegation structured fallback (`city_level`)
  if (cityOrDelegation) {
    const { hits, urlUsed } = await queryStructuredNominatim({
      city: cityOrDelegation,
      state: govMeta.name,
    });

    const cityHit = hits.find((h) => {
      const lat = Number(h.lat);
      const lng = Number(h.lon);
      if (!isWithinTunisiaBoundingBox(lat, lng)) {
        rejectedOutOfBounds++;
        return false;
      }
      return true;
    });

    if (cityHit) {
      const lat = Number(Number(cityHit.lat).toFixed(6));
      const lng = Number(Number(cityHit.lon).toFixed(6));
      return {
        found: true,
        latitude: lat,
        longitude: lng,
        geoPrecision: 'approximate_locality',
        geocodingPrecision: 'city_level',
        isFallbackCentroid: true,
        consolidationAlert: true,
        provider: 'nominatim_osm_city',
        displayName: cityHit.display_name || `${cityOrDelegation}, ${govMeta.name}`,
        queryUsed: urlUsed,
        rejectedOutOfBounds,
        message: `Voie exacte non trouvée : repli sur le centre de ${cityOrDelegation} (précision : city_level). Ajustez le marqueur si besoin.`,
      };
    }

    // Local built-in city/delegation table fallback (Djerba / Houmt Souk, La Marsa, El Jem, etc.)
    const localCity = findLocalCityDelegationFallback(
      `${address} ${locality} ${delegation}`,
      govMeta.name
    );
    if (localCity && isWithinTunisiaBoundingBox(localCity.lat, localCity.lng)) {
      return {
        found: true,
        latitude: localCity.lat,
        longitude: localCity.lng,
        geoPrecision: 'approximate_locality',
        geocodingPrecision: 'city_level',
        isFallbackCentroid: true,
        consolidationAlert: true,
        provider: 'city_delegation_fallback',
        displayName: localCity.label,
        queryUsed: `city=${cityOrDelegation}, state=${govMeta.name}, country=Tunisia`,
        rejectedOutOfBounds,
        message: `Repli ville/délégation (${localCity.label}, précision : city_level). Déplacez le marqueur pour un placement exact.`,
      };
    }
  }

  // Check city alias even inside raw address string (e.g. address="El Houch, Djerba", delegation="")
  const embeddedCity = findLocalCityDelegationFallback(`${address} ${locality} ${delegation}`, govMeta.name);
  if (embeddedCity && isWithinTunisiaBoundingBox(embeddedCity.lat, embeddedCity.lng)) {
    return {
      found: true,
      latitude: embeddedCity.lat,
      longitude: embeddedCity.lng,
      geoPrecision: 'approximate_locality',
      geocodingPrecision: 'city_level',
      isFallbackCentroid: true,
      consolidationAlert: true,
      provider: 'city_delegation_fallback',
      displayName: embeddedCity.label,
      queryUsed: `embedded_city(${embeddedCity.label})`,
      rejectedOutOfBounds,
      message: `Voie exacte non reconnue : repli sur ${embeddedCity.label} (précision : city_level).`,
    };
  }

  // Step 3: Governorate centroid final fallback
  return {
    found: false,
    latitude: govMeta.centroidLat,
    longitude: govMeta.centroidLng,
    geoPrecision: 'governorate_centroid',
    geocodingPrecision: 'governorate_centroid',
    isFallbackCentroid: true,
    consolidationAlert: true,
    provider: 'governorate_centroid_fallback',
    displayName: `Barycentre — Gouvernorat de ${govMeta.name}`,
    queryUsed: `state=${govMeta.name}&country=Tunisia`,
    rejectedOutOfBounds,
    message: `Adresse non reconnue dans le périmètre Tunisie : placement au barycentre (${govMeta.name}) avec alerte de consolidation.`,
  };
}

export const geocodeRouter = Router();

geocodeRouter.get('/', async (req: Request, res: Response) => {
  const result = await geocodeTunisiaAddress({
    address: req.query.address ? String(req.query.address) : undefined,
    locality: req.query.locality ? String(req.query.locality) : undefined,
    delegation: req.query.delegation ? String(req.query.delegation) : undefined,
    governorate: req.query.governorate ? String(req.query.governorate) : undefined,
  });
  res.json(result);
});
