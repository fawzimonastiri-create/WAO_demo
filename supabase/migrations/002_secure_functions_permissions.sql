-- ============================================================================
-- ICC MAPPING INTELLIGENCE — TUNISIE
-- Migration 002: Sécurisation des Fonctions PostgreSQL, Permissions & RLS
-- Action 05, 05B & 05C: Clôture Totale de l'Exposition RPC & Inspection Directe JWT
-- ============================================================================

-- Contexte :
-- 1. Action 05 & 05B : Redéfinition des 4 fonctions en SECURITY INVOKER et
--    séparation des 13 politiques RLS pour le rôle 'anon'.
-- 2. Action 05C : Suppression totale de l'exposition RPC de public.fn_is_icc_admin()
--    pour 'authenticated'. Pour que les politiques RLS conservent la détection
--    des administrateurs sans dépendre d'une fonction RPC, tous les contrôles
--    dans les politiques RLS sont désormais réalisés par inspection directe du JWT :
--    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin')
-- 3. Le droit EXECUTE sur les 4 fonctions (fn_is_icc_admin, fn_sync_actor_postgis_geom,
--    fn_sync_infrastructure_postgis_geom, fn_prevent_audit_tampering) est révoqué
--    pour PUBLIC, anon et authenticated. Seul service_role conserve l'accès.
--    => ZÉRO endpoint RPC exposé à l'API PostgREST publique ou authentifiée.

