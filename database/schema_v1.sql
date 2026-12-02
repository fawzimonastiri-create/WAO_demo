-- ============================================================================
-- ICC MAPPING INTELLIGENCE — TUNISIE
-- PostgreSQL + PostGIS Relational Schema (Version 1.1.0)
-- Observatoire des Industries Culturelles & Créatives
-- ============================================================================

-- 1. Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- 2. Enumerated Domain Types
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

CREATE TYPE governorate_enum AS ENUM (
    'Ariana', 'Béja', 'Ben Arous', 'Bizerte', 'Gabès', 'Gafsa',
    'Jendouba', 'Kairouan', 'Kasserine', 'Kébili', 'Le Kef', 'Mahdia',
    'Manouba', 'Médenine', 'Monastir', 'Nabeul', 'Sfax', 'Sidi Bouzid',
    'Siliana', 'Sousse', 'Tataouine', 'Tozeur', 'Tunis', 'Zaghouan'
);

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

CREATE TYPE business_model_enum AS ENUM (
    'Vente directe de biens & créations',
    'Prestations de services créatifs (B2B)',
    'Billetterie & Événementiel',
    'Subventions publiques & Coopération',
    'Mécénat privé & Sponsoring',
    'Modèle hybride / Mixte',
    'Abonnement / Adhésions'
);

CREATE TYPE validation_status_enum AS ENUM (
    'Validé',
    'En attente',
    'Rejeté',
    'Nouveau',
    'Révision demandée'
);

CREATE TYPE confidence_level_enum AS ENUM (
    'Faible',
    'Moyen',
    'Élevé',
    'Vérifié sur le terrain'
);

CREATE TYPE geo_precision_enum AS ENUM (
    'exact_address',        -- Verified door-to-door or cadastral coordinate
    'approximate_locality', -- Locality / street / delegation centroid
    'governorate_centroid', -- Only governorate is known; centroid kept separate
    'unknown'               -- Coordinates not available
);

CREATE TYPE data_provenance_enum AS ENUM (
    'demonstration',
    'contributed',
    'verified_field'
);

CREATE TYPE acquisition_method_enum AS ENUM (
    'manual_contribution',
    'file_import',
    'web_scraping',
    'field_survey',
    'institutional_archive'
);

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

CREATE TYPE event_type_enum AS ENUM (
    'Festival',
    'Exposition',
    'Biennale',
    'Spectacle / Tournée',
    'Résidence',
    'Colloque / Forum',
    'Production'
);

CREATE TYPE funding_type_enum AS ENUM (
    'Subvention publique',
    'Coopération internationale',
    'Fonds d''amorçage / Capital risque',
    'Bourse de création',
    'Incubation / Accélération',
    'Mécénat privé'
);

-- ============================================================================
-- 3. Core Relational Tables
-- ============================================================================

-- Table: icc_actors
CREATE TABLE icc_actors (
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
    geom GEOMETRY(Point, 4326),
    geo_precision geo_precision_enum NOT NULL DEFAULT 'unknown',
    approximate_latitude NUMERIC(10, 7),
    approximate_longitude NUMERIC(10, 7),
    approx_geom GEOMETRY(Point, 4326),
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

    CONSTRAINT chk_actor_lat CHECK (latitude IS NULL OR (latitude >= 30.0 AND latitude <= 37.6)),
    CONSTRAINT chk_actor_lng CHECK (longitude IS NULL OR (longitude >= 7.5 AND longitude <= 12.0)),
    CONSTRAINT chk_demo_data_provenance CHECK (NOT is_demo_data OR data_provenance = 'demonstration')
);

-- Table: actor_secondary_sectors
CREATE TABLE actor_secondary_sectors (
    actor_id UUID NOT NULL REFERENCES icc_actors(id) ON DELETE CASCADE,
    sector icc_sector_enum NOT NULL,
    PRIMARY KEY (actor_id, sector)
);

-- Table: actor_activities
CREATE TABLE actor_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL REFERENCES icc_actors(id) ON DELETE CASCADE,
    activity_name VARCHAR(255) NOT NULL,
    is_primary BOOLEAN DEFAULT FALSE
);

-- Table: actor_tags
CREATE TABLE actor_tags (
    actor_id UUID NOT NULL REFERENCES icc_actors(id) ON DELETE CASCADE,
    tag VARCHAR(100) NOT NULL,
    PRIMARY KEY (actor_id, tag)
);

-- Table: infrastructures
CREATE TABLE infrastructures (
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
    geom GEOMETRY(Point, 4326),
    geo_precision geo_precision_enum NOT NULL DEFAULT 'unknown',
    public_access BOOLEAN DEFAULT TRUE,
    equipment TEXT[],
    status VARCHAR(50) NOT NULL DEFAULT 'Opérationnel',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_infra_lat CHECK (latitude IS NULL OR (latitude >= 30.0 AND latitude <= 37.6)),
    CONSTRAINT chk_infra_lng CHECK (longitude IS NULL OR (longitude >= 7.5 AND longitude <= 12.0))
);

