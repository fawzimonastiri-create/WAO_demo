-- ============================================================================
-- ICC MAPPING INTELLIGENCE — TUNISIE
-- Supabase PostgreSQL + PostGIS Hardened Migration (Version 1.1.0)
-- Observatoire des Industries Culturelles & Créatives
-- ============================================================================

-- 1. Extensions Setup (Supabase installs extensions into the 'extensions' schema)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "postgis" WITH SCHEMA extensions;

-- Ensure schema permissions
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated, service_role;

-- 2. Enumerated Domain Types (Idempotent creation)
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'icc_sector_enum') THEN
        CREATE TYPE icc_sector_enum AS ENUM (
            'Arts visuels & Plastiques',
            'Patrimoine culturel & Musées',
            'Cinéma, Audiovisuel & Animation',
            'Musique, Spectacle vivant & Théâtre',
            'Jeux vidéo, e-Sport & XR',
            'Design, Mode & Métiers d''art',
            'Édition, Presse & Littérature',
            'Médias numériques & Podcast',
            'Architecture & Urbanisme culturel',
            'Tiers-lieux & Fablabs culturels'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'governorate_enum') THEN
        CREATE TYPE governorate_enum AS ENUM (
            'Ariana', 'Béja', 'Ben Arous', 'Bizerte', 'Gabès', 'Gafsa',
            'Jendouba', 'Kairouan', 'Kasserine', 'Kébili', 'Le Kef', 'Mahdia',
            'Manouba', 'Médenine', 'Monastir', 'Nabeul', 'Sfax', 'Sidi Bouzid',
            'Siliana', 'Sousse', 'Tataouine', 'Tozeur', 'Tunis', 'Zaghouan'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'organization_type_enum') THEN
        CREATE TYPE organization_type_enum AS ENUM (
            'Entreprise privée (SARL, SUARL, SA)',
            'Start-up ICC / Tech créative',
            'Association culturelle / ONG',
            'Établissement public / Ministère / Centre',
            'Collectif d''artistes / Tiers-lieu',
            'Institut culturel étranger / Bailleur',
            'Université / École / Recherche',
            'Indépendant / Freelance / Artisan'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'legal_status_enum') THEN
        CREATE TYPE legal_status_enum AS ENUM (
            'SARL / SUARL',
            'Société Anonyme (SA)',
            'Association (Loi 2011-88)',
            'Personne physique / Patente',
            'Établissement public (EPA / EPIC)',
            'Société coopérative',
            'En cours de constitution',
            'Autre'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'business_model_enum') THEN
        CREATE TYPE business_model_enum AS ENUM (
            'Vente directe de biens & créations',
            'Prestations de services créatifs (B2B)',
            'Billetterie & Événementiel',
            'Subventions publiques & Coopération',
            'Mécénat privé & Sponsoring',
            'Modèle hybride / Mixte',
            'Abonnement / Adhésions'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'validation_status_enum') THEN
        CREATE TYPE validation_status_enum AS ENUM (
            'Validé',
            'En attente',
            'Rejeté',
            'Nouveau',
            'Révision demandée'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'confidence_level_enum') THEN
        CREATE TYPE confidence_level_enum AS ENUM (
            'Faible',
            'Moyen',
            'Élevé',
            'Vérifié sur le terrain'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'geo_precision_enum') THEN
        CREATE TYPE geo_precision_enum AS ENUM (
            'exact_address',
            'approximate_locality',
            'governorate_centroid',
            'unknown'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'data_provenance_enum') THEN
        CREATE TYPE data_provenance_enum AS ENUM (
            'demonstration',
            'contributed',
            'verified_field'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'acquisition_method_enum') THEN
        CREATE TYPE acquisition_method_enum AS ENUM (
            'manual_contribution',
            'file_import',
            'web_scraping',
            'field_survey',
            'institutional_archive'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'relationship_type_enum') THEN
        CREATE TYPE relationship_type_enum AS ENUM (
            'partner',
            'member_of',
            'funded_by',
            'incubated_by',
            'subsidiary_of',
            'parent_of',
            'network_member',
            'collaborator'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'infrastructure_type_enum') THEN
        CREATE TYPE infrastructure_type_enum AS ENUM (
            'Salle de spectacle',
            'Cinéma',
            'Galerie d''art',
            'Musée / Monument',
            'Tiers-lieu / Fablab',
            'Studio d''enregistrement',
            'Atelier de création',
            'Bibliothèque / Médiathèque',
            'Centre culturel'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'event_type_enum') THEN
        CREATE TYPE event_type_enum AS ENUM (
            'Festival',
            'Exposition',
            'Biennale',
            'Spectacle / Tournée',
            'Résidence',
            'Colloque / Forum',
            'Production'
        );
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'funding_type_enum') THEN
        CREATE TYPE funding_type_enum AS ENUM (
            'Subvention publique',
            'Coopération internationale',
            'Fonds d''amorçage / Capital risque',
            'Bourse de création',
            'Incubation / Accélération',
            'Mécénat privé'
        );
    END IF;