-- ============================================================================
-- SECTION 1 : REDÉFINITION DES 4 FONCTIONS (SECURITY INVOKER & ZÉRO RPC)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1.1 Fonction d'habilitation administrateur: fn_is_icc_admin()
-- ----------------------------------------------------------------------------
-- - Remplacement de SECURITY DEFINER par SECURITY INVOKER.
-- - search_path sécurisé = 'public, pg_temp'.
-- - Révocation totale de EXECUTE pour PUBLIC, anon et authenticated.
-- - Seul service_role conserve le droit EXECUTE pour usage interne backend éventuel.
CREATE OR REPLACE FUNCTION public.fn_is_icc_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN (
        auth.role() = 'service_role' OR
        COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin')
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public, pg_temp;

-- Permissions pour fn_is_icc_admin() : Zéro RPC
REVOKE ALL ON FUNCTION public.fn_is_icc_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_is_icc_admin() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_is_icc_admin() TO service_role;

-- ----------------------------------------------------------------------------
-- 1.2 Fonction trigger spatial acteurs: fn_sync_actor_postgis_geom()
-- ----------------------------------------------------------------------------
-- - Remplacement de SECURITY DEFINER par SECURITY INVOKER.
-- - Maintien des contrôles géographiques stricts (bounds Tunisie: lat [30.0, 37.6], lon [7.5, 12.0]).
-- - Distinction formelle entre geom (précis) et approx_geom (centroïde).
-- - Qualification explicite de toutes les fonctions PostGIS sous le schéma 'extensions'.
-- - search_path sécurisé fixé à 'public, extensions, pg_temp'.
-- - Révocation totale de l'accès direct par RPC aux rôles PUBLIC, anon et authenticated.
CREATE OR REPLACE FUNCTION public.fn_sync_actor_postgis_geom()
RETURNS TRIGGER AS $$
BEGIN
    -- Règle stricte: ne JAMAIS générer de point GPS précis depuis un centroïde de gouvernorat
    -- ou des coordonnées hors des limites de la Tunisie
    IF NEW.geo_precision IN ('exact_address', 'approximate_locality')
       AND NEW.latitude IS NOT NULL
       AND NEW.longitude IS NOT NULL
       AND NEW.latitude >= 30.0 AND NEW.latitude <= 37.6
       AND NEW.longitude >= 7.5 AND NEW.longitude <= 12.0 THEN
        NEW.geom := extensions.ST_SetSRID(extensions.ST_MakePoint(NEW.longitude::float8, NEW.latitude::float8), 4326);
    ELSE
        NEW.geom := NULL;
    END IF;

    -- Centroïde ou point approximatif isolé exclusivement dans approx_geom
    IF NEW.approximate_latitude IS NOT NULL
       AND NEW.approximate_longitude IS NOT NULL
       AND NEW.approximate_latitude >= 30.0 AND NEW.approximate_latitude <= 37.6
       AND NEW.approximate_longitude >= 7.5 AND NEW.approximate_longitude <= 12.0 THEN
        NEW.approx_geom := extensions.ST_SetSRID(extensions.ST_MakePoint(NEW.approximate_longitude::float8, NEW.approximate_latitude::float8), 4326);
    ELSE
        NEW.approx_geom := NULL;
    END IF;

    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, extensions, pg_temp;

-- Permissions pour fn_sync_actor_postgis_geom() : Zéro RPC
REVOKE ALL ON FUNCTION public.fn_sync_actor_postgis_geom() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_sync_actor_postgis_geom() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_sync_actor_postgis_geom() TO service_role;

-- ----------------------------------------------------------------------------
-- 1.3 Fonction trigger spatial infrastructures: fn_sync_infrastructure_postgis_geom()
-- ----------------------------------------------------------------------------
-- - Remplacement de SECURITY DEFINER par SECURITY INVOKER.
-- - Bornage géographique tunisien strict et qualification PostGIS 'extensions'.
-- - search_path sécurisé fixé à 'public, extensions, pg_temp'.
-- - Révocation totale de l'accès direct par RPC aux rôles PUBLIC, anon et authenticated.
CREATE OR REPLACE FUNCTION public.fn_sync_infrastructure_postgis_geom()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.geo_precision IN ('exact_address', 'approximate_locality')
       AND NEW.latitude IS NOT NULL
       AND NEW.longitude IS NOT NULL
       AND NEW.latitude >= 30.0 AND NEW.latitude <= 37.6
       AND NEW.longitude >= 7.5 AND NEW.longitude <= 12.0 THEN
        NEW.geom := extensions.ST_SetSRID(extensions.ST_MakePoint(NEW.longitude::float8, NEW.latitude::float8), 4326);
    ELSE
        NEW.geom := NULL;
    END IF;

    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, extensions, pg_temp;

-- Permissions pour fn_sync_infrastructure_postgis_geom() : Zéro RPC
REVOKE ALL ON FUNCTION public.fn_sync_infrastructure_postgis_geom() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_sync_infrastructure_postgis_geom() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_sync_infrastructure_postgis_geom() TO service_role;

-- ----------------------------------------------------------------------------
-- 1.4 Fonction d'intégrité de la table d'audit: fn_prevent_audit_tampering()
-- ----------------------------------------------------------------------------
-- - Remplacement de SECURITY DEFINER par SECURITY INVOKER.
-- - search_path sécurisé fixé à 'public, pg_temp'.
-- - Maintien absolu de l'interdiction de UPDATE et DELETE sur audit_history.
-- - Révocation totale de l'accès direct par RPC aux rôles PUBLIC, anon et authenticated.
CREATE OR REPLACE FUNCTION public.fn_prevent_audit_tampering()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'La table audit_history est strictement immuable. Les opérations UPDATE et DELETE sont interdites.';
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp;

-- Permissions pour fn_prevent_audit_tampering() : Zéro RPC
REVOKE ALL ON FUNCTION public.fn_prevent_audit_tampering() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_prevent_audit_tampering() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_prevent_audit_tampering() TO service_role;


-- ============================================================================
-- SECTION 2 : POLITIQUES RLS DE LECTURE (SÉPARATION STRICTE ANON / AUTHENTICATED)
-- ============================================================================
-- Règle d'or :
-- 1. Aucune politique RLS ne fait appel à fn_is_icc_admin()
-- 2. Pour anon : consultation publique stricte des fiches validées / actives
-- 3. Pour authenticated : consultation publique OU rôle administrateur vérifié
--    directement via JWT : COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin')

-- ----------------------------------------------------------------------------
-- 2.1 Table: icc_actors
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read actors" ON icc_actors;
DROP POLICY IF EXISTS "Anon read actors" ON icc_actors;
CREATE POLICY "Anon read actors" ON icc_actors
FOR SELECT TO anon
USING (
    validation_status = 'Validé'
);

DROP POLICY IF EXISTS "Authenticated read actors" ON icc_actors;
CREATE POLICY "Authenticated read actors" ON icc_actors
FOR SELECT TO authenticated
USING (
    validation_status = 'Validé' OR
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin')
);

-- ----------------------------------------------------------------------------
-- 2.2 Table: actor_secondary_sectors
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read secondary sectors" ON actor_secondary_sectors;
DROP POLICY IF EXISTS "Anon read secondary sectors" ON actor_secondary_sectors;
CREATE POLICY "Anon read secondary sectors" ON actor_secondary_sectors
FOR SELECT TO anon
USING (
    EXISTS (
        SELECT 1 FROM icc_actors
        WHERE icc_actors.id = actor_secondary_sectors.actor_id
          AND icc_actors.validation_status = 'Validé'
    )
);

DROP POLICY IF EXISTS "Authenticated read secondary sectors" ON actor_secondary_sectors;
CREATE POLICY "Authenticated read secondary sectors" ON actor_secondary_sectors
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    EXISTS (
        SELECT 1 FROM icc_actors
        WHERE icc_actors.id = actor_secondary_sectors.actor_id
          AND icc_actors.validation_status = 'Validé'
    )
);

