-- ============================================================================
-- ICC MAPPING INTELLIGENCE — TUNISIE
-- Script de Rollback : Annulation de la Migration 004 (RPC Transactionnelle EI)
-- Référence : ICC-MAPPING-INTEL-TN / ACTION-EI-05B-R3
-- Date : 08 novembre 2026
-- Statut : PROCÉDURE DE SECOURS / RETOUR ARRIÈRE CONTRÔLÉ
-- ============================================================================
--
-- Objectif :
-- Rétablir la base de données dans l'état exact précédant l'application de
-- 004_economic_intelligence_rpc.sql (retour à l'état EI-05A V1.8).
-- ============================================================================

-- Étape 1 : Suppression de la fonction transactionnelle RPC
DROP FUNCTION IF EXISTS public.fn_record_disbursement_atomic(
    UUID, UUID, VARCHAR, NUMERIC, DATE, VARCHAR, VARCHAR, VARCHAR, NUMERIC, NUMERIC, DATE, VARCHAR, UUID, TEXT, TEXT, UUID, VARCHAR, VARCHAR, VARCHAR
);

-- Étape 2 : Rétablissement des privilèges initiaux de la migration 003 sur funding_disbursements
-- (Réattribution du droit INSERT à service_role tel que défini dans 003_economic_intelligence_core.sql)
GRANT SELECT, INSERT ON TABLE public.funding_disbursements TO service_role;

-- Fin du script de rollback 004_rollback_economic_intelligence_rpc.sql