END $$;

-- 3. Core Relational Tables with Domain Integrity Constraints

-- Table: icc_actors
CREATE TABLE IF NOT EXISTS icc_actors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(255) UNIQUE,
    official_name VARCHAR(255) NOT NULL,
    alternative_name VARCHAR(255),
    tax_registration_number VARCHAR(100),
    description TEXT NOT NULL DEFAULT '',
    website VARCHAR(512),
    public_email VARCHAR(255),
    public_phone VARCHAR(50),
    organization_type organization_type_enum NOT NULL,
    legal_status legal_status_enum NOT NULL DEFAULT 'Autre',
    main_sector icc_sector_enum NOT NULL,
    subsector VARCHAR(255),
    business_model business_model_enum,
    governorate governorate_enum NOT NULL,
    delegation VARCHAR(150),
    locality VARCHAR(150),
    address TEXT,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    geom extensions.geometry(Point, 4326),
    geo_precision geo_precision_enum NOT NULL DEFAULT 'unknown',
    approximate_latitude NUMERIC(10, 7),
    approximate_longitude NUMERIC(10, 7),
    approx_geom extensions.geometry(Point, 4326),
    source_url VARCHAR(1024),
    source_reference TEXT,
    is_source_verified BOOLEAN NOT NULL DEFAULT FALSE,
    collection_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    publication_date TIMESTAMPTZ,
    last_verification_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    acquisition_method acquisition_method_enum NOT NULL DEFAULT 'manual_contribution',
    confidence_level confidence_level_enum NOT NULL DEFAULT 'Moyen',
    validation_status validation_status_enum NOT NULL DEFAULT 'En attente',
    data_provenance data_provenance_enum NOT NULL DEFAULT 'contributed',
    is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Geographic & Provenance Boundaries
    CONSTRAINT chk_actor_latitude CHECK (latitude IS NULL OR (latitude >= 30.0 AND latitude <= 37.6)),
    CONSTRAINT chk_actor_longitude CHECK (longitude IS NULL OR (longitude >= 7.5 AND longitude <= 12.0)),
    CONSTRAINT chk_actor_approx_latitude CHECK (approximate_latitude IS NULL OR (approximate_latitude >= 30.0 AND approximate_latitude <= 37.6)),
    CONSTRAINT chk_actor_approx_longitude CHECK (approximate_longitude IS NULL OR (approximate_longitude >= 7.5 AND approximate_longitude <= 12.0)),
    CONSTRAINT chk_demo_data_provenance CHECK (NOT is_demo_data OR data_provenance = 'demonstration')
);

-- Table: actor_secondary_sectors (Normalized 1-to-N)
CREATE TABLE IF NOT EXISTS actor_secondary_sectors (
    actor_id UUID NOT NULL REFERENCES icc_actors(id) ON DELETE CASCADE,
    sector icc_sector_enum NOT NULL,
    PRIMARY KEY (actor_id, sector)
);

