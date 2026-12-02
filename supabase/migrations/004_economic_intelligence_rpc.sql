-- ============================================================================
-- ICC MAPPING INTELLIGENCE — TUNISIE
-- Migration 004 : RPC Transactionnelle des Décaissements et Audit Atomique
-- Référence : ICC-MAPPING-INTEL-TN / ACTION-EI-05B-R3
-- Date : 08 novembre 2026
-- Statut : PRÉPARATION TECHNIQUE CONSOLIDÉE (NE PAS EXÉCUTER SANS ORDRE EXPLICITE)
-- ============================================================================
--
-- Contexte architectural & Garanties d'intégrité :
-- Cette migration instancie la fonction transactionnelle maîtresse du sous-système
-- Economic Intelligence : public.fn_record_disbursement_atomic
--
-- Garanties fondamentales :
--   1. Idempotence concurrente : Verrou consultatif transactionnel (advisory lock)
--      fondé sur p_operation_id sérialisant les doubles soumissions simultanées.
--   2. Comparaison intégrale du payload : Évaluation de tous les paramètres persistants
--      via IS NOT DISTINCT FROM. Rejet strict (IDEMPOTENCY_CONFLICT) si un seul champ diffère.
--   3. Exclusivité transactionnelle : Révocation du droit d'INSERT sur funding_disbursements
--      pour service_role. Aucune écriture directe n'est possible hors de la RPC.
--   4. Verrouillage pessimiste de l'allocation : SELECT ... FOR UPDATE empêchant
--      tout dépassement de plafond contractuel lors de requêtes concurrentes.
--   5. Immutabilité et traçabilité : Écriture atomique synchronisée dans
--      public.funding_disbursements, public.audit_history et public.funding_allocations.
--   6. Gestion fine du cycle de vie : Autorisation de régularisation (storno,
--      ajustement négatif, remboursement) même sur allocation soldée ou annulée.
--   7. Cohérence temporelle certifiée : fiscal_year et calendar_year dérivés
--      strictement de disbursement_date (en conformité avec chk_fd_temporal_coherence).
-- ============================================================================

-- ============================================================================
-- SECTION 1 : EXCLUSIVITÉ DE LA VOIE TRANSACTIONNELLE (SÉCURISATION PRIVILÈGES)
-- ============================================================================
-- Révocation de l'INSERT direct pour service_role : le backend Express ne peut plus
-- insérer directement dans funding_disbursements sans passer par la RPC.
REVOKE INSERT ON TABLE public.funding_disbursements FROM service_role;
GRANT SELECT ON TABLE public.funding_disbursements TO service_role;