-- ----------------------------------------------------------------------------
-- 2.3 Table: actor_activities
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read activities" ON actor_activities;
DROP POLICY IF EXISTS "Anon read activities" ON actor_activities;
CREATE POLICY "Anon read activities" ON actor_activities
FOR SELECT TO anon
USING (
    EXISTS (
        SELECT 1 FROM icc_actors
        WHERE icc_actors.id = actor_activities.actor_id
          AND icc_actors.validation_status = 'Validé'
    )
);

DROP POLICY IF EXISTS "Authenticated read activities" ON actor_activities;
CREATE POLICY "Authenticated read activities" ON actor_activities
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    EXISTS (
        SELECT 1 FROM icc_actors
        WHERE icc_actors.id = actor_activities.actor_id
          AND icc_actors.validation_status = 'Validé'
    )
);

-- ----------------------------------------------------------------------------
-- 2.4 Table: actor_tags
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read tags" ON actor_tags;
DROP POLICY IF EXISTS "Anon read tags" ON actor_tags;
CREATE POLICY "Anon read tags" ON actor_tags
FOR SELECT TO anon
USING (
    EXISTS (
        SELECT 1 FROM icc_actors
        WHERE icc_actors.id = actor_tags.actor_id
          AND icc_actors.validation_status = 'Validé'
    )
);

DROP POLICY IF EXISTS "Authenticated read tags" ON actor_tags;
CREATE POLICY "Authenticated read tags" ON actor_tags
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    EXISTS (
        SELECT 1 FROM icc_actors
        WHERE icc_actors.id = actor_tags.actor_id
          AND icc_actors.validation_status = 'Validé'
    )
);

-- ----------------------------------------------------------------------------
-- 2.5 Table: infrastructures
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read infrastructures" ON infrastructures;
DROP POLICY IF EXISTS "Anon read infrastructures" ON infrastructures;
CREATE POLICY "Anon read infrastructures" ON infrastructures
FOR SELECT TO anon
USING (
    status = 'Opérationnel' AND (
        actor_id IS NULL OR
        EXISTS (
            SELECT 1 FROM icc_actors
            WHERE icc_actors.id = infrastructures.actor_id
              AND icc_actors.validation_status = 'Validé'
        )
    )
);