-- Table: actor_activities (Normalized 1-to-N)
CREATE TABLE IF NOT EXISTS actor_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL REFERENCES icc_actors(id) ON DELETE CASCADE,
    activity_name VARCHAR(255) NOT NULL,
    is_primary BOOLEAN DEFAULT FALSE
);

-- Table: actor_tags
CREATE TABLE IF NOT EXISTS actor_tags (
    actor_id UUID NOT NULL REFERENCES icc_actors(id) ON DELETE CASCADE,
    tag VARCHAR(100) NOT NULL,
    PRIMARY KEY (actor_id, tag)
);

-- Table: infrastructures
CREATE TABLE IF NOT EXISTS infrastructures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES icc_actors(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    infrastructure_type infrastructure_type_enum NOT NULL,
    capacity INT,
    surface_m2 INT,
    governorate governorate_enum NOT NULL,
    delegation VARCHAR(150),
    locality VARCHAR(150),
    address TEXT,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    geom extensions.geometry(Point, 4326),
    geo_precision geo_precision_enum NOT NULL DEFAULT 'unknown',
    public_access BOOLEAN DEFAULT TRUE,
    equipment TEXT[],
    status VARCHAR(50) NOT NULL DEFAULT 'Opérationnel',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Geographic boundaries
    CONSTRAINT chk_infra_latitude CHECK (latitude IS NULL OR (latitude >= 30.0 AND latitude <= 37.6)),
    CONSTRAINT chk_infra_longitude CHECK (longitude IS NULL OR (longitude >= 7.5 AND longitude <= 12.0))
);

-- Table: projects_events
CREATE TABLE IF NOT EXISTS projects_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    event_type event_type_enum NOT NULL,
    organizer_actor_id UUID REFERENCES icc_actors(id) ON DELETE SET NULL,
    venue VARCHAR(255),
    start_date DATE,
    end_date DATE,
    periodicity VARCHAR(50),
    status VARCHAR(50) NOT NULL DEFAULT 'En préparation',
    description TEXT,
    budget_estimated_tnd NUMERIC(12, 2),
    source_url VARCHAR(1024),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: project_event_sectors
CREATE TABLE IF NOT EXISTS project_event_sectors (
    project_id UUID NOT NULL REFERENCES projects_events(id) ON DELETE CASCADE,
    sector icc_sector_enum NOT NULL,
    PRIMARY KEY (project_id, sector)
);

-- Table: project_event_governorates
CREATE TABLE IF NOT EXISTS project_event_governorates (
    project_id UUID NOT NULL REFERENCES projects_events(id) ON DELETE CASCADE,
    governorate governorate_enum NOT NULL,
    PRIMARY KEY (project_id, governorate)
);

-- Table: funding_mechanisms
CREATE TABLE IF NOT EXISTS funding_mechanisms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    funding_type funding_type_enum NOT NULL,
    provider_actor_id UUID REFERENCES icc_actors(id) ON DELETE SET NULL,
    max_amount_tnd NUMERIC(12, 2),
    eligibility_criteria TEXT,
    deadline VARCHAR(100),
    status VARCHAR(50) NOT NULL DEFAULT 'Ouvert',
    source_url VARCHAR(1024),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: funding_mechanism_sectors
CREATE TABLE IF NOT EXISTS funding_mechanism_sectors (
    funding_id UUID NOT NULL REFERENCES funding_mechanisms(id) ON DELETE CASCADE,
    sector icc_sector_enum NOT NULL,
    PRIMARY KEY (funding_id, sector)
);

-- Table: actor_relationships (N-to-N typed relationships)
CREATE TABLE IF NOT EXISTS actor_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_actor_id UUID NOT NULL REFERENCES icc_actors(id) ON DELETE CASCADE,
    target_actor_id UUID NOT NULL REFERENCES icc_actors(id) ON DELETE CASCADE,
    relationship_type relationship_type_enum NOT NULL,
    description TEXT,
    start_date DATE,
    end_date DATE,
    is_current BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_no_self_relationship CHECK (source_actor_id <> target_actor_id)
);

