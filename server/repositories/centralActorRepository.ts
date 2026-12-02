/**
 * Central Actor Repository for Supabase PostgreSQL + PostGIS
 * Handles bi-directional mapping between domain entities and relational DB rows.
 */

import { supabaseManager } from '../supabaseClient';
import { ICCActor, GeographicPrecision, DataProvenance, ValidationStatus } from '../../src/models/types';

export interface DatabaseActorRow {
  id: string;
  slug?: string;
  official_name: string;
  alternative_name?: string;
  tax_registration_number?: string;
  description: string;
  website?: string;
  public_email?: string;
  public_phone?: string;
  organization_type: string;
  legal_status: string;
  main_sector: string;
  subsector?: string;
  business_model?: string;
  governorate: string;
  delegation?: string;
  locality?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  geo_precision: string;
  approximate_latitude?: number | null;
  approximate_longitude?: number | null;
  source_url?: string;
  source_reference?: string;
  is_source_verified: boolean;
  collection_date: string;
  publication_date?: string | null;
  last_verification_date: string;
  acquisition_method: string;
  confidence_level: string;
  validation_status: string;
  data_provenance: string;
  is_demo_data: boolean;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export class CentralActorRepository {
  /**
   * Maps relational DB row (snake_case) to application domain ICCActor (camelCase)
   */
  public mapRowToActor(row: DatabaseActorRow, secondarySectors: string[] = [], activities: string[] = [], tags: string[] = []): ICCActor {
    return {
      id: row.id,
      officialName: row.official_name,
      alternativeName: row.alternative_name || undefined,
      taxRegistrationNumber: row.tax_registration_number || undefined,
      description: row.description || '',
      website: row.website || undefined,
      publicEmail: row.public_email || undefined,
      publicPhone: row.public_phone || undefined,
      organizationType: row.organization_type as any,
      legalStatus: row.legal_status as any,
      mainSector: row.main_sector as any,
      subsector: row.subsector || undefined,
      secondarySectors: secondarySectors as any,
      activities: activities,
      businessModel: row.business_model as any,
      governorate: row.governorate as any,
      delegation: row.delegation || undefined,
      locality: row.locality || undefined,
      address: row.address || undefined,
      latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : undefined,
      longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : undefined,
      geoPrecision: (row.geo_precision as GeographicPrecision) || 'unknown',
      sourceUrl: row.source_url || undefined,
      sourceReference: row.source_reference || undefined,
      isSourceVerified: Boolean(row.is_source_verified),
      collectionDate: row.collection_date,
      publicationDate: row.publication_date || undefined,
      lastVerificationDate: row.last_verification_date,
      acquisitionMethod: row.acquisition_method as any,
      confidenceLevel: row.confidence_level as any,
      validationStatus: (row.validation_status as ValidationStatus) || 'En attente',
      dataProvenance: (row.data_provenance as DataProvenance) || 'contributed',
      isDemoData: Boolean(row.is_demo_data),
      tags: tags,
      history: [],
      notes: row.notes || undefined,
    };
  }

  /**
   * Maps application domain ICCActor (camelCase) to relational DB row (snake_case)
   */
  public mapActorToRow(actor: Partial<ICCActor>): Partial<DatabaseActorRow> {
    const row: Record<string, any> = {
      official_name: actor.officialName,
      alternative_name: actor.alternativeName || null,
      tax_registration_number: actor.taxRegistrationNumber || null,
      description: actor.description || '',
      website: actor.website || null,
      public_email: actor.publicEmail || null,
      public_phone: actor.publicPhone || null,
      organization_type: actor.organizationType,
      legal_status: actor.legalStatus || 'Autre',
      main_sector: actor.mainSector,
      subsector: actor.subsector || null,
      business_model: actor.businessModel || null,
      governorate: actor.governorate,
      delegation: actor.delegation || null,
      locality: actor.locality || null,
      address: actor.address || null,
      latitude: actor.latitude !== undefined ? actor.latitude : null,
      longitude: actor.longitude !== undefined ? actor.longitude : null,
      geo_precision: actor.geoPrecision || 'unknown',
      source_url: actor.sourceUrl || null,
      source_reference: actor.sourceReference || null,
      is_source_verified: Boolean(actor.isSourceVerified),
      collection_date: actor.collectionDate || new Date().toISOString(),
      publication_date: actor.publicationDate || null,
      last_verification_date: actor.lastVerificationDate || new Date().toISOString(),
      acquisition_method: actor.acquisitionMethod || 'manual_contribution',
      confidence_level: actor.confidenceLevel || 'Moyen',
      validation_status: actor.validationStatus || 'En attente',
      data_provenance: actor.dataProvenance || 'contributed',
      is_demo_data: Boolean(actor.isDemoData),
      notes: actor.notes || null,
    };

    if (actor.id) {
      row.id = actor.id;
    }

    return row as Partial<DatabaseActorRow>;
  }

  /**
   * Retrieve all actors with optional filters.
   * Enforces validation_status = 'Validé' for non-admin callers.
   */
  public async getActors(options: {
    governorate?: string;
    mainSector?: string;
    validationStatus?: string;
    limit?: number;
    offset?: number;
    search?: string;
    isAdmin?: boolean;
  } = {}): Promise<{ actors: ICCActor[]; total: number }> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client not configured');
    }

