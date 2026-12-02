import { GeographicPrecision } from '../models/types';

export type GeocodingPrecisionTag =
  | 'exact_address'
  | 'city_level'
  | 'governorate_centroid'
  | 'unknown';

export interface GeocodeResponse {
  found: boolean;
  latitude: number;
  longitude: number;
  geoPrecision: GeographicPrecision;
  geocodingPrecision?: GeocodingPrecisionTag;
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

export async function geocodeAddress(params: {
  address?: string;
  locality?: string;
  delegation?: string;
  governorate?: string;
}): Promise<GeocodeResponse> {
  const sp = new URLSearchParams();
  if (params.address) sp.set('address', params.address);
  if (params.locality) sp.set('locality', params.locality);
  if (params.delegation) sp.set('delegation', params.delegation);
  if (params.governorate) sp.set('governorate', params.governorate);

  const res = await fetch(`/api/v1/geocode?${sp.toString()}`);
  if (!res.ok) {
    throw new Error(`Erreur géocodage (${res.status})`);
  }
  return res.json() as Promise<GeocodeResponse>;
}
