-- ============================================================================
-- ICC MAPPING INTELLIGENCE — TUNISIE
-- Script de Rollback : Annulation de la Migration 003 (Economic Intelligence)
-- Référence : ICC-MAPPING-INTEL-TN / ACTION-EI-05A-R8
-- Date : 08 novembre 2026
-- Statut : PROCÉDURE DE SECOURS / RETOUR ARRIÈRE CONTRÔLÉ (Version 1.8 Finale)
-- ============================================================================
--
-- Objectif :
-- Rétablir la base de données dans l'état exact précédant l'application de
-- 003_economic_intelligence_core.sql.
--
-- 1. AVERTISSEMENT DE DESTRUCTIVITÉ :
-- Ce script supprime définitivement les 3 tables d'Economic Intelligence et
-- l'intégralité des données qui y ont été enregistrées depuis la migration 003.
-- Il préserve en revanche 100% des tables, relations et données des migrations 001 et 002.
--
-- 2. PROCÉDURE DE SAUVEGARDE PRÉALABLE NOMINATIVE (SCHÉMA ET DONNÉES SÉPARÉS) :
-- Avant toute exécution de ce rollback en environnement de production :
--
-- # A. Sauvegarde du DDL des 3 tables uniquement :
-- pg_dump -h <host> -U <user> -d <dbname> \
--         --schema-only \
--         -t "public.actor_economic_records" \
--         -t "public.funding_allocations" \
--         -t "public.funding_disbursements" \
--         -f "backup_ei_schema_$(date +%Y%m%d_%H%M%S).sql"
--
-- # B. Sauvegarde des données en format SQL unitaire (INSERTs explicites) :
-- pg_dump -h <host> -U <user> -d <dbname> \
--         --data-only --inserts --column-inserts \
--         -t "public.actor_economic_records" \
--         -t "public.funding_allocations" \
--         -t "public.funding_disbursements" \
--         -f "backup_ei_data_$(date +%Y%m%d_%H%M%S).sql"
--
-- 3. STRATÉGIE DE RESTAURATION VÉRIFIABLE :
-- En cas de besoin de restauration post-rollback :
-- 1. Réappliquer 003_economic_intelligence_core.sql pour recréer la structure et les triggers.
-- 2. Réinjecter les données dans l'ordre de dépendance des clés étrangères :
--    psql -h <host> -U <user> -d <dbname> -f "backup_ei_data_XXXXXX.sql"
-- 3. Exécuter la requête de contrôle d'intégrité :
--    SELECT 'actor_economic_records' AS t, count(*) FROM public.actor_economic_records
--    UNION ALL SELECT 'funding_allocations', count(*) FROM public.funding_allocations
--    UNION ALL SELECT 'funding_disbursements', count(*) FROM public.funding_disbursements;
-- ============================================================================

-- Étape 1 : Suppression de tous les déclencheurs (triggers d'immutabilité et temporels)
DROP TRIGGER IF EXISTS trg_protect_disbursements_truncate ON public.funding_disbursements;
DROP TRIGGER IF EXISTS trg_protect_funding_disbursements ON public.funding_disbursements;
DROP TRIGGER IF EXISTS trg_fa_updated_at ON public.funding_allocations;
DROP TRIGGER IF EXISTS trg_aer_updated_at ON public.actor_economic_records;

-- Étape 2 : Suppression ordonnée des tables en séquence inverse des clés étrangères
-- 2.1 Table dépendante de funding_allocations et auto-référencée (fk_fd_reversal)
DROP TABLE IF EXISTS public.funding_disbursements;

-- 2.2 Table dépendante de icc_actors, funding_mechanisms et projects_events
DROP TABLE IF EXISTS public.funding_allocations;

-- 2.3 Table dépendante de icc_actors et data_sources
DROP TABLE IF EXISTS public.actor_economic_records;

-- Étape 3 : Suppression des fonctions utilitaires et de sécurité propres au module
DROP FUNCTION IF EXISTS public.fn_prevent_disbursement_tampering();
DROP FUNCTION IF EXISTS public.fn_ei_set_updated_at();

-- Fin du script de rollback 003_rollback_economic_intelligence.sql (Version 1.8 Finale)