    let query = client.from('icc_actors').select('*', { count: 'exact' });

    // Security boundary: Non-admin users can ONLY see validated actors
    if (!options.isAdmin) {
      query = query.eq('validation_status', 'Validé');
    } else if (options.validationStatus && options.validationStatus !== 'all') {
      query = query.eq('validation_status', options.validationStatus);
    }

    if (options.governorate && options.governorate !== 'all') {
      query = query.eq('governorate', options.governorate);
    }
    if (options.mainSector && options.mainSector !== 'all') {
      query = query.eq('main_sector', options.mainSector);
    }
    if (options.search) {
      query = query.or(`official_name.ilike.%${options.search}%,description.ilike.%${options.search}%`);
    }

    const limit = options.limit || 100;
    const offset = options.offset || 0;
    query = query.order('official_name', { ascending: true }).range(offset, offset + limit - 1);

    const { data, count, error } = await query;
    if (error) {
      throw new Error(`Supabase query error: ${error.message}`);
    }

    const actors = (data || []).map((row) => this.mapRowToActor(row as DatabaseActorRow));
    return { actors, total: count || 0 };
  }

  /**
   * Retrieve single actor by UUID.
   * Returns null if non-admin and actor is not validated.
   */
  public async getActorById(id: string, isAdmin = false): Promise<ICCActor | null> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client not configured');
    }

    const { data, error } = await client
      .from('icc_actors')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch actor ${id}: ${error.message}`);
    }
    if (!data) return null;

    // Security boundary: Non-admin callers cannot access pending or rejected records
    if (!isAdmin && data.validation_status !== 'Validé') {
      return null;
    }

    // Fetch secondary sectors, activities, tags
    const [secRes, actRes, tagRes] = await Promise.all([
      client.from('actor_secondary_sectors').select('sector').eq('actor_id', id),
      client.from('actor_activities').select('activity_name').eq('actor_id', id),
      client.from('actor_tags').select('tag').eq('actor_id', id),
    ]);

    const secondarySectors = (secRes.data || []).map((s: any) => s.sector);
    const activities = (actRes.data || []).map((a: any) => a.activity_name);
    const tags = (tagRes.data || []).map((t: any) => t.tag);

    return this.mapRowToActor(data as DatabaseActorRow, secondarySectors, activities, tags);
  }

  /**
   * Create an actor in Supabase
   */
  public async createActor(actor: Partial<ICCActor>, author = 'API User'): Promise<ICCActor> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client not configured');
    }

    const row = this.mapActorToRow(actor);
    const { data, error } = await client
      .from('icc_actors')
      .insert(row)
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to create actor: ${error.message}`);
    }

    const createdActorId = data.id;

    // Insert secondary sectors if present
    if (actor.secondarySectors && actor.secondarySectors.length > 0) {
      const secRows = actor.secondarySectors.map((s) => ({
        actor_id: createdActorId,
        sector: s,
      }));
      await client.from('actor_secondary_sectors').insert(secRows);
    }

    // Insert activities if present
    if (actor.activities && actor.activities.length > 0) {
      const actRows = actor.activities.map((a) => ({
        actor_id: createdActorId,
        activity_name: a,
      }));
      await client.from('actor_activities').insert(actRows);
    }

    // Insert tags if present
    if (actor.tags && actor.tags.length > 0) {
      const tagRows = actor.tags.map((t) => ({
        actor_id: createdActorId,
        tag: t,
      }));
      await client.from('actor_tags').insert(tagRows);
    }

    // Log to audit_history
    await client.from('audit_history').insert({
      entity_type: 'actor',
      entity_id: createdActorId,
      action: 'creation',
      author,
      details: `Création de la fiche "${actor.officialName}"`,
      previous_values: null,
    });

    return this.getActorById(createdActorId) as Promise<ICCActor>;
  }

  /**
   * Update an existing actor
   */
  public async updateActor(id: string, updates: Partial<ICCActor>, author = 'API User', reason = 'Mise à jour fiche'): Promise<ICCActor> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client not configured');
    }

    const existing = await this.getActorById(id, true);
    if (!existing) {
      throw new Error(`Acteur avec l'ID ${id} non trouvé`);
    }

    // Preserve spatial properties (latitude, longitude, geoPrecision) and required fields during partial updates (e.g. validation mutations)
    const mergedActor: Partial<ICCActor> = {
      ...existing,
      ...updates,
      latitude:
        typeof updates.latitude === 'number' && !Number.isNaN(updates.latitude)
          ? updates.latitude
          : existing.latitude,
      longitude:
        typeof updates.longitude === 'number' && !Number.isNaN(updates.longitude)
          ? updates.longitude
          : existing.longitude,
      geoPrecision: updates.geoPrecision ?? existing.geoPrecision,
      id,
    };

    const rowUpdates = this.mapActorToRow(mergedActor);
    delete rowUpdates.id; // avoid mutating primary key

    const { data, error } = await client
      .from('icc_actors')
      .update(rowUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to update actor ${id}: ${error.message}`);
    }

    // Update secondary sectors if explicitly provided
    if (updates.secondarySectors !== undefined) {
      await client.from('actor_secondary_sectors').delete().eq('actor_id', id);
      if (updates.secondarySectors.length > 0) {
        const secRows = updates.secondarySectors.map((s) => ({
          actor_id: id,
          sector: s,
        }));
        await client.from('actor_secondary_sectors').insert(secRows);
      }
    }

    // Audit log
    await client.from('audit_history').insert({
      entity_type: 'actor',
      entity_id: id,
      action: 'update',
      author,
      details: reason,
      previous_values: existing,
    });

    return this.getActorById(id, true) as Promise<ICCActor>;
  }

  /**
   * Delete an existing actor.
   * Logs deletion to audit_history BEFORE removing entity to guarantee persistent traceability.
   * Child tables cascade on delete, while audit_history remains intact and immutable.
   */
  public async deleteActor(id: string, author = 'Administrateur', reason = 'Suppression fiche'): Promise<boolean> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client not configured');
    }

    const existing = await this.getActorById(id, true);
    if (!existing) {
      return false;
    }

    // 1. Audit log recorded BEFORE deleting the entity to guarantee traceability
    const { error: auditErr } = await client.from('audit_history').insert({
      entity_type: 'actor',
      entity_id: id,
      action: 'deletion',
      author,
      details: reason,
      previous_values: existing,
    });

    if (auditErr) {
      throw new Error(`Échec de journalisation d'audit avant suppression: ${auditErr.message}`);
    }

    // 2. Delete the actor from icc_actors (child tables cascade on delete)
    const { error: deleteErr } = await client.from('icc_actors').delete().eq('id', id);
    if (deleteErr) {
      throw new Error(`Failed to delete actor ${id}: ${deleteErr.message}`);
    }

    return true;
  }

  /**
   * Spatial query: retrieve actors within radius (in km) or with valid coordinates.
   * Restricts to validated actors for public/non-admin requests.
   */
  public async getSpatialActors(params: {
    lat?: number;
    lng?: number;
    radiusKm?: number;
    governorate?: string;
    isAdmin?: boolean;
  } = {}): Promise<ICCActor[]> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client not configured');
    }

    let query = client
      .from('icc_actors')
      .select('*')
      .not('latitude', 'is', null)
      .not('longitude', 'is', null);

    // Security Rule: Public spatial queries must only return validated actors
    if (!params.isAdmin) {
      query = query.eq('validation_status', 'Validé');
    }

    if (params.governorate && params.governorate !== 'all') {
      query = query.eq('governorate', params.governorate);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Spatial query error: ${error.message}`);
    }

    let list = (data || []).map((row) => this.mapRowToActor(row as DatabaseActorRow));

    // If coordinates & radius supplied, calculate distance filter using Haversine
    if (params.lat !== undefined && params.lng !== undefined && params.radiusKm) {
      const r = params.radiusKm;
      const originLat = params.lat;
      const originLng = params.lng;

      list = list.filter((a) => {
        if (!a.latitude || !a.longitude) return false;
        const dLat = ((a.latitude - originLat) * Math.PI) / 180;
        const dLon = ((a.longitude - originLng) * Math.PI) / 180;
        const lat1 = (originLat * Math.PI) / 180;
        const lat2 = (a.latitude * Math.PI) / 180;
        const sinDLat = Math.sin(dLat / 2);
        const sinDLon = Math.sin(dLon / 2);
        const aDist =
          sinDLat * sinDLat +
          sinDLon * sinDLon * Math.cos(lat1) * Math.cos(lat2);
        const c = 2 * Math.atan2(Math.sqrt(aDist), Math.sqrt(1 - aDist));
        const distanceKm = 6371 * c;
        return distanceKm <= r;
      });
    }

    return list;
  }

  /**
   * Duplicate detection on Supabase database
   */
  public async findDuplicates(): Promise<any[]> {
    const client = supabaseManager.getClient();
    if (!client) {
      throw new Error('Supabase client not configured');
    }

    const { data, error } = await client.from('icc_actors').select('*');
    if (error) {
      throw new Error(`Failed to scan for duplicates: ${error.message}`);
    }

    const actors = (data || []).map((row) => this.mapRowToActor(row as DatabaseActorRow));
    const duplicates: any[] = [];

    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const a = actors[i];
        const b = actors[j];
        const reasons: string[] = [];

        // Exact or normalized name
        const normA = a.officialName.toLowerCase().replace(/[^a-z0-9]/g, '');
        const normB = b.officialName.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normA && normB && normA === normB) {
          reasons.push('Dénomination identique');
        }

        // Tax registration
        if (
          a.taxRegistrationNumber &&
          b.taxRegistrationNumber &&
          a.taxRegistrationNumber.trim().toLowerCase() === b.taxRegistrationNumber.trim().toLowerCase()
        ) {
          reasons.push(`Identifiant fiscal/RNE identique (${a.taxRegistrationNumber})`);
        }

        // Email
        if (
          a.publicEmail &&
          b.publicEmail &&
          a.publicEmail.toLowerCase() === b.publicEmail.toLowerCase()
        ) {
          reasons.push(`Email identique (${a.publicEmail})`);
        }

        if (reasons.length > 0) {
          duplicates.push({
            id: `${a.id}_${b.id}`,
            actorA: a,
            actorB: b,
            reasons,
            similarityScore: reasons.length > 1 ? 1.0 : 0.85,
          });
        }
      }
    }

    return duplicates;
  }
}

export const centralActorRepo = new CentralActorRepository();