-- Table: data_sources
CREATE TABLE IF NOT EXISTS data_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    url VARCHAR(1024) NOT NULL UNIQUE,
    source_type VARCHAR(100) NOT NULL,
    frequency VARCHAR(50) NOT NULL DEFAULT 'Hebdomadaire',
    last_collection_date TIMESTAMPTZ,
    status VARCHAR(50) NOT NULL DEFAULT 'Actif',
    extracted_count INT NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: data_source_sectors
CREATE TABLE IF NOT EXISTS data_source_sectors (
    source_id UUID NOT NULL REFERENCES data_sources(id) ON DELETE CASCADE,
    sector icc_sector_enum NOT NULL,
    PRIMARY KEY (source_id, sector)
);

-- Table: contributions
CREATE TABLE IF NOT EXISTS contributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES icc_actors(id) ON DELETE SET NULL,
    contributor_name VARCHAR(255) NOT NULL,
    contributor_email VARCHAR(255),
    contributor_affiliation VARCHAR(255),
    payload JSONB,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMPTZ,
    reviewed_by VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'En attente',
    notes TEXT,

    CONSTRAINT chk_contributor_name_not_empty CHECK (length(trim(contributor_name)) >= 2)
);

-- Table: audit_history (Immutable append-only trail)
CREATE TABLE IF NOT EXISTS audit_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID NOT NULL,
    action VARCHAR(50) NOT NULL,
    author VARCHAR(255) NOT NULL,
    details TEXT NOT NULL,
    previous_values JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Spatial Synchronizers with Secure search_path and Bounding Checks

-- Function 1: Synchronize actor PostGIS points
CREATE OR REPLACE FUNCTION fn_sync_actor_postgis_geom()
RETURNS TRIGGER AS $$
BEGIN
    -- Strict rule: NEVER generate exact GPS point from governorate centroid or invalid coordinates
    IF NEW.geo_precision IN ('exact_address', 'approximate_locality')
       AND NEW.latitude IS NOT NULL
       AND NEW.longitude IS NOT NULL
       AND NEW.latitude >= 30.0 AND NEW.latitude <= 37.6
       AND NEW.longitude >= 7.5 AND NEW.longitude <= 12.0 THEN
        NEW.geom := extensions.ST_SetSRID(extensions.ST_MakePoint(NEW.longitude::float8, NEW.latitude::float8), 4326);
    ELSE
        NEW.geom := NULL;
    END IF;

    -- Store approximate centroid strictly in approx_geom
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
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp;

REVOKE ALL ON FUNCTION fn_sync_actor_postgis_geom() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_sync_actor_postgis_geom() TO anon, authenticated, service_role;

DROP TRIGGER IF EXISTS trg_sync_actor_postgis_geom ON icc_actors;
CREATE TRIGGER trg_sync_actor_postgis_geom
BEFORE INSERT OR UPDATE ON icc_actors
FOR EACH ROW EXECUTE FUNCTION fn_sync_actor_postgis_geom();

-- Function 2: Synchronize infrastructure PostGIS points
CREATE OR REPLACE FUNCTION fn_sync_infrastructure_postgis_geom()
RETURNS TRIGGER AS $$
BEGIN
    -- Strict rule: Only generate geom if precision is exact or approximate locality within Tunisia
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
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp;

REVOKE ALL ON FUNCTION fn_sync_infrastructure_postgis_geom() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_sync_infrastructure_postgis_geom() TO anon, authenticated, service_role;

DROP TRIGGER IF EXISTS trg_sync_infrastructure_postgis_geom ON infrastructures;
CREATE TRIGGER trg_sync_infrastructure_postgis_geom
BEFORE INSERT OR UPDATE ON infrastructures
FOR EACH ROW EXECUTE FUNCTION fn_sync_infrastructure_postgis_geom();