DROP POLICY IF EXISTS "Authenticated read infrastructures" ON infrastructures;
CREATE POLICY "Authenticated read infrastructures" ON infrastructures
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR (
        status = 'Opérationnel' AND (
            actor_id IS NULL OR
            EXISTS (
                SELECT 1 FROM icc_actors
                WHERE icc_actors.id = infrastructures.actor_id
                  AND icc_actors.validation_status = 'Validé'
            )
        )
    )
);

-- ----------------------------------------------------------------------------
-- 2.6 Table: projects_events
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read projects events" ON projects_events;
DROP POLICY IF EXISTS "Anon read projects events" ON projects_events;
CREATE POLICY "Anon read projects events" ON projects_events
FOR SELECT TO anon
USING (
    status IN ('Confirmé', 'En cours', 'Terminé')
);

DROP POLICY IF EXISTS "Authenticated read projects events" ON projects_events;
CREATE POLICY "Authenticated read projects events" ON projects_events
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    status IN ('Confirmé', 'En cours', 'Terminé')
);

-- ----------------------------------------------------------------------------
-- 2.7 Table: project_event_sectors
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read project sectors" ON project_event_sectors;
DROP POLICY IF EXISTS "Anon read project sectors" ON project_event_sectors;
CREATE POLICY "Anon read project sectors" ON project_event_sectors
FOR SELECT TO anon
USING (
    EXISTS (
        SELECT 1 FROM projects_events
        WHERE projects_events.id = project_event_sectors.project_id
          AND projects_events.status IN ('Confirmé', 'En cours', 'Terminé')
    )
);

DROP POLICY IF EXISTS "Authenticated read project sectors" ON project_event_sectors;
CREATE POLICY "Authenticated read project sectors" ON project_event_sectors
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    EXISTS (
        SELECT 1 FROM projects_events
        WHERE projects_events.id = project_event_sectors.project_id
          AND projects_events.status IN ('Confirmé', 'En cours', 'Terminé')
    )
);

-- ----------------------------------------------------------------------------
-- 2.8 Table: project_event_governorates
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read project governorates" ON project_event_governorates;
DROP POLICY IF EXISTS "Anon read project governorates" ON project_event_governorates;
CREATE POLICY "Anon read project governorates" ON project_event_governorates
FOR SELECT TO anon
USING (
    EXISTS (
        SELECT 1 FROM projects_events
        WHERE projects_events.id = project_event_governorates.project_id
          AND projects_events.status IN ('Confirmé', 'En cours', 'Terminé')
    )
);

DROP POLICY IF EXISTS "Authenticated read project governorates" ON project_event_governorates;
CREATE POLICY "Authenticated read project governorates" ON project_event_governorates
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    EXISTS (
        SELECT 1 FROM projects_events
        WHERE projects_events.id = project_event_governorates.project_id
          AND projects_events.status IN ('Confirmé', 'En cours', 'Terminé')
    )
);

-- ----------------------------------------------------------------------------
-- 2.9 Table: funding_mechanisms
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read funding mechanisms" ON funding_mechanisms;
DROP POLICY IF EXISTS "Anon read funding mechanisms" ON funding_mechanisms;
CREATE POLICY "Anon read funding mechanisms" ON funding_mechanisms
FOR SELECT TO anon
USING (
    status IN ('Ouvert', 'Permanent')
);

DROP POLICY IF EXISTS "Authenticated read funding mechanisms" ON funding_mechanisms;
CREATE POLICY "Authenticated read funding mechanisms" ON funding_mechanisms
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    status IN ('Ouvert', 'Permanent')
);

-- ----------------------------------------------------------------------------
-- 2.10 Table: funding_mechanism_sectors
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read funding sectors" ON funding_mechanism_sectors;
DROP POLICY IF EXISTS "Anon read funding sectors" ON funding_mechanism_sectors;
CREATE POLICY "Anon read funding sectors" ON funding_mechanism_sectors
FOR SELECT TO anon
USING (
    EXISTS (
        SELECT 1 FROM funding_mechanisms
        WHERE funding_mechanisms.id = funding_mechanism_sectors.funding_id
          AND funding_mechanisms.status IN ('Ouvert', 'Permanent')
    )
);

