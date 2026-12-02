-- ============================================================================
-- ICC MAPPING INTELLIGENCE — TUNISIE
-- Migration 003 : Fondation PostgreSQL Economic Intelligence (Version 1.8 Consolidée Finale)
-- Référence : ICC-MAPPING-INTEL-TN / ACTION-EI-05A-R8
-- Date : 08 novembre 2026
-- Statut : PRÉPARATION TECHNIQUE CONSOLIDÉE DÉFINITIVE (NE PAS EXÉCUTER SANS ORDRE EXPLICITE)
-- ============================================================================
--
-- Contexte architectural & Garanties d'intégrité :
-- Cette migration instancie le socle relationnel du sous-système Economic Intelligence :
--   1. public.actor_economic_records (Données économiques, financières et sociales annuelles)
--   2. public.funding_allocations   (Conventions et engagements de financement)
--   3. public.funding_disbursements  (Journal transactionnel immuable append-only des décaissements)
--
-- Arbitrages de sécurité et de conformité consolidés (EI-05A-R8) :
--   - C-01 (Contrôle non-nullité du taux TND natif - EI-05A-R8) : Dans chk_aer_currency_coherence,
--     contrôle explicite exchange_rate IS NOT NULL interdisant qu'un taux NULL évalue le CHECK à NULL.
--   - C-02 (Contrôle strict montant de référence TND natif - EI-05A-R8) : Dans chk_fa_currency_coherence,
--     si original_amount est renseigné, exigence stricte que le montant de référence COALESCE(...)
--     soit non-NULL et rigoureusement égal à original_amount (rejet d'un montant d'origine orphelin).
--   - C-03 (Année civile majoritaire sur 3 années) : Comparaison effective des jours sur chaque
--     année civile couverte et arbitrage vers l'année de clôture en cas d'égalité (ex. 2024-12-31
--     au 2026-12-31 -> 2026).
--   - C-04 (Taux de change documenté égal à 1) : Autorisation de exchange_rate = 1.000000
--     dans converted_documented lorsqu'il est expressément justifié et daté.
--   - C-05 (Conversions exactes au millime) : Élimination de toute tolérance arbitraire (0.000 TND).
--   - C-06 (Immutabilité et écritures correctives) : Clé étrangère composite (allocation_id, reversal_of_id)
--     bloquant toute référence croisée entre allocations, interdiction d'auto-référence,
--     privilèges limités à SELECT/INSERT pour service_role, et triggers interdisant UPDATE/DELETE/TRUNCATE.
--   - C-07 (Précontrôle Fail-Fast étendu) : Vérification d'absence préalable des tables et fonctions.
--   - Transfert explicite à EI-05B : Contrôles transactionnels dynamiques de solde, plafond
--     contractuel, unicité de storno et réconciliation JWT/audit_history réservés à la RPC.
--   - ZÉRO altération des privilèges globaux du SCHEMA public (préservation du socle 001/002).
-- ============================================================================

-- ============================================================================
-- SECTION 0 : PRÉCONTRÔLE FAIL-FAST ÉTENDU
-- ============================================================================
-- Vérification stricte de l'absence préalable de toute table ou fonction du module.
-- En cas de détection d'un objet existant, la transaction est interrompue immédiatement
-- pour éviter tout écrasement ou corruption silencieuse.

DO $$
BEGIN
    -- 1. Vérification des tables
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' 
          AND table_name IN ('actor_economic_records', 'funding_allocations', 'funding_disbursements')
    ) THEN
        RAISE EXCEPTION 'ÉCHEC PRÉCONTRÔLE FAIL-FAST : Une ou plusieurs tables du module Economic Intelligence existent déjà dans le schéma public. Exécutez un audit ou le rollback 003 avant réapplication.';
    END IF;

    -- 2. Vérification des fonctions
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public'
          AND p.proname IN ('fn_ei_set_updated_at', 'fn_prevent_disbursement_tampering')
    ) THEN
        RAISE EXCEPTION 'ÉCHEC PRÉCONTRÔLE FAIL-FAST : Une ou plusieurs fonctions du module Economic Intelligence préexistent dans le schéma public.';
    END IF;
END $$;


-- ============================================================================
-- SECTION 1 : FONCTIONS UTILITAIRES & DÉCLENCHEURS DE SÉCURITÉ
-- ============================================================================