-- Function 3: Enforce audit trail immutability
CREATE OR REPLACE FUNCTION fn_prevent_audit_tampering()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'La table audit_history est strictement immuable. Les opérations UPDATE et DELETE sont interdites.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION fn_prevent_audit_tampering() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_prevent_audit_tampering() TO anon, authenticated, service_role;

DROP TRIGGER IF EXISTS trg_protect_audit_history ON audit_history;
CREATE TRIGGER trg_protect_audit_history
BEFORE UPDATE OR DELETE ON audit_history
FOR EACH ROW EXECUTE FUNCTION fn_prevent_audit_tampering();

-- 5. Performance & Spatial Indexes
CREATE INDEX IF NOT EXISTS idx_actors_geom ON icc_actors USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_actors_approx_geom ON icc_actors USING GIST (approx_geom);
CREATE INDEX IF NOT EXISTS idx_infrastructures_geom ON infrastructures USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_actors_governorate ON icc_actors (governorate);
CREATE INDEX IF NOT EXISTS idx_actors_main_sector ON icc_actors (main_sector);
CREATE INDEX IF NOT EXISTS idx_actors_validation_status ON icc_actors (validation_status);
CREATE INDEX IF NOT EXISTS idx_actors_data_provenance ON icc_actors (data_provenance);
CREATE INDEX IF NOT EXISTS idx_actors_confidence_level ON icc_actors (confidence_level);
CREATE INDEX IF NOT EXISTS idx_actors_official_name ON icc_actors (official_name);
CREATE INDEX IF NOT EXISTS idx_actors_tax_id ON icc_actors (tax_registration_number) WHERE tax_registration_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_actor_relationships_source ON actor_relationships (source_actor_id);
CREATE INDEX IF NOT EXISTS idx_actor_relationships_target ON actor_relationships (target_actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_history_entity ON audit_history (entity_type, entity_id);

-- 6. Hardened Row Level Security (RLS) Configuration

-- Enable RLS on all 15 tables
ALTER TABLE icc_actors ENABLE ROW LEVEL SECURITY;
ALTER TABLE actor_secondary_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE actor_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE actor_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE infrastructures ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_event_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_event_governorates ENABLE ROW LEVEL SECURITY;
ALTER TABLE funding_mechanisms ENABLE ROW LEVEL SECURITY;
ALTER TABLE funding_mechanism_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE actor_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_source_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_history ENABLE ROW LEVEL SECURITY;

-- Helper function to check if the caller has authenticated admin rights
CREATE OR REPLACE FUNCTION fn_is_icc_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN (
        auth.role() = 'service_role' OR
        (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'icc_admin')
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION fn_is_icc_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_is_icc_admin() TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- POLICIES: icc_actors
-- Rule: Public read strictly limited to validated records (never pending/rejected)
-- Rule: Mutations exclusively allowed to admin / service_role
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read actors" ON icc_actors;
CREATE POLICY "Public read actors" ON icc_actors
FOR SELECT TO anon, authenticated
USING (
    validation_status = 'Validé' OR fn_is_icc_admin()
);

DROP POLICY IF EXISTS "Admin insert actors" ON icc_actors;
CREATE POLICY "Admin insert actors" ON icc_actors
FOR INSERT TO authenticated
WITH CHECK (fn_is_icc_admin());

DROP POLICY IF EXISTS "Admin update actors" ON icc_actors;
CREATE POLICY "Admin update actors" ON icc_actors
FOR UPDATE TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

DROP POLICY IF EXISTS "Admin delete actors" ON icc_actors;
CREATE POLICY "Admin delete actors" ON icc_actors
FOR DELETE TO authenticated
USING (fn_is_icc_admin());

-- ----------------------------------------------------------------------------
-- POLICIES: Child tables (Secondary Sectors, Activities, Tags)
-- Rule: Public read only if parent actor is validated
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read secondary sectors" ON actor_secondary_sectors;
CREATE POLICY "Public read secondary sectors" ON actor_secondary_sectors
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR
    EXISTS (
        SELECT 1 FROM icc_actors
        WHERE icc_actors.id = actor_secondary_sectors.actor_id
          AND icc_actors.validation_status = 'Validé'
    )
);

DROP POLICY IF EXISTS "Admin mutate secondary sectors" ON actor_secondary_sectors;
CREATE POLICY "Admin mutate secondary sectors" ON actor_secondary_sectors
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

DROP POLICY IF EXISTS "Public read activities" ON actor_activities;
CREATE POLICY "Public read activities" ON actor_activities
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR
    EXISTS (
        SELECT 1 FROM icc_actors
        WHERE icc_actors.id = actor_activities.actor_id
          AND icc_actors.validation_status = 'Validé'
    )
);