-- ============================================================================
-- SECTION 2 : FONCTION TRANSACTIONNELLE ATOMIQUE
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_record_disbursement_atomic(
    p_operation_id UUID,                     -- Clé d'idempotence obligatoire (non-nulle)
    p_allocation_id UUID,                    -- Clé étrangère convention
    p_entry_type VARCHAR(30),                -- 'standard' | 'ajustement_positif' | 'ajustement_negatif' | 'storno_annulation' | 'remboursement_trop_percu'
    p_amount_tnd NUMERIC(15,3),              -- Montant positif strict en TND (précision au millime)
    p_disbursement_date DATE,                -- Date d'effet financière
    p_document_reference VARCHAR(255),       -- Pièce justificative / référence bancaire
    p_created_by VARCHAR(255),               -- Auteur nominatif certifié par JWT Express (req.user.id)
    p_original_currency VARCHAR(3) DEFAULT 'TND',
    p_original_amount NUMERIC(15,3) DEFAULT NULL,
    p_exchange_rate NUMERIC(12,6) DEFAULT 1.000000,
    p_exchange_rate_date DATE DEFAULT NULL,
    p_exchange_rate_source VARCHAR(100) DEFAULT NULL,
    p_reversal_of_id UUID DEFAULT NULL,      -- Obligatoire si entry_type != 'standard'
    p_correction_reason TEXT DEFAULT NULL,   -- Obligatoire si entry_type != 'standard' (>= 5 car.)
    p_notes TEXT DEFAULT NULL,
    p_source_id UUID DEFAULT NULL,
    p_data_provenance VARCHAR(30) DEFAULT 'contributed',
    p_confidence_level VARCHAR(30) DEFAULT 'Moyen',
    p_verification_status VARCHAR(30) DEFAULT 'en_attente'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_allocation public.funding_allocations%ROWTYPE;
    v_target_disbursement public.funding_disbursements%ROWTYPE;
    v_existing_disbursement public.funding_disbursements%ROWTYPE;
    v_ceiling_tnd NUMERIC(15,3);
    v_current_net_tnd NUMERIC(15,3);
    v_delta_tnd NUMERIC(15,3);
    v_new_net_tnd NUMERIC(15,3);
    v_new_disb_state VARCHAR(50);
    v_target_active_amount NUMERIC(15,3);
    v_audit_id UUID;
    v_disb_fiscal_year SMALLINT;
    v_disb_calendar_year SMALLINT;
BEGIN
    -- ------------------------------------------------------------------------
    -- ÉTAPE 1 : IDEMPOTENCE CONCURRENTE & VÉRIFICATION INTÉGRALE DU PAYLOAD
    -- ------------------------------------------------------------------------
    IF p_operation_id IS NULL THEN
        RAISE EXCEPTION 'IDEMPOTENCY_KEY_REQUIRED: L''identifiant d''opération p_operation_id est obligatoire.';
    END IF;

    -- Acquisition d'un verrou consultatif transactionnel basé sur le hash 64-bit de l'operation_id
    -- Sérialise immédiatement deux requêtes concurrentes utilisant le même UUID d'opération
    PERFORM pg_advisory_xact_lock(('x' || substr(md5('disbursement_op_' || p_operation_id::text), 1, 16))::bit(64)::bigint);

    -- Recherche d'un enregistrement existant avec le même identifiant
    SELECT * INTO v_existing_disbursement
    FROM public.funding_disbursements
    WHERE id = p_operation_id;

    IF FOUND THEN
        -- Comparaison intégrale de TOUS les paramètres persistants via IS NOT DISTINCT FROM
        IF v_existing_disbursement.allocation_id IS NOT DISTINCT FROM p_allocation_id
           AND v_existing_disbursement.entry_type IS NOT DISTINCT FROM p_entry_type
           AND v_existing_disbursement.amount_tnd IS NOT DISTINCT FROM p_amount_tnd
           AND v_existing_disbursement.disbursement_date IS NOT DISTINCT FROM p_disbursement_date
           AND v_existing_disbursement.original_currency IS NOT DISTINCT FROM p_original_currency
           AND v_existing_disbursement.original_amount IS NOT DISTINCT FROM p_original_amount
           AND v_existing_disbursement.exchange_rate IS NOT DISTINCT FROM p_exchange_rate
           AND v_existing_disbursement.exchange_rate_date IS NOT DISTINCT FROM p_exchange_rate_date
           AND v_existing_disbursement.exchange_rate_source IS NOT DISTINCT FROM p_exchange_rate_source
           AND v_existing_disbursement.reversal_of_id IS NOT DISTINCT FROM p_reversal_of_id
           AND v_existing_disbursement.correction_reason IS NOT DISTINCT FROM p_correction_reason
           AND v_existing_disbursement.source_id IS NOT DISTINCT FROM p_source_id
           AND v_existing_disbursement.document_reference IS NOT DISTINCT FROM p_document_reference
           AND v_existing_disbursement.created_by IS NOT DISTINCT FROM p_created_by
           AND v_existing_disbursement.verification_status IS NOT DISTINCT FROM p_verification_status
           AND v_existing_disbursement.confidence_level IS NOT DISTINCT FROM p_confidence_level
           AND v_existing_disbursement.data_provenance IS NOT DISTINCT FROM p_data_provenance
           AND v_existing_disbursement.notes IS NOT DISTINCT FROM p_notes
        THEN
            -- Rejeu idempotent légitime : confirmation sans réinsertion ni double flux
            RETURN jsonb_build_object(
                'success', true,
                'idempotent_replay', true,
                'disbursement_id', v_existing_disbursement.id,
                'allocation_id', v_existing_disbursement.allocation_id,
                'amount_tnd', v_existing_disbursement.amount_tnd,
                'entry_type', v_existing_disbursement.entry_type,
                'message', 'Opération financière déjà enregistrée (rejeu idempotent validé).'
            );
        ELSE
            -- Conflit d'idempotence : même UUID avec paramètres divergents
            RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Un décaissement avec l''identifiant % existe déjà avec des paramètres différents.', p_operation_id;
        END IF;
    END IF;

    -- ------------------------------------------------------------------------
    -- ÉTAPE 2 : VERROUILLAGE PESSIMISTE DE L'ALLOCATION FINANCIÈRE
    -- ------------------------------------------------------------------------
    SELECT * INTO v_allocation
    FROM public.funding_allocations
    WHERE id = p_allocation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ALLOCATION_NOT_FOUND: L''allocation financière % est introuvable.', p_allocation_id;
    END IF;

    -- ------------------------------------------------------------------------
    -- ÉTAPE 3 : CONTRÔLE DU CYCLE DE VIE SELON LA NATURE DU FLUX
    -- ------------------------------------------------------------------------
    -- A. Décaissement positif sortant ('standard', 'ajustement_positif')
    IF p_entry_type IN ('standard', 'ajustement_positif') THEN
        IF v_allocation.administrative_status <> 'approuve' THEN
            RAISE EXCEPTION 'ALLOCATION_NOT_APPROVED: L''allocation n''est pas approuvée (statut actuel: %).', v_allocation.administrative_status;
        END IF;

        IF v_allocation.contractual_status NOT IN ('conventionne', 'avenant_en_cours') THEN
            RAISE EXCEPTION 'ALLOCATION_NOT_CONVENTIONED: L''allocation doit être conventionnée pour décaisser (statut actuel: %).', v_allocation.contractual_status;
        END IF;

        IF v_allocation.disbursement_state = 'annule' THEN
            RAISE EXCEPTION 'ALLOCATION_DISBURSEMENT_CANCELLED: Cette allocation est annulée, aucun versement positif n''est permis.';
        END IF;

        IF v_allocation.disbursement_state = 'solde' THEN
            RAISE EXCEPTION 'ALLOCATION_ALREADY_SETTLED: Cette allocation a déjà atteint son plafond et est soldée.';
        END IF;
    END IF;

    -- Détermination du plafond contractuel de référence
    v_ceiling_tnd := v_allocation.contracted_amount_tnd;
    IF p_entry_type IN ('standard', 'ajustement_positif') AND (v_ceiling_tnd IS NULL OR v_ceiling_tnd <= 0.000) THEN
        RAISE EXCEPTION 'INVALID_CONTRACTUAL_CEILING: Aucun montant contractuel valide défini pour cette convention.';
    END IF;

    -- ------------------------------------------------------------------------
    -- ÉTAPE 4 : CONTRÔLE DES RÈGLES DE STORNO, AJUSTEMENT ET REMBOURSEMENT
    -- ------------------------------------------------------------------------
    IF p_entry_type = 'standard' THEN
        IF p_reversal_of_id IS NOT NULL OR p_correction_reason IS NOT NULL THEN
            RAISE EXCEPTION 'STANDARD_CANNOT_HAVE_REVERSAL: Une écriture standard ne peut pas comporter de motif ou de référence de correction.';
        END IF;
    ELSE
        -- Écriture corrective : vérification de l'écriture cible
        IF p_reversal_of_id IS NULL OR p_correction_reason IS NULL OR length(trim(p_correction_reason)) < 5 THEN
            RAISE EXCEPTION 'CORRECTION_DETAILS_REQUIRED: Un identifiant de cible et un motif substantiel (>= 5 car.) sont obligatoires pour les écritures correctives.';
        END IF;

        SELECT * INTO v_target_disbursement
        FROM public.funding_disbursements
        WHERE id = p_reversal_of_id AND allocation_id = p_allocation_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'TARGET_DISBURSEMENT_NOT_FOUND: L''écriture cible % n''existe pas sur l''allocation %.', p_reversal_of_id, p_allocation_id;
        END IF;

        IF v_target_disbursement.entry_type NOT IN ('standard', 'ajustement_positif') THEN
            RAISE EXCEPTION 'CANNOT_CORRECT_NON_POSITIVE_ENTRY: Impossible de corriger une écriture qui n''est pas un décaissement positif.';
        END IF;

        -- Calcul du montant encore actif sur cette écriture cible
        SELECT v_target_disbursement.amount_tnd - COALESCE(SUM(amount_tnd), 0.000)
        INTO v_target_active_amount
        FROM public.funding_disbursements
        WHERE reversal_of_id = p_reversal_of_id
          AND entry_type IN ('ajustement_negatif', 'storno_annulation', 'remboursement_trop_percu');

        IF p_entry_type = 'storno_annulation' THEN
            -- Vérification d'absence de storno antérieur sur cette ligne
            IF EXISTS (
                SELECT 1 FROM public.funding_disbursements
                WHERE reversal_of_id = p_reversal_of_id AND entry_type = 'storno_annulation'
            ) THEN
                RAISE EXCEPTION 'STORNO_ALREADY_EXISTS: Cette écriture a déjà fait l''objet d''une annulation intégrale (storno).';
            END IF;

            -- Le montant du storno doit correspondre exactement au solde actif restant
            IF p_amount_tnd <> v_target_active_amount THEN
                RAISE EXCEPTION 'STORNO_AMOUNT_MISMATCH: Le montant du storno (%) doit correspondre au montant actif restant (%) de la tranche cible.', p_amount_tnd, v_target_active_amount;
            END IF;
        ELSE
            -- Ajustement négatif ou remboursement : ne peut dépasser le montant actif restant
            IF p_amount_tnd > v_target_active_amount THEN
                RAISE EXCEPTION 'EXCEEDS_TARGET_ACTIVE_AMOUNT: Le montant (%) excède le montant actif restant (%) de la tranche cible.', p_amount_tnd, v_target_active_amount;
            END IF;
        END IF;
    END IF;

    -- ------------------------------------------------------------------------
    -- ÉTAPE 5 : CALCUL DU SOLDE NET ET CONTRÔLE DU PLAFOND CONTRACTUEL
    -- ------------------------------------------------------------------------
    SELECT COALESCE(SUM(
        CASE 
            WHEN entry_type IN ('standard', 'ajustement_positif') THEN amount_tnd
            WHEN entry_type IN ('ajustement_negatif', 'storno_annulation', 'remboursement_trop_percu') THEN -amount_tnd
            ELSE 0.000
        END
    ), 0.000)
    INTO v_current_net_tnd
    FROM public.funding_disbursements
    WHERE allocation_id = p_allocation_id;

    v_delta_tnd := CASE 
        WHEN p_entry_type IN ('standard', 'ajustement_positif') THEN p_amount_tnd
        ELSE -p_amount_tnd
    END;

    v_new_net_tnd := v_current_net_tnd + v_delta_tnd;

    -- Contrôle d'inviolabilité financière
    IF v_ceiling_tnd IS NOT NULL AND v_new_net_tnd > v_ceiling_tnd THEN
        RAISE EXCEPTION 'CONTRACTUAL_CEILING_EXCEEDED: Le nouveau solde décaissé (% TND) dépasse le plafond contractuel (% TND).', v_new_net_tnd, v_ceiling_tnd;
    END IF;

    IF v_new_net_tnd < 0.000 THEN
        RAISE EXCEPTION 'NEGATIVE_NET_BALANCE_PROHIBITED: Le solde net décaissé ne peut pas devenir négatif (% TND).', v_new_net_tnd;
    END IF;

    -- Détermination déterministe du nouvel état de décaissement
    IF v_allocation.disbursement_state = 'annule' THEN
        v_new_disb_state := 'annule'; -- Préserve l'état administratif d'annulation
    ELSIF v_new_net_tnd = 0.000 THEN
        v_new_disb_state := 'non_decaisse';
    ELSIF v_ceiling_tnd IS NOT NULL AND v_new_net_tnd >= v_ceiling_tnd THEN
        v_new_disb_state := 'solde';
    ELSE
        v_new_disb_state := 'en_cours';
    END IF;

    -- Dérivation temporelle conforme à chk_fd_temporal_coherence
    v_disb_fiscal_year := EXTRACT(YEAR FROM p_disbursement_date)::SMALLINT;
    v_disb_calendar_year := EXTRACT(YEAR FROM p_disbursement_date)::SMALLINT;

    -- ------------------------------------------------------------------------
    -- ÉTAPE 6 : INSERTION PHYSIQUE DANS FUNDING_DISBURSEMENTS (APPEND-ONLY)
    -- ------------------------------------------------------------------------
    INSERT INTO public.funding_disbursements (
        id,
        allocation_id,
        disbursement_date,
        fiscal_year,
        calendar_year,
        entry_type,
        reversal_of_id,
        correction_reason,
        amount_tnd,
        original_currency,
        original_amount,
        exchange_rate,
        exchange_rate_date,
        exchange_rate_source,
        source_id,
        document_reference,
        created_by,
        verification_status,
        confidence_level,
        data_provenance,
        notes
    ) VALUES (
        p_operation_id,
        p_allocation_id,
        p_disbursement_date,
        v_disb_fiscal_year,
        v_disb_calendar_year,
        p_entry_type,
        p_reversal_of_id,
        p_correction_reason,
        p_amount_tnd,
        p_original_currency,
        p_original_amount,
        p_exchange_rate,
        p_exchange_rate_date,
        p_exchange_rate_source,
        p_source_id,
        p_document_reference,
        p_created_by,
        p_verification_status,
        p_confidence_level,
        p_data_provenance,
        p_notes
    );

    -- ------------------------------------------------------------------------
    -- ÉTAPE 7 : INSERTION ATOMIQUE DANS AUDIT_HISTORY
    -- ------------------------------------------------------------------------
    INSERT INTO public.audit_history (
        entity_type,
        entity_id,
        action,
        author,
        details,
        previous_values
    ) VALUES (
        'funding_disbursement',
        p_operation_id,
        p_entry_type,
        p_created_by,
        jsonb_build_object(
            'event', 'disbursement_recorded',
            'allocation_id', p_allocation_id,
            'entry_type', p_entry_type,
            'amount_tnd', p_amount_tnd,
            'disbursement_date', p_disbursement_date,
            'document_reference', p_document_reference,
            'reversal_of_id', p_reversal_of_id,
            'correction_reason', p_correction_reason,
            'previous_net_tnd', v_current_net_tnd,
            'new_net_tnd', v_new_net_tnd,
            'contracted_ceiling_tnd', v_ceiling_tnd,
            'previous_disbursement_state', v_allocation.disbursement_state,
            'new_disbursement_state', v_new_disb_state
        )::text,
        CASE 
            WHEN v_target_disbursement.id IS NOT NULL THEN to_jsonb(v_target_disbursement)
            ELSE NULL
        END
    ) RETURNING id INTO v_audit_id;

    -- ------------------------------------------------------------------------
    -- ÉTAPE 8 : SYNCHRONISATION DE L'ÉTAT DE L'ALLOCATION
    -- ------------------------------------------------------------------------
    IF v_allocation.disbursement_state IS DISTINCT FROM v_new_disb_state THEN
        UPDATE public.funding_allocations
        SET disbursement_state = v_new_disb_state,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = p_allocation_id;

        -- Audit spécifique de la transition d'état de l'allocation
        INSERT INTO public.audit_history (
            entity_type,
            entity_id,
            action,
            author,
            details,
            previous_values
        ) VALUES (
            'funding_allocation',
            p_allocation_id,
            'disbursement_state_changed',
            p_created_by,
            jsonb_build_object(
                'event', 'allocation_state_transition',
                'triggered_by_disbursement_id', p_operation_id,
                'previous_state', v_allocation.disbursement_state,
                'new_state', v_new_disb_state,
                'net_disbursed_tnd', v_new_net_tnd,
                'ceiling_tnd', v_ceiling_tnd
            )::text,
            jsonb_build_object('disbursement_state', v_allocation.disbursement_state)
        );
    END IF;

    -- ------------------------------------------------------------------------
    -- ÉTAPE 9 : REÇU TRANSACTIONNEL COMPLET
    -- ------------------------------------------------------------------------
    RETURN jsonb_build_object(
        'success', true,
        'idempotent_replay', false,
        'disbursement_id', p_operation_id,
        'allocation_id', p_allocation_id,
        'entry_type', p_entry_type,
        'amount_tnd', p_amount_tnd,
        'previous_net_tnd', v_current_net_tnd,
        'new_net_tnd', v_new_net_tnd,
        'ceiling_tnd', v_ceiling_tnd,
        'disbursement_state', v_new_disb_state,
        'audit_id', v_audit_id
    );
END;
$$;


-- ============================================================================
-- SECTION 3 : PERMISSIONS ET PRIVILÈGES D'EXÉCUTION
-- ============================================================================
-- Révocation hermétique de l'accès direct HTTP (PostgREST)
REVOKE ALL ON FUNCTION public.fn_record_disbursement_atomic FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_record_disbursement_atomic FROM anon, authenticated;

-- Attribution exclusive au rôle backend Express
GRANT EXECUTE ON FUNCTION public.fn_record_disbursement_atomic TO service_role;

-- Commentaire d'auditabilité
COMMENT ON FUNCTION public.fn_record_disbursement_atomic IS 
'RPC transactionnelle exclusive d''enregistrement des décaissements et d''audit atomique (SECURITY DEFINER, confinement public/pg_temp, advisory lock d''idempotence concurrente).';

-- Fin du script de migration 004_economic_intelligence_rpc.sql