-- 1.1 Fonction trigger de mise à jour temporelle dédiée au module Economic Intelligence
-- Utilisation de CREATE FUNCTION (sans OR REPLACE) pour garantir l'absence d'écrasement.
CREATE FUNCTION public.fn_ei_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.fn_ei_set_updated_at() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_ei_set_updated_at() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_ei_set_updated_at() TO service_role;


-- 1.2 Fonction trigger d'immutabilité du journal des décaissements
-- Bloque tout UPDATE, DELETE et TRUNCATE direct au niveau du moteur SGBD.
CREATE FUNCTION public.fn_prevent_disbursement_tampering()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'La table funding_disbursements est strictement immuable (append-only ledger). Les opérations UPDATE, DELETE et TRUNCATE sont interdites. Toute régularisation financière doit impérativement faire l''objet d''une écriture d''ajustement ou d''annulation (storno) rattachée à l''écriture initiale.';
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.fn_prevent_disbursement_tampering() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_prevent_disbursement_tampering() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_prevent_disbursement_tampering() TO service_role;


-- ============================================================================
-- SECTION 2 : TABLE public.actor_economic_records
-- ============================================================================
-- Enregistrements économiques et sociaux déclarés ou observés par acteur et exercice fiscal.

CREATE TABLE public.actor_economic_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL REFERENCES public.icc_actors(id) ON DELETE RESTRICT,
    fiscal_year SMALLINT NOT NULL CHECK (fiscal_year BETWEEN 1990 AND 2100),
    calendar_year SMALLINT NOT NULL CHECK (calendar_year BETWEEN 1990 AND 2100),
    period_start_date DATE NOT NULL,
    period_end_date DATE NOT NULL,

    -- Données financières en Dinars Tunisiens (3 décimales / précision au millime)
    revenue_tnd NUMERIC(15,3) CHECK (revenue_tnd >= 0.000),
    export_revenue_tnd NUMERIC(15,3) CHECK (export_revenue_tnd >= 0.000 AND (revenue_tnd IS NULL OR export_revenue_tnd <= revenue_tnd)),
    added_value_tnd NUMERIC(15,3),
    added_value_type VARCHAR(20) CHECK (added_value_type IS NULL OR added_value_type IN ('observed', 'declared', 'calculated')),
    operating_budget_tnd NUMERIC(15,3) CHECK (operating_budget_tnd >= 0.000),
    investment_budget_tnd NUMERIC(15,3) CHECK (investment_budget_tnd >= 0.000),

    -- Emploi et capital humain (gestion fine des déclarations partielles)
    permanent_employees_count INTEGER CHECK (permanent_employees_count >= 0),
    temporary_employees_count INTEGER CHECK (temporary_employees_count >= 0),
    female_employees_count INTEGER CHECK (female_employees_count >= 0),
    male_employees_count INTEGER CHECK (male_employees_count >= 0),
    total_fte_count NUMERIC(6,2) CHECK (total_fte_count >= 0.00),

    -- Typologie explicite de conversion monétaire (EI-05A-R7)
    currency_conversion_type VARCHAR(35) NOT NULL DEFAULT 'native_tnd' CHECK (
        currency_conversion_type IN ('native_tnd', 'converted_documented', 'historical_archive_rate_unknown')
    ),
    original_currency VARCHAR(3) NOT NULL DEFAULT 'TND' CHECK (original_currency ~ '^[A-Z]{3}$'),
    original_revenue NUMERIC(15,3) CHECK (original_revenue >= 0.000),
    -- Valeur par défaut 1.000000 garantissant l'insertion fluide des données natives TND
    exchange_rate NUMERIC(12,6) DEFAULT 1.000000 CHECK (exchange_rate IS NULL OR exchange_rate > 0.000000),
    exchange_rate_date DATE,

    -- Traçabilité source et justificatif
    source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
    document_reference VARCHAR(255) NOT NULL,

    -- Métadonnées de gouvernance et auditabilité
    verification_status VARCHAR(30) NOT NULL DEFAULT 'en_attente' CHECK (verification_status IN ('en_attente', 'verifie', 'rejete')),
    confidence_level VARCHAR(30) NOT NULL DEFAULT 'Moyen' CHECK (confidence_level IN ('Faible', 'Moyen', 'Élevé', 'Certifié')),
    data_provenance VARCHAR(30) NOT NULL DEFAULT 'contributed' CHECK (data_provenance IN ('contributed', 'verified_field', 'official_archive')),
    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Contraintes métier d'intégrité temporelle
    -- 1. Période : fin >= début et durée maximale de 24 mois calendaires réels
    CONSTRAINT chk_aer_period_dates CHECK (
        period_end_date >= period_start_date
        AND period_end_date <= (period_start_date + INTERVAL '24 months')::DATE
    ),
    -- 2. Exercice fiscal déterministe : fixé rigoureusement à l'année de clôture comptable (art. 10 CIRPPIS)
    CONSTRAINT chk_aer_fiscal_year_closing CHECK (
        fiscal_year = EXTRACT(YEAR FROM period_end_date)::SMALLINT
    ),
    -- 3. Année civile majoritaire déterministe (Correction 1 - EI-05A-R7) :
    --    - Cas 1 (1 seule année) : calendar_year = année de début (et de fin).
    --    - Cas 2 (2 années consécutives) : comparaison du nombre de jours réels.
    --      En cas de stricte égalité de jours (ex. 365j / 365j), convention d'arbitrage vers l'année de clôture.
    --    - Cas 3 (3 années consécutives) : comparaison rigoureuse des 3 années.
    --      Si l'année 3 a au moins autant de jours que l'année médiane et l'année 1 (ex. 2024-12-31 au 2026-12-31 :
    --      D1=1j, Dm=365j, D3=365j -> égalité D3=Dm résolue vers l'année de clôture 2026).
    --      Sinon, si l'année médiane a au moins autant de jours que l'année 1 -> année médiane.
    --      Sinon -> année 1 (cas bissextile complet en année 1).
    CONSTRAINT chk_aer_calendar_year_majority CHECK (
        calendar_year = (
            CASE 
                -- Cas 1 : Période incluse dans une seule année civile
                WHEN EXTRACT(YEAR FROM period_start_date) = EXTRACT(YEAR FROM period_end_date)
                    THEN EXTRACT(YEAR FROM period_start_date)::SMALLINT
                -- Cas 2 : Période chevauchant 2 années civiles consécutives
                WHEN EXTRACT(YEAR FROM period_end_date) = EXTRACT(YEAR FROM period_start_date) + 1
                    THEN (
                        CASE 
                            -- Strictement plus de jours dans la 1ère année civile
                            WHEN (make_date(EXTRACT(YEAR FROM period_start_date)::INT, 12, 31) - period_start_date + 1) >
                                 (period_end_date - make_date(EXTRACT(YEAR FROM period_end_date)::INT, 1, 1) + 1)
                                THEN EXTRACT(YEAR FROM period_start_date)::SMALLINT
                            -- Plus de jours dans la 2ème année OU égalité stricte (arbitrage vers l'année de clôture)
                            ELSE EXTRACT(YEAR FROM period_end_date)::SMALLINT
                        END
                    )
                -- Cas 3 : Période chevauchant 3 années civiles consécutives (Correction 1)
                ELSE (
                    CASE 
                        -- L'année 3 a au moins autant de jours que l'année médiane ET que l'année 1
                        WHEN (period_end_date - make_date(EXTRACT(YEAR FROM period_end_date)::INT, 1, 1) + 1) >=
                             (make_date(EXTRACT(YEAR FROM period_start_date)::INT + 1, 12, 31) - make_date(EXTRACT(YEAR FROM period_start_date)::INT + 1, 1, 1) + 1)
                             AND
                             (period_end_date - make_date(EXTRACT(YEAR FROM period_end_date)::INT, 1, 1) + 1) >=
                             (make_date(EXTRACT(YEAR FROM period_start_date)::INT, 12, 31) - period_start_date + 1)
                            THEN EXTRACT(YEAR FROM period_end_date)::SMALLINT
                        -- L'année médiane a au moins autant de jours que l'année 1
                        WHEN (make_date(EXTRACT(YEAR FROM period_start_date)::INT + 1, 12, 31) - make_date(EXTRACT(YEAR FROM period_start_date)::INT + 1, 1, 1) + 1) >=
                             (make_date(EXTRACT(YEAR FROM period_start_date)::INT, 12, 31) - period_start_date + 1)
                            THEN (EXTRACT(YEAR FROM period_start_date) + 1)::SMALLINT
                        -- L'année 1 est strictement majoritaire (ex. 2024 bissextile complète + reliquat)
                        ELSE EXTRACT(YEAR FROM period_start_date)::SMALLINT
                    END
                )
            END
        )
    ),
    -- Unicité stricte par acteur et exercice fiscal (instancie l'index unique sous-jacent)
    CONSTRAINT uq_aer_actor_year UNIQUE (actor_id, fiscal_year),
    -- Cohérence arithmétique de genre (évaluée uniquement si l'ensemble des 4 termes est renseigné)
    CONSTRAINT chk_aer_gender_sum CHECK (
        (female_employees_count IS NULL OR male_employees_count IS NULL OR permanent_employees_count IS NULL OR temporary_employees_count IS NULL)
        OR ((female_employees_count + male_employees_count) <= (permanent_employees_count + temporary_employees_count))
    ),
    -- Traçabilité monétaire stricte et préservation des archives sans fabrication de faux taux (EI-05A-R8)
    CONSTRAINT chk_aer_currency_coherence CHECK (
        -- Cas 1 : Donnée native en TND (valeurs par défaut garanties et contrôle non-nullité explicite - EI-05A-R8)
        (currency_conversion_type = 'native_tnd'
         AND original_currency = 'TND'
         AND exchange_rate IS NOT NULL
         AND exchange_rate = 1.000000
         AND exchange_rate_date IS NULL
         AND original_revenue IS NULL)
        OR
        -- Cas 2 : Donnée étrangère convertie avec cours officiel et date documentés (égalité exacte au millime).
        -- Le taux de change peut être égal à 1.000000 s'il est formellement documenté et daté.
        (currency_conversion_type = 'converted_documented'
         AND original_currency <> 'TND'
         AND original_revenue IS NOT NULL
         AND exchange_rate IS NOT NULL AND exchange_rate > 0.000000
         AND exchange_rate_date IS NOT NULL
         AND revenue_tnd IS NOT NULL
         AND revenue_tnd = round(original_revenue * exchange_rate, 3))
        OR
        -- Cas 3 : Archive historique dont le taux ou le montant d'origine n'a pas été conservé
        -- (aucun taux inventé, justification textuelle substantielle obligatoire >= 10 caractères)
        (currency_conversion_type = 'historical_archive_rate_unknown'
         AND original_currency <> 'TND'
         AND exchange_rate IS NULL
         AND exchange_rate_date IS NULL
         AND revenue_tnd IS NOT NULL
         AND notes IS NOT NULL AND length(trim(notes)) >= 10)
    )
);

-- Trigger de mise à jour automatique de updated_at
CREATE TRIGGER trg_aer_updated_at
BEFORE UPDATE ON public.actor_economic_records
FOR EACH ROW EXECUTE FUNCTION public.fn_ei_set_updated_at();

-- Index de performance optimisés
CREATE INDEX idx_aer_fiscal_year ON public.actor_economic_records (fiscal_year);
CREATE INDEX idx_aer_calendar_year ON public.actor_economic_records (calendar_year);
CREATE INDEX idx_aer_conversion_type ON public.actor_economic_records (currency_conversion_type);
CREATE INDEX idx_aer_verification_status ON public.actor_economic_records (verification_status);
CREATE INDEX idx_aer_confidence_level ON public.actor_economic_records (confidence_level);
CREATE INDEX idx_aer_data_provenance ON public.actor_economic_records (data_provenance);
CREATE INDEX idx_aer_source_id ON public.actor_economic_records (source_id) WHERE source_id IS NOT NULL;


-- ============================================================================
-- SECTION 3 : TABLE public.funding_allocations
-- ============================================================================
-- Engagements de financement, subventions, bourses, investissements bilatéraux et conventions.

CREATE TABLE public.funding_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    funder_actor_id UUID NOT NULL REFERENCES public.icc_actors(id) ON DELETE RESTRICT,
    funding_mechanism_id UUID REFERENCES public.funding_mechanisms(id) ON DELETE SET NULL,

    -- Bénéficiaire polymorphe à exclusivité stricte (exactement 1 non-nul)
    beneficiary_actor_id UUID REFERENCES public.icc_actors(id) ON DELETE RESTRICT,
    beneficiary_project_id UUID REFERENCES public.projects_events(id) ON DELETE RESTRICT,
    external_beneficiary_name VARCHAR(255),

    -- Dimensions sectorielles et géographiques
    filiere_sector VARCHAR(100),
    territory_governorate VARCHAR(50),

    -- Montants en TND (3 décimales) par étape du cycle de vie financier
    requested_amount_tnd NUMERIC(15,3) CHECK (requested_amount_tnd >= 0.000),
    announced_amount_tnd NUMERIC(15,3) CHECK (announced_amount_tnd >= 0.000),
    awarded_amount_tnd NUMERIC(15,3) CHECK (awarded_amount_tnd >= 0.000),
    contracted_amount_tnd NUMERIC(15,3) CHECK (contracted_amount_tnd >= 0.000),

    -- Montant de référence en devise d'origine et traçabilité du change (EI-05A-R7)
    -- Convention BCT : 1 unité de devise étrangère = exchange_rate TND
    original_currency VARCHAR(3) NOT NULL DEFAULT 'TND' CHECK (original_currency ~ '^[A-Z]{3}$'),
    original_amount NUMERIC(15,3) CHECK (original_amount >= 0.000),
    exchange_rate NUMERIC(12,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0.000000),
    exchange_rate_date DATE,
    exchange_rate_source VARCHAR(100),

    -- Temporalité
    allocation_date DATE NOT NULL,
    fiscal_year SMALLINT NOT NULL CHECK (fiscal_year BETWEEN 1990 AND 2100),
    calendar_year SMALLINT NOT NULL CHECK (calendar_year BETWEEN 1990 AND 2100),

    -- Cycle de vie administratif et contractuel
    administrative_status VARCHAR(50) NOT NULL DEFAULT 'depose' CHECK (administrative_status IN ('depose', 'en_instruction', 'approuve', 'rejete')),
    contractual_status VARCHAR(50) NOT NULL DEFAULT 'en_attente_signature' CHECK (contractual_status IN ('en_attente_signature', 'conventionne', 'avenant_en_cours')),
    disbursement_state VARCHAR(50) NOT NULL DEFAULT 'non_decaisse' CHECK (disbursement_state IN ('non_decaisse', 'en_cours', 'solde', 'annule')),
    variance_reason TEXT,

    -- Source et auditabilité
    source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
    document_reference VARCHAR(255) NOT NULL,
    verification_status VARCHAR(30) NOT NULL DEFAULT 'en_attente' CHECK (verification_status IN ('en_attente', 'verifie', 'rejete')),
    confidence_level VARCHAR(30) NOT NULL DEFAULT 'Moyen' CHECK (confidence_level IN ('Faible', 'Moyen', 'Élevé', 'Certifié')),
    data_provenance VARCHAR(30) NOT NULL DEFAULT 'contributed' CHECK (data_provenance IN ('contributed', 'verified_field', 'official_archive')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Contraintes métier d'intégrité
    CONSTRAINT chk_fa_beneficiary_exact_one CHECK (
        (CASE WHEN beneficiary_actor_id IS NOT NULL THEN 1 ELSE 0 END +
         CASE WHEN beneficiary_project_id IS NOT NULL THEN 1 ELSE 0 END +
         CASE WHEN external_beneficiary_name IS NOT NULL AND length(trim(external_beneficiary_name)) > 0 THEN 1 ELSE 0 END) = 1
    ),
    CONSTRAINT chk_fa_awarded_required CHECK (
        administrative_status <> 'approuve' OR awarded_amount_tnd IS NOT NULL
    ),
    CONSTRAINT chk_fa_contracted_required CHECK (
        contractual_status <> 'conventionne' OR contracted_amount_tnd IS NOT NULL
    ),
    -- Cohérence de change et contrôle strict des montants natifs en TND (EI-05A-R8) :
    -- Si la devise est TND : exchange_rate = 1, pas de date ni source de change.
    -- Si original_amount est NULL, accepté. Si original_amount est renseigné, le montant de référence
    -- COALESCE(...) doit obligatoirement être non-NULL et original_amount doit y être strictement égal.
    CONSTRAINT chk_fa_currency_coherence CHECK (
        (original_currency = 'TND' 
         AND exchange_rate = 1.000000 
         AND (
             original_amount IS NULL 
             OR (
                 COALESCE(contracted_amount_tnd, awarded_amount_tnd, announced_amount_tnd, requested_amount_tnd) IS NOT NULL
                 AND original_amount = COALESCE(contracted_amount_tnd, awarded_amount_tnd, announced_amount_tnd, requested_amount_tnd)
             )
         )
         AND exchange_rate_date IS NULL 
         AND exchange_rate_source IS NULL)
        OR
        (original_currency <> 'TND' 
         AND original_amount IS NOT NULL 
         AND exchange_rate > 0.000000 
         AND exchange_rate_date IS NOT NULL 
         AND exchange_rate_source IS NOT NULL 
         AND length(trim(exchange_rate_source)) > 0)
    ),
    -- Cohérence stricte de conversion au millime près sans tolérance arbitraire (Correction 3) :
    -- Le montant converti doit correspondre exactement au montant de l'étape active
    -- (contractualisé si présent, sinon accordé, sinon annoncé, sinon demandé).
    CONSTRAINT chk_fa_amount_conversion_integrity CHECK (
        original_currency = 'TND'
        OR (
            original_amount IS NOT NULL
            AND exchange_rate IS NOT NULL
            AND COALESCE(contracted_amount_tnd, awarded_amount_tnd, announced_amount_tnd, requested_amount_tnd) IS NOT NULL
            AND COALESCE(contracted_amount_tnd, awarded_amount_tnd, announced_amount_tnd, requested_amount_tnd) = round(original_amount * exchange_rate, 3)
        )
    ),
    -- Cohérence temporelle déterministe
    CONSTRAINT chk_fa_temporal_coherence CHECK (
        fiscal_year = EXTRACT(YEAR FROM allocation_date)::SMALLINT
        AND calendar_year = EXTRACT(YEAR FROM allocation_date)::SMALLINT
    )
);

-- Trigger de mise à jour automatique de updated_at
CREATE TRIGGER trg_fa_updated_at
BEFORE UPDATE ON public.funding_allocations
FOR EACH ROW EXECUTE FUNCTION public.fn_ei_set_updated_at();

-- Index de performance et recherche
CREATE INDEX idx_fa_funder ON public.funding_allocations (funder_actor_id);
CREATE INDEX idx_fa_beneficiary_actor ON public.funding_allocations (beneficiary_actor_id) WHERE beneficiary_actor_id IS NOT NULL;
CREATE INDEX idx_fa_beneficiary_project ON public.funding_allocations (beneficiary_project_id) WHERE beneficiary_project_id IS NOT NULL;
CREATE INDEX idx_fa_mechanism ON public.funding_allocations (funding_mechanism_id) WHERE funding_mechanism_id IS NOT NULL;
CREATE INDEX idx_fa_fiscal_year ON public.funding_allocations (fiscal_year);
CREATE INDEX idx_fa_calendar_year ON public.funding_allocations (calendar_year);
CREATE INDEX idx_fa_filiere_sector ON public.funding_allocations (filiere_sector) WHERE filiere_sector IS NOT NULL;
CREATE INDEX idx_fa_territory_gov ON public.funding_allocations (territory_governorate) WHERE territory_governorate IS NOT NULL;
CREATE INDEX idx_fa_admin_status ON public.funding_allocations (administrative_status);
CREATE INDEX idx_fa_contractual_status ON public.funding_allocations (contractual_status);
CREATE INDEX idx_fa_disb_state ON public.funding_allocations (disbursement_state);
CREATE INDEX idx_fa_verification_status ON public.funding_allocations (verification_status);
CREATE INDEX idx_fa_source_id ON public.funding_allocations (source_id) WHERE source_id IS NOT NULL;


-- ============================================================================
-- SECTION 4 : TABLE public.funding_disbursements
-- ============================================================================
-- Journal transactionnel immuable (append-only ledger) des versements et régularisations.

CREATE TABLE public.funding_disbursements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    allocation_id UUID NOT NULL REFERENCES public.funding_allocations(id) ON DELETE RESTRICT,
    disbursement_date DATE NOT NULL,
    fiscal_year SMALLINT NOT NULL CHECK (fiscal_year BETWEEN 1990 AND 2100),
    calendar_year SMALLINT NOT NULL CHECK (calendar_year BETWEEN 1990 AND 2100),

    -- Typologie financière des écritures :
    --   - standard : décaissement nominal initial (+1)
    --   - ajustement_positif : complément de versement (+1)
    --   - ajustement_negatif : réduction / révision à la baisse (-1)
    --   - storno_annulation : annulation intégrale d'une écriture antérieure (-1)
    --   - remboursement_trop_percu : reversement par le bénéficiaire vers le bailleur (-1)
    entry_type VARCHAR(30) NOT NULL DEFAULT 'standard' CHECK (
        entry_type IN ('standard', 'ajustement_positif', 'ajustement_negatif', 'storno_annulation', 'remboursement_trop_percu')
    ),

    -- Rattachement de l'écriture corrective
    reversal_of_id UUID,
    correction_reason TEXT,

    -- Montant mouvementé réel en TND (strictement positif au millime près)
    amount_tnd NUMERIC(15,3) NOT NULL CHECK (amount_tnd > 0.000),

    -- Traçabilité du change propre à la tranche
    original_currency VARCHAR(3) NOT NULL DEFAULT 'TND' CHECK (original_currency ~ '^[A-Z]{3}$'),
    original_amount NUMERIC(15,3) CHECK (original_amount > 0.000),
    exchange_rate NUMERIC(12,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0.000000),
    exchange_rate_date DATE,
    exchange_rate_source VARCHAR(100),

    -- Traçabilité documentaire propre au versement
    source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
    document_reference VARCHAR(255) NOT NULL,
    collection_date DATE NOT NULL DEFAULT CURRENT_DATE,

    -- Traçabilité obligatoire de l'auteur issue du JWT Express validé (aligné sur audit_history.author)
    created_by VARCHAR(255) NOT NULL CHECK (length(trim(created_by)) >= 3),

    -- Métadonnées de gouvernance
    verification_status VARCHAR(30) NOT NULL DEFAULT 'en_attente' CHECK (verification_status IN ('en_attente', 'verifie', 'rejete')),
    confidence_level VARCHAR(30) NOT NULL DEFAULT 'Moyen' CHECK (confidence_level IN ('Faible', 'Moyen', 'Élevé', 'Certifié')),
    data_provenance VARCHAR(30) NOT NULL DEFAULT 'contributed' CHECK (data_provenance IN ('contributed', 'verified_field', 'official_archive')),
    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Contrainte d'unicité composite requise pour la clé étrangère de rattachement
    CONSTRAINT uq_fd_allocation_id UNIQUE (allocation_id, id),

    -- Clé étrangère composite garantissant que reversal_of_id appartient STRICTEMENT à la même allocation
    CONSTRAINT fk_fd_reversal FOREIGN KEY (allocation_id, reversal_of_id)
        REFERENCES public.funding_disbursements(allocation_id, id) ON DELETE RESTRICT,

    -- Interdiction stricte de l'auto-référence
    CONSTRAINT chk_fd_no_self_reference CHECK (reversal_of_id IS NULL OR reversal_of_id <> id),

    -- Cohérence de change et contrôle strict des montants natifs en TND (Correction 3 - EI-05A-R7) :
    -- Si la devise est TND : exchange_rate = 1, pas de date ni source de change, et si original_amount
    -- est renseigné, il doit correspondre exactement à amount_tnd.
    CONSTRAINT chk_fd_currency_coherence CHECK (
        (original_currency = 'TND' 
         AND exchange_rate = 1.000000 
         AND (original_amount IS NULL OR original_amount = amount_tnd)
         AND exchange_rate_date IS NULL
         AND exchange_rate_source IS NULL)
        OR
        (original_currency <> 'TND' 
         AND original_amount IS NOT NULL 
         AND exchange_rate > 0.000000 
         AND exchange_rate_date IS NOT NULL 
         AND exchange_rate_source IS NOT NULL 
         AND length(trim(exchange_rate_source)) > 0)
    ),
    -- Cohérence de conversion monétaire stricte au millime près (sans tolérance arbitraire)
    CONSTRAINT chk_fd_amount_conversion_integrity CHECK (
        original_currency = 'TND'
        OR (original_amount IS NOT NULL AND amount_tnd = round(original_amount * exchange_rate, 3))
    ),
    -- Contrainte d'intégrité sur les écritures correctives
    CONSTRAINT chk_fd_correction_coherence CHECK (
        (entry_type = 'standard' AND reversal_of_id IS NULL AND correction_reason IS NULL)
        OR (entry_type IN ('ajustement_positif', 'ajustement_negatif', 'storno_annulation', 'remboursement_trop_percu')
            AND reversal_of_id IS NOT NULL 
            AND correction_reason IS NOT NULL 
            AND length(trim(correction_reason)) >= 5)
    ),
    -- Cohérence temporelle déterministe
    CONSTRAINT chk_fd_temporal_coherence CHECK (
        fiscal_year = EXTRACT(YEAR FROM disbursement_date)::SMALLINT
        AND calendar_year = EXTRACT(YEAR FROM disbursement_date)::SMALLINT
    )
);

-- Trigger d'immutabilité stricte row-level : interdit UPDATE et DELETE
CREATE TRIGGER trg_protect_funding_disbursements
BEFORE UPDATE OR DELETE ON public.funding_disbursements
FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_disbursement_tampering();

-- Trigger d'immutabilité stricte statement-level : interdit TRUNCATE
CREATE TRIGGER trg_protect_disbursements_truncate
BEFORE TRUNCATE ON public.funding_disbursements
FOR EACH STATEMENT EXECUTE FUNCTION public.fn_prevent_disbursement_tampering();

-- Index de performance
CREATE INDEX idx_fd_allocation ON public.funding_disbursements (allocation_id);
CREATE INDEX idx_fd_reversal ON public.funding_disbursements (reversal_of_id) WHERE reversal_of_id IS NOT NULL;
CREATE INDEX idx_fd_entry_type ON public.funding_disbursements (entry_type);
CREATE INDEX idx_fd_disb_date ON public.funding_disbursements (disbursement_date);
CREATE INDEX idx_fd_fiscal_year ON public.funding_disbursements (fiscal_year);
CREATE INDEX idx_fd_calendar_year ON public.funding_disbursements (calendar_year);
CREATE INDEX idx_fd_verification_status ON public.funding_disbursements (verification_status);
CREATE INDEX idx_fd_source_id ON public.funding_disbursements (source_id) WHERE source_id IS NOT NULL;


-- ============================================================================
-- SECTION 5 : SÉCURITÉ, ROW LEVEL SECURITY (RLS) & PRIVILÈGES
-- ============================================================================
-- Modèle architectural : Express / service_role exclusif.
-- 1. Les tables économiques brutes ne sont JAMAIS exposées directement via PostgREST.
-- 2. REVOKE ALL pour PUBLIC, anon, authenticated ferme hermétiquement l'accès direct HTTP.
-- 3. service_role ne reçoit STRICTEMENT que SELECT et INSERT sur funding_disbursements.

-- 5.1 Activation de Row Level Security
ALTER TABLE public.actor_economic_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.funding_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.funding_disbursements ENABLE ROW LEVEL SECURITY;

-- 5.2 Révocation totale pour PUBLIC, anon et authenticated (Accès direct PostgREST hermétique)
REVOKE ALL ON TABLE public.actor_economic_records FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.funding_allocations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.funding_disbursements FROM PUBLIC, anon, authenticated;

-- 5.3 Privilèges attribués à service_role (Backend Express)
GRANT ALL ON TABLE public.actor_economic_records TO service_role;
GRANT ALL ON TABLE public.funding_allocations TO service_role;

-- Privilèges strictement limités à la lecture et à l'écriture append-only
GRANT SELECT, INSERT ON TABLE public.funding_disbursements TO service_role;

-- 5.4 Politiques RLS dédiées à service_role
CREATE POLICY p_aer_service_role_all ON public.actor_economic_records
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY p_fa_service_role_all ON public.funding_allocations
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY p_fd_service_role_all ON public.funding_disbursements
FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Fin du script de migration 003_economic_intelligence_core.sql (Version 1.8 Consolidée Finale)