DROP POLICY IF EXISTS "Admin mutate activities" ON actor_activities;
CREATE POLICY "Admin mutate activities" ON actor_activities
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

DROP POLICY IF EXISTS "Public read tags" ON actor_tags;
CREATE POLICY "Public read tags" ON actor_tags
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR
    EXISTS (
        SELECT 1 FROM icc_actors
        WHERE icc_actors.id = actor_tags.actor_id
          AND icc_actors.validation_status = 'Validé'
    )
);

DROP POLICY IF EXISTS "Admin mutate tags" ON actor_tags;
CREATE POLICY "Admin mutate tags" ON actor_tags
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

-- ----------------------------------------------------------------------------
-- POLICIES: infrastructures
-- Rule: Public read only for operational infrastructures linked to validated actors
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read infrastructures" ON infrastructures;
CREATE POLICY "Public read infrastructures" ON infrastructures
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR (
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

DROP POLICY IF EXISTS "Admin mutate infrastructures" ON infrastructures;
CREATE POLICY "Admin mutate infrastructures" ON infrastructures
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

-- ----------------------------------------------------------------------------
-- POLICIES: projects_events & child tables
-- Rule: Public read only for confirmed/active events
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read projects events" ON projects_events;
CREATE POLICY "Public read projects events" ON projects_events
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR status IN ('Confirmé', 'En cours', 'Terminé')
);

DROP POLICY IF EXISTS "Admin mutate projects events" ON projects_events;
CREATE POLICY "Admin mutate projects events" ON projects_events
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

DROP POLICY IF EXISTS "Public read project sectors" ON project_event_sectors;
CREATE POLICY "Public read project sectors" ON project_event_sectors
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR
    EXISTS (
        SELECT 1 FROM projects_events
        WHERE projects_events.id = project_event_sectors.project_id
          AND projects_events.status IN ('Confirmé', 'En cours', 'Terminé')
    )
);

DROP POLICY IF EXISTS "Admin mutate project sectors" ON project_event_sectors;
CREATE POLICY "Admin mutate project sectors" ON project_event_sectors
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

DROP POLICY IF EXISTS "Public read project governorates" ON project_event_governorates;
CREATE POLICY "Public read project governorates" ON project_event_governorates
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR
    EXISTS (
        SELECT 1 FROM projects_events
        WHERE projects_events.id = project_event_governorates.project_id
          AND projects_events.status IN ('Confirmé', 'En cours', 'Terminé')
    )
);

DROP POLICY IF EXISTS "Admin mutate project governorates" ON project_event_governorates;
CREATE POLICY "Admin mutate project governorates" ON project_event_governorates
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

-- ----------------------------------------------------------------------------
-- POLICIES: funding_mechanisms & child tables
-- Rule: Public read only for open/active funding
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read funding mechanisms" ON funding_mechanisms;
CREATE POLICY "Public read funding mechanisms" ON funding_mechanisms
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR status IN ('Ouvert', 'Permanent')
);