-- Table: projects_events
CREATE TABLE projects_events (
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
CREATE TABLE project_event_sectors (
    project_id UUID NOT NULL REFERENCES projects_events(id) ON DELETE CASCADE,
    sector icc_sector_enum NOT NULL,
    PRIMARY KEY (project_id, sector)
);

-- Table: project_event_governorates
CREATE TABLE project_event_governorates (
    project_id UUID NOT NULL REFERENCES projects_events(id) ON DELETE CASCADE,
    governorate governorate_enum NOT NULL,
    PRIMARY KEY (project_id, governorate)
);

-- Table: funding_mechanisms
CREATE TABLE funding_mechanisms (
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
CREATE TABLE funding_mechanism_sectors (
    funding_id UUID NOT NULL REFERENCES funding_mechanisms(id) ON DELETE CASCADE,
    sector icc_sector_enum NOT NULL,
    PRIMARY KEY (funding_id, sector)
);

-- Table: actor_relationships
CREATE TABLE actor_relationships (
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
CREATE TABLE data_sources (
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
CREATE TABLE data_source_sectors (
    source_id UUID NOT NULL REFERENCES data_sources(id) ON DELETE CASCADE,
    sector icc_sector_enum NOT NULL,
    PRIMARY KEY (source_id, sector)
);

-- Table: contributions
CREATE TABLE contributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES icc_actors(id) ON DELETE SET NULL,
    contributor_name VARCHAR(255) NOT NULL,
    contributor_email VARCHAR(255),
    contributor_affiliation VARCHAR(255),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMPTZ,
    reviewed_by VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'En attente',
    notes TEXT,
    CONSTRAINT chk_contrib_name CHECK (length(trim(contributor_name)) >= 2)
);

-- Table: audit_history
CREATE TABLE audit_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID NOT NULL,
    action VARCHAR(50) NOT NULL,
    author VARCHAR(255) NOT NULL,
    details TEXT NOT NULL,
    previous_values JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 4. Spatial Synchronizers
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_sync_actor_postgis_geom()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.geo_precision IN ('exact_address', 'approximate_locality')
       AND NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL
       AND NEW.latitude >= 30.0 AND NEW.latitude <= 37.6
       AND NEW.longitude >= 7.5 AND NEW.longitude <= 12.0 THEN
        NEW.geom := ST_SetSRID(ST_MakePoint(NEW.longitude::float8, NEW.latitude::float8), 4326);
    ELSE
        NEW.geom := NULL;
    END IF;

    IF NEW.approximate_latitude IS NOT NULL AND NEW.approximate_longitude IS NOT NULL
       AND NEW.approximate_latitude >= 30.0 AND NEW.approximate_latitude <= 37.6
       AND NEW.approximate_longitude >= 7.5 AND NEW.approximate_longitude <= 12.0 THEN
        NEW.approx_geom := ST_SetSRID(ST_MakePoint(NEW.approximate_longitude::float8, NEW.approximate_latitude::float8), 4326);
    ELSE
        NEW.approx_geom := NULL;
    END IF;

    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_sync_actor_postgis_geom
BEFORE INSERT OR UPDATE ON icc_actors
FOR EACH ROW EXECUTE FUNCTION fn_sync_actor_postgis_geom();

CREATE OR REPLACE FUNCTION fn_sync_infrastructure_postgis_geom()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.geo_precision IN ('exact_address', 'approximate_locality')
       AND NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL
       AND NEW.latitude >= 30.0 AND NEW.latitude <= 37.6
       AND NEW.longitude >= 7.5 AND NEW.longitude <= 12.0 THEN
        NEW.geom := ST_SetSRID(ST_MakePoint(NEW.longitude::float8, NEW.latitude::float8), 4326);
    ELSE
        NEW.geom := NULL;
    END IF;

    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_sync_infrastructure_postgis_geom
BEFORE INSERT OR UPDATE ON infrastructures
FOR EACH ROW EXECUTE FUNCTION fn_sync_infrastructure_postgis_geom();

CREATE OR REPLACE FUNCTION fn_prevent_audit_tampering()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Table audit_history immuable. Les modifications et suppressions sont interdites.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_protect_audit_history
BEFORE UPDATE OR DELETE ON audit_history
FOR EACH ROW EXECUTE FUNCTION fn_prevent_audit_tampering();

-- ============================================================================
-- 5. Indexes
-- ============================================================================
CREATE INDEX idx_actors_geom ON icc_actors USING GIST (geom);
CREATE INDEX idx_actors_approx_geom ON icc_actors USING GIST (approx_geom);
CREATE INDEX idx_infrastructures_geom ON infrastructures USING GIST (geom);

CREATE INDEX idx_actors_governorate ON icc_actors (governorate);
CREATE INDEX idx_actors_main_sector ON icc_actors (main_sector);
CREATE INDEX idx_actors_validation_status ON icc_actors (validation_status);
CREATE INDEX idx_actors_data_provenance ON icc_actors (data_provenance);
CREATE INDEX idx_actors_confidence_level ON icc_actors (confidence_level);
CREATE INDEX idx_actors_official_name ON icc_actors (official_name);
CREATE INDEX idx_actors_tax_id ON icc_actors (tax_registration_number) WHERE tax_registration_number IS NOT NULL;
CREATE INDEX idx_actor_relationships_source ON actor_relationships (source_actor_id);
CREATE INDEX idx_actor_relationships_target ON actor_relationships (target_actor_id);
CREATE INDEX idx_audit_history_entity ON audit_history (entity_type, entity_id);
