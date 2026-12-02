/**
 * Service API Frontend — Economic Intelligence (EI-07)
 * Consomme les endpoints backend validés en EI-06-A :
 * - GET /api/v1/economic/overview
 * - GET /api/v1/actors/:id/economic
 */

import { EconomicFilterParams, EconomicOverview, ActorEconomicProfile } from '../models/types';

export class EconomicService {
  /**
   * Récupère la vue d'ensemble macro-économique avec filtres optionnels.
   * Gère la consultation publique anonymisée (k=5) ou administrative démasquée si un jeton JWT Supabase est fourni.
   * N'émet jamais d'en-tête x-admin-key côté frontend.
   */
  public static async getOverview(
    filters: EconomicFilterParams = {},
    jwtSessionToken?: string
  ): Promise<EconomicOverview> {
    const params = new URLSearchParams();
    if (filters.year) params.append('year', String(filters.year));
    if (filters.sector && filters.sector !== 'all') params.append('sector', filters.sector);
    if (filters.governorate && filters.governorate !== 'all') params.append('governorate', filters.governorate);
    if (filters.mechanismId && filters.mechanismId !== 'all') params.append('mechanismId', filters.mechanismId);

    const qs = params.toString();
    const url = `/api/v1/economic/overview${qs ? `?${qs}` : ''}`;

    const headers: Record<string, string> = {
      'Accept': 'application/json',
    };

    const cleanToken = jwtSessionToken ? jwtSessionToken.trim() : '';
    if (cleanToken) {
      headers['Authorization'] = cleanToken.startsWith('Bearer ') ? cleanToken : `Bearer ${cleanToken}`;
    }

    const res = await fetch(url, { headers });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erreur consultation vue économique (HTTP ${res.status})`);
    }

    const payload = await res.json();
    if (!payload.success || !payload.data) {
      throw new Error('Réponse API vue économique invalide.');
    }

    return payload.data as EconomicOverview;
  }

  /**
   * Récupère la fiche économique individuelle et confidentielle d'un acteur.
   * STRICTEMENT réservée aux administrateurs nominatifs avec jeton Supabase JWT (rejet 401/403 côté backend).
   * Aucune clé partagée (x-admin-key) n'est autorisée.
   */
  public static async getActorProfile(
    actorId: string,
    jwtSessionToken: string
  ): Promise<ActorEconomicProfile> {
    const url = `/api/v1/actors/${encodeURIComponent(actorId)}/economic`;

    const cleanToken = jwtSessionToken ? jwtSessionToken.trim() : '';

    const headers: Record<string, string> = {
      'Accept': 'application/json',
    };

    if (cleanToken) {
      headers['Authorization'] = cleanToken.startsWith('Bearer ') ? cleanToken : `Bearer ${cleanToken}`;
    }

    const res = await fetch(url, { headers });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const errorObj = new Error(err.message || `Accès non autorisé au profil économique (HTTP ${res.status})`) as any;
      errorObj.status = res.status;
      errorObj.code = err.error;
      throw errorObj;
    }

    const payload = await res.json();
    if (!payload.success || !payload.data) {
      throw new Error('Réponse API profil économique invalide.');
    }

    return payload.data as ActorEconomicProfile;
  }
}