DROP POLICY IF EXISTS "Admin mutate funding mechanisms" ON funding_mechanisms;
CREATE POLICY "Admin mutate funding mechanisms" ON funding_mechanisms
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

DROP POLICY IF EXISTS "Public read funding sectors" ON funding_mechanism_sectors;
CREATE POLICY "Public read funding sectors" ON funding_mechanism_sectors
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR
    EXISTS (
        SELECT 1 FROM funding_mechanisms
        WHERE funding_mechanisms.id = funding_mechanism_sectors.funding_id
          AND funding_mechanisms.status IN ('Ouvert', 'Permanent')
    )
);

DROP POLICY IF EXISTS "Admin mutate funding sectors" ON funding_mechanism_sectors;
CREATE POLICY "Admin mutate funding sectors" ON funding_mechanism_sectors
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

-- ----------------------------------------------------------------------------
-- POLICIES: actor_relationships
-- Rule: Public read only if BOTH connected actors are validated
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read relationships" ON actor_relationships;
CREATE POLICY "Public read relationships" ON actor_relationships
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR (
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

DROP POLICY IF EXISTS "Admin mutate relationships" ON actor_relationships;
CREATE POLICY "Admin mutate relationships" ON actor_relationships
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

-- ----------------------------------------------------------------------------
-- POLICIES: data_sources & child tables
-- Rule: Public read only for active sources
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read sources" ON data_sources;
CREATE POLICY "Public read sources" ON data_sources
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR status = 'Actif'
);

DROP POLICY IF EXISTS "Admin mutate sources" ON data_sources;
CREATE POLICY "Admin mutate sources" ON data_sources
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

DROP POLICY IF EXISTS "Public read data source sectors" ON data_source_sectors;
CREATE POLICY "Public read data source sectors" ON data_source_sectors
FOR SELECT TO anon, authenticated
USING (
    fn_is_icc_admin() OR
    EXISTS (
        SELECT 1 FROM data_sources
        WHERE data_sources.id = data_source_sectors.source_id
          AND data_sources.status = 'Actif'
    )
);

DROP POLICY IF EXISTS "Admin mutate data source sectors" ON data_source_sectors;
CREATE POLICY "Admin mutate data source sectors" ON data_source_sectors
FOR ALL TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

-- ----------------------------------------------------------------------------
-- POLICIES: contributions
-- Rule: Controlled anonymous submission allowed (with field length checks)
-- Rule: Public SELECT STRICTLY FORBIDDEN to protect contributor personal data
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public insert contributions" ON contributions;
CREATE POLICY "Public insert contributions" ON contributions
FOR INSERT TO anon, authenticated
WITH CHECK (
    length(trim(contributor_name)) >= 2
);

DROP POLICY IF EXISTS "Admin read contributions" ON contributions;
CREATE POLICY "Admin read contributions" ON contributions
FOR SELECT TO authenticated
USING (fn_is_icc_admin());

DROP POLICY IF EXISTS "Admin update contributions" ON contributions;
CREATE POLICY "Admin update contributions" ON contributions
FOR UPDATE TO authenticated
USING (fn_is_icc_admin())
WITH CHECK (fn_is_icc_admin());

DROP POLICY IF EXISTS "Admin delete contributions" ON contributions;
CREATE POLICY "Admin delete contributions" ON contributions
FOR DELETE TO authenticated
USING (fn_is_icc_admin());

-- ----------------------------------------------------------------------------
-- POLICIES: audit_history
-- Rule: Read exclusively restricted to administrators / service_role
-- Rule: Modifications and deletions strictly blocked by trigger
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admin read audit" ON audit_history;
CREATE POLICY "Admin read audit" ON audit_history
FOR SELECT TO authenticated
USING (fn_is_icc_admin());

DROP POLICY IF EXISTS "Admin insert audit" ON audit_history;
CREATE POLICY "Admin insert audit" ON audit_history
FOR INSERT TO authenticated
WITH CHECK (fn_is_icc_admin());