DROP POLICY IF EXISTS "Authenticated read funding sectors" ON funding_mechanism_sectors;
CREATE POLICY "Authenticated read funding sectors" ON funding_mechanism_sectors
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    EXISTS (
        SELECT 1 FROM funding_mechanisms
        WHERE funding_mechanisms.id = funding_mechanism_sectors.funding_id
          AND funding_mechanisms.status IN ('Ouvert', 'Permanent')
    )
);

-- ----------------------------------------------------------------------------
-- 2.11 Table: actor_relationships
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read relationships" ON actor_relationships;
DROP POLICY IF EXISTS "Anon read relationships" ON actor_relationships;
CREATE POLICY "Anon read relationships" ON actor_relationships
FOR SELECT TO anon
USING (
    EXISTS (
        SELECT 1 FROM icc_actors a1
        WHERE a1.id = actor_relationships.source_actor_id
          AND a1.validation_status = 'Validé'
    )
    AND
    EXISTS (
        SELECT 1 FROM icc_actors a2
        WHERE a2.id = actor_relationships.target_actor_id
          AND a2.validation_status = 'Validé'
    )
);

DROP POLICY IF EXISTS "Authenticated read relationships" ON actor_relationships;
CREATE POLICY "Authenticated read relationships" ON actor_relationships
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR (
        EXISTS (
            SELECT 1 FROM icc_actors a1
            WHERE a1.id = actor_relationships.source_actor_id
              AND a1.validation_status = 'Validé'
        )
        AND
        EXISTS (
            SELECT 1 FROM icc_actors a2
            WHERE a2.id = actor_relationships.target_actor_id
              AND a2.validation_status = 'Validé'
        )
    )
);

-- ----------------------------------------------------------------------------
-- 2.12 Table: data_sources
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read sources" ON data_sources;
DROP POLICY IF EXISTS "Anon read sources" ON data_sources;
CREATE POLICY "Anon read sources" ON data_sources
FOR SELECT TO anon
USING (
    status = 'Actif'
);

DROP POLICY IF EXISTS "Authenticated read sources" ON data_sources;
CREATE POLICY "Authenticated read sources" ON data_sources
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    status = 'Actif'
);

-- ----------------------------------------------------------------------------
-- 2.13 Table: data_source_sectors
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read data source sectors" ON data_source_sectors;
DROP POLICY IF EXISTS "Anon read data source sectors" ON data_source_sectors;
CREATE POLICY "Anon read data source sectors" ON data_source_sectors
FOR SELECT TO anon
USING (
    EXISTS (
        SELECT 1 FROM data_sources
        WHERE data_sources.id = data_source_sectors.source_id
          AND data_sources.status = 'Actif'
    )
);

DROP POLICY IF EXISTS "Authenticated read data source sectors" ON data_source_sectors;
CREATE POLICY "Authenticated read data source sectors" ON data_source_sectors
FOR SELECT TO authenticated
USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin') OR
    EXISTS (
        SELECT 1 FROM data_sources
        WHERE data_sources.id = data_source_sectors.source_id
          AND data_sources.status = 'Actif'
    )
);


-- ============================================================================
-- SECTION 3 : POLITIQUES RLS DE MUTATION ET AUDIT (INSPECTION DIRECTE JWT)
-- ============================================================================
-- Suppression de tout appel résiduel à fn_is_icc_admin() sur les mutations

-- 3.1 icc_actors (Mutations)
DROP POLICY IF EXISTS "Admin insert actors" ON icc_actors;
CREATE POLICY "Admin insert actors" ON icc_actors
FOR INSERT TO authenticated
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin update actors" ON icc_actors;
CREATE POLICY "Admin update actors" ON icc_actors
FOR UPDATE TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin delete actors" ON icc_actors;
CREATE POLICY "Admin delete actors" ON icc_actors
FOR DELETE TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

-- 3.2 Tables enfants des acteurs (Mutations)
DROP POLICY IF EXISTS "Admin mutate secondary sectors" ON actor_secondary_sectors;
CREATE POLICY "Admin mutate secondary sectors" ON actor_secondary_sectors
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin mutate activities" ON actor_activities;
CREATE POLICY "Admin mutate activities" ON actor_activities
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin mutate tags" ON actor_tags;
CREATE POLICY "Admin mutate tags" ON actor_tags
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

-- 3.3 infrastructures (Mutations)
DROP POLICY IF EXISTS "Admin mutate infrastructures" ON infrastructures;
CREATE POLICY "Admin mutate infrastructures" ON infrastructures
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

-- 3.4 projects_events & child tables (Mutations)
DROP POLICY IF EXISTS "Admin mutate projects events" ON projects_events;
CREATE POLICY "Admin mutate projects events" ON projects_events
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin mutate project sectors" ON project_event_sectors;
CREATE POLICY "Admin mutate project sectors" ON project_event_sectors
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin mutate project governorates" ON project_event_governorates;
CREATE POLICY "Admin mutate project governorates" ON project_event_governorates
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

-- 3.5 funding_mechanisms & child tables (Mutations)
DROP POLICY IF EXISTS "Admin mutate funding mechanisms" ON funding_mechanisms;
CREATE POLICY "Admin mutate funding mechanisms" ON funding_mechanisms
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin mutate funding sectors" ON funding_mechanism_sectors;
CREATE POLICY "Admin mutate funding sectors" ON funding_mechanism_sectors
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

-- 3.6 actor_relationships (Mutations)
DROP POLICY IF EXISTS "Admin mutate relationships" ON actor_relationships;
CREATE POLICY "Admin mutate relationships" ON actor_relationships
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

-- 3.7 data_sources & child tables (Mutations)
DROP POLICY IF EXISTS "Admin mutate sources" ON data_sources;
CREATE POLICY "Admin mutate sources" ON data_sources
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin mutate data source sectors" ON data_source_sectors;
CREATE POLICY "Admin mutate data source sectors" ON data_source_sectors
FOR ALL TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

-- 3.8 contributions (Consultation & Traitement Admin)
DROP POLICY IF EXISTS "Admin read contributions" ON contributions;
CREATE POLICY "Admin read contributions" ON contributions
FOR SELECT TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin update contributions" ON contributions;
CREATE POLICY "Admin update contributions" ON contributions
FOR UPDATE TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'))
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin delete contributions" ON contributions;
CREATE POLICY "Admin delete contributions" ON contributions
FOR DELETE TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

-- 3.9 audit_history (Consultation & Insertion Admin)
DROP POLICY IF EXISTS "Admin read audit" ON audit_history;
CREATE POLICY "Admin read audit" ON audit_history
FOR SELECT TO authenticated
USING (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));

DROP POLICY IF EXISTS "Admin insert audit" ON audit_history;
CREATE POLICY "Admin insert audit" ON audit_history
FOR INSERT TO authenticated
WITH CHECK (COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'icc_admin'));


-- ============================================================================
-- SECTION 4 : COMMENTAIRES ET TRAÇABILITÉ DE MIGRATION
-- ============================================================================
COMMENT ON FUNCTION public.fn_is_icc_admin() IS 'Fonction d''habilitation administrative interne (SECURITY INVOKER, EXECUTE révoqué pour anon et authenticated, zéro exposition RPC)';
COMMENT ON FUNCTION public.fn_sync_actor_postgis_geom() IS 'Déclencheur de synchronisation géométrique PostGIS pour icc_actors (SECURITY INVOKER, non exposé RPC)';
COMMENT ON FUNCTION public.fn_sync_infrastructure_postgis_geom() IS 'Déclencheur de synchronisation géométrique PostGIS pour infrastructures (SECURITY INVOKER, non exposé RPC)';
COMMENT ON FUNCTION public.fn_prevent_audit_tampering() IS 'Déclencheur d''immuabilité pour audit_history (SECURITY INVOKER, non exposé RPC)';
