import React, { useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { QualityIssue, ValidationStatus, DuplicateCandidatePair, ICCActor } from '../models/types';
import { downloadJsonFile } from '../utils/exportUtils';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Database,
  Download,
  Upload,
  RefreshCw,
  FileCheck,
  Eye,
  GitMerge,
  Split,
  Building,
  Layers,
  Calendar,
  Lock,
  ArrowRight,
  Server,
  Cloud,
  CloudOff,
  Activity,
  Check,
  AlertCircle,
  ArrowUpRight,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { MigrationReport } from '../models/types';

export const AdminPage: React.FC = () => {
  const {
    actors,
    infrastructures,
    projectsEvents,
    fundingMechanisms,
    relationships,
    qualityIssues,
    duplicateCandidates,
    backendHealth,
    centralSyncStatus,
    checkBackendHealth,
    migrateLocalToCentral,
    setValidationStatus,
    setSelectedActorForDetail,
    mergeActors,
    dismissDuplicatePair,
    resetToDemo,
    exportBackup,
    importBackup,
  } = useApp();

  const [activeSection, setActiveSection] = useState<'supabase' | 'duplicates' | 'quality' | 'validation' | 'backup'>('supabase');
  const [auditFilter, setAuditFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [mergingPairId, setMergingPairId] = useState<string | null>(null);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationBackupConfirmed, setMigrationBackupConfirmed] = useState(false);
  const [migrationReport, setMigrationReport] = useState<MigrationReport | null>(null);
  const [migrationError, setMigrationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pendingActors = actors.filter((a) => a.validationStatus === 'En attente' || a.validationStatus === 'Nouveau');

  const filteredIssues =
    auditFilter === 'all' ? qualityIssues : qualityIssues.filter((i) => i.severity === auditFilter);

  // Backup handlers
  const handleExportBackup = async () => {
    const json = await exportBackup();
    const dateStr = new Date().toISOString().substring(0, 10);
    downloadJsonFile(json, `backup_icc_intelligence_tunisie_v1_${dateStr}.json`);
    setActionStatus('Sauvegarde complète JSON générée avec succès (toutes entités incluses).');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const json = evt.target?.result as string;
        const res = await importBackup(json);
        setActionStatus(
          `Restauration terminée : ${res.actorCount} acteurs, ${res.infraCount} infrastructures, ${res.projectCount} projets et ${res.relationshipCount} relations restaurés.`
        );
      } catch (err: any) {
        setActionStatus(`Erreur de restauration : ${err.message || 'Fichier JSON invalide.'}`);
      }
    };
    reader.readAsText(file);
  };

  const handleResetToDemo = async () => {
    await resetToDemo();
    setResetConfirm(false);
    setActionStatus('La base de données a été réinitialisée avec le jeu de référence consolidé.');
  };

  const handleExecuteMerge = async (pair: DuplicateCandidatePair, primaryId: string, secondaryId: string) => {
    setMergingPairId(pair.id);
    try {
      await mergeActors(primaryId, secondaryId);
      setActionStatus(`Fusion réussie des fiches. L'historique et les sources ont été intégralement préservés.`);
    } catch (e: any) {
      setActionStatus(`Erreur de fusion : ${e.message}`);
    } finally {
      setMergingPairId(null);
    }
  };

  const handleDismissPair = async (pairKey: string) => {
    await dismissDuplicatePair(pairKey);
    setActionStatus('Les deux acteurs ont été confirmés comme étant distincts.');
  };

  const handleTestBackendConnection = async () => {
    setIsTestingConnection(true);
    try {
      const res = await checkBackendHealth();
      if (res.supabase.status === 'connected') {
        setActionStatus(`Connexion Supabase réussie (${res.supabase.latencyMs}ms). Base accessible.`);
      } else if (res.supabase.status === 'not_configured') {
        setActionStatus('Vérification effectuée : Supabase non configuré. Mode local IndexedDB actif.');
      } else {
        setActionStatus(`Erreur de connexion Supabase : ${res.supabase.message}`);
      }
    } catch (err: any) {
      setActionStatus(`Erreur backend : ${err.message}`);
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleStartMigration = async () => {
    if (!migrationBackupConfirmed) {
      alert('Veuillez exporter et confirmer votre copie de sauvegarde locale avant de lancer la migration.');
      return;
    }
    setIsMigrating(true);
    setMigrationError(null);
    setMigrationReport(null);
    try {
      const report = await migrateLocalToCentral();
      setMigrationReport(report);
      setActionStatus(`Migration terminée avec succès : ${report.migrated} fiches migrées, ${report.skippedDuplicates} doublons ignorés.`);
    } catch (err: any) {
      setMigrationError(err.message || 'Erreur lors de la migration.');
      setActionStatus(`Échec migration : ${err.message}`);
    } finally {
      setIsMigrating(false);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-teal-400" />
            Administration, Qualité & Déduplication
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Gouvernance éditoriale, arbitrage des doublons, audit des sources et sauvegardes relationnelles.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportBackup}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow"
          >
            <Download className="w-4 h-4 text-teal-400" />
            Sauvegarde JSON Complète
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow"
          >
            <Upload className="w-4 h-4 text-cyan-400" />
            Restaurer
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportBackup}
            className="hidden"
          />
        </div>
      </div>

      {actionStatus && (
        <div className="p-4 bg-teal-950/60 border border-teal-500/40 rounded-xl text-xs text-teal-200 flex items-center justify-between shadow">
          <span>{actionStatus}</span>
          <button onClick={() => setActionStatus(null)} className="text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex gap-2 border-b border-slate-800 pb-2 overflow-x-auto text-xs font-semibold">
        <button
          onClick={() => setActiveSection('supabase')}
          className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-2 ${
            activeSection === 'supabase'
              ? 'bg-teal-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Cloud className="w-4 h-4" />
          Base Centrale Supabase
          <span
            className={`w-2 h-2 rounded-full ${
              centralSyncStatus.isConnected
                ? 'bg-emerald-400 shadow-sm shadow-emerald-500'
                : centralSyncStatus.isSupabaseConfigured
                ? 'bg-rose-400'
                : 'bg-slate-500'
            }`}
          />
        </button>

        <button
          onClick={() => setActiveSection('duplicates')}
          className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-2 ${
            activeSection === 'duplicates'
              ? 'bg-amber-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <GitMerge className="w-4 h-4" />
          Revue des Doublons
          <span className="px-1.5 py-0.2 rounded-full bg-slate-950/60 text-[10px] font-mono">
            {duplicateCandidates.length}
          </span>
        </button>

        <button
          onClick={() => setActiveSection('quality')}
          className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-2 ${
            activeSection === 'quality'
              ? 'bg-teal-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          Anomalies de Qualité
          <span className="px-1.5 py-0.2 rounded-full bg-slate-950/60 text-[10px] font-mono">
            {qualityIssues.length}
          </span>
        </button>

        <button
          onClick={() => setActiveSection('validation')}
          className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-2 ${
            activeSection === 'validation'
              ? 'bg-teal-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <FileCheck className="w-4 h-4" />
          File d'Homologation
          <span className="px-1.5 py-0.2 rounded-full bg-slate-950/60 text-[10px] font-mono">
            {pendingActors.length}
          </span>
        </button>

        <button
          onClick={() => setActiveSection('backup')}
          className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-2 ${
            activeSection === 'backup'
              ? 'bg-teal-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Database className="w-4 h-4" />
          Base & Sauvegardes
        </button>
      </div>

      {/* SECTION 0: SUPABASE POSTGRESQL + POSTGIS CENTRAL DATABASE */}
      {activeSection === 'supabase' && (
        <div className="space-y-6">
          {/* Main Status Hero */}
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-6 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black text-white flex items-center gap-2">
                    <Cloud className="w-5 h-5 text-teal-400" />
                    Connexion à la Base Centrale Supabase (PostgreSQL / PostGIS)
                  </h2>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-teal-950 text-teal-300 border border-teal-700/50">
                    v1.0.0
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Passerelle de persistance institutionnelle multi-utilisateurs. IndexedDB reste le mécanisme de secours local hors-ligne.
                </p>
              </div>

              <button
                onClick={handleTestBackendConnection}
                disabled={isTestingConnection}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors border border-slate-700 shadow shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-teal-400 ${isTestingConnection ? 'animate-spin' : ''}`} />
                {isTestingConnection ? 'Test en cours...' : 'Tester la connexion'}
              </button>
            </div>

            {/* Status Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Card 1: Backend Node.js */}
              <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-medium flex items-center gap-1.5">
                    <Server className="w-4 h-4 text-cyan-400" />
                    Backend API Node.js
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Opérationnel
                  </span>
                </div>
                <div className="text-base font-black text-white">Express REST v1</div>
                <div className="text-[11px] text-slate-400 font-mono">
                  {backendHealth?.serverTime ? new Date(backendHealth.serverTime).toLocaleTimeString('fr-FR') : 'Actif'} • Port 3000
                </div>
              </div>

              {/* Card 2: Supabase State */}
              <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-medium flex items-center gap-1.5">
                    <Cloud className="w-4 h-4 text-teal-400" />
                    Connexion Supabase
                  </span>
                  {centralSyncStatus.isConnected ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Connecté ({centralSyncStatus.latencyMs}ms)
                    </span>
                  ) : centralSyncStatus.isSupabaseConfigured ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400">
                      <XCircle className="w-3.5 h-3.5" />
                      Erreur
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-400">
                      <CloudOff className="w-3.5 h-3.5" />
                      Non configuré
                    </span>
                  )}
                </div>
                <div className="text-base font-black text-white">
                  {centralSyncStatus.isConnected
                    ? 'PostgreSQL + PostGIS'
                    : centralSyncStatus.isSupabaseConfigured
                    ? 'Échec de liaison'
                    : 'Mode local (Secours)'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {backendHealth?.supabase?.projectUrl || 'Identifiants absents dans .env'}
                </div>
              </div>

              {/* Card 3: Active Truth Source */}
              <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-medium flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-amber-400" />
                    Source de Vérité Active
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300">
                    {centralSyncStatus.mode === 'central' ? 'Cloud Central' : 'Local IndexedDB'}
                  </span>
                </div>
                <div className="text-base font-black text-teal-400">
                  {actors.length} fiches locales
                </div>
                <div className="text-[11px] text-slate-400">
                  {centralSyncStatus.isConnected
                    ? `${centralSyncStatus.centralActorCount} fiches dans Supabase`
                    : 'Fiches centrales non interrogées'}
                </div>
              </div>
            </div>

            {/* Connection Verification Details Bar */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-slate-300">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Mode stockage actif :</span>
                  <span className={`font-semibold px-2 py-0.5 rounded text-[11px] ${
                    centralSyncStatus.mode === 'central'
                      ? 'bg-teal-950/80 text-teal-300 border border-teal-700/50'
                      : 'bg-slate-800 text-slate-300 border border-slate-700'
                  }`}>
                    {centralSyncStatus.mode === 'central' ? 'Base Centrale (PostgreSQL / PostGIS)' : 'Local de secours (IndexedDB)'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Fiches dans Supabase :</span>
                  <span className="font-bold text-white font-mono bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                    {centralSyncStatus.isConnected ? `${centralSyncStatus.centralActorCount} acteur(s)` : 'Indisponible'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Statut réseau :</span>
                  <span className={`font-semibold ${
                    centralSyncStatus.isConnected ? 'text-emerald-400' : 'text-amber-400'
                  }`}>
                    {centralSyncStatus.isConnected
                      ? `Connecté (${centralSyncStatus.latencyMs ?? 0}ms)`
                      : centralSyncStatus.isSupabaseConfigured
                      ? 'Hors ligne'
                      : 'Non configuré'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-slate-400 text-[11px]">
                <Clock className="w-3.5 h-3.5 text-teal-400" />
                <span>Dernière vérification :</span>
                <span className="text-slate-200 font-mono">
                  {centralSyncStatus.lastCheckTimestamp
                    ? new Date(centralSyncStatus.lastCheckTimestamp).toLocaleString('fr-FR', {
                        dateStyle: 'short',
                        timeStyle: 'medium',
                      })
                    : 'En cours d\'initialisation...'}
                </span>
              </div>
            </div>

            {/* Error or Notice Details */}
            {backendHealth?.supabase?.status === 'not_configured' && (
              <div className="p-4 bg-slate-950/80 border border-sky-500/30 rounded-xl text-xs space-y-2">
                <div className="font-bold text-sky-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-sky-400" />
                  Environnement en attente d'identifiants Supabase
                </div>
                <p className="text-slate-300 leading-relaxed">
                  L'application fonctionne en autonomie complète grâce au moteur <strong>IndexedDB v2</strong>. Pour activer la synchronisation PostgreSQL et PostGIS,
                  renseignez vos clés dans le fichier d'environnement ou les Secrets AI Studio :
                </p>
                <div className="bg-slate-900 p-2.5 rounded font-mono text-[11px] text-slate-300 space-y-1">
                  <div>SUPABASE_URL="https://&lt;votre-projet&gt;.supabase.co"</div>
                  <div>SUPABASE_SERVICE_ROLE_KEY="eyJhbGciOi..."</div>
                </div>
                <div className="text-[11px] text-slate-400">
                  Fichier de migration disponible : <code className="text-teal-300">supabase/migrations/001_initial_schema.sql</code> (inclut extensions spatiales, types ENUM, RLS et index GiST).
                </div>
              </div>
            )}

            {backendHealth?.supabase?.status === 'connection_error' && (
              <div className="p-4 bg-rose-950/40 border border-rose-500/40 rounded-xl text-xs space-y-2">
                <div className="font-bold text-rose-300 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                  Incident de connexion à la base centrale
                </div>
                <div className="text-slate-300">{backendHealth.supabase.message}</div>
                {backendHealth.supabase.errorDetails && (
                  <div className="bg-slate-950 p-2 rounded text-[11px] font-mono text-rose-300">
                    {backendHealth.supabase.errorDetails}
                  </div>
                )}
                {!backendHealth.supabase.errorDetails?.includes('Diagnostic réseau') &&
                  !backendHealth.supabase.errorDetails?.includes('AUTH') && (
                    <div className="text-[11px] text-slate-400">
                      Conseil : si la table est absente, assurez-vous que la migration{' '}
                      <code className="text-white">supabase/migrations/001_initial_schema.sql</code> a bien été exécutée dans l&apos;éditeur SQL de votre projet Supabase.
                    </div>
                  )}
              </div>
            )}
          </div>

          {/* Migration Panel */}
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-6 shadow-xl space-y-6">
            <div className="border-b border-slate-800 pb-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ArrowUpRight className="w-5 h-5 text-teal-400" />
                Assistant de Migration IndexedDB ➔ Supabase PostgreSQL
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Transfère les fiches créatives locales vers le cloud central avec préservation stricte des identifiants UUID et détection automatique des doublons.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-slate-400 font-medium">Fiches locales à migrer</span>
                <div className="text-xl font-black text-white mt-1">{actors.length} fiches</div>
                <span className="text-[10px] text-slate-500 font-mono">Stockage IndexedDB</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-slate-400 font-medium">Fiches déjà dans Supabase</span>
                <div className="text-xl font-black text-teal-400 mt-1">
                  {centralSyncStatus.centralActorCount} fiches
                </div>
                <span className="text-[10px] text-slate-500 font-mono">Table icc_actors</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-slate-400 font-medium">Dernière migration</span>
                <div className="text-xs font-bold text-slate-300 mt-2 truncate">
                  {centralSyncStatus.lastSyncTimestamp
                    ? new Date(centralSyncStatus.lastSyncTimestamp).toLocaleString('fr-FR')
                    : 'Aucune migration effectuée'}
                </div>
              </div>
            </div>

            {/* Safety Protocol */}
            <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-4 text-xs">
              <div className="font-bold text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                Protocole de sécurité avant synchronisation :
              </div>
              <div className="space-y-2 text-slate-300 text-xs">
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-800 text-teal-400 flex items-center justify-center shrink-0 font-bold text-[10px]">1</span>
                  <span>Exportez impérativement une sauvegarde complète de votre base locale au format JSON.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-800 text-teal-400 flex items-center justify-center shrink-0 font-bold text-[10px]">2</span>
                  <span>Les identifiants UUID et les relations (infrastructures, festivals) sont conservés à l'identique.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-800 text-teal-400 flex items-center justify-center shrink-0 font-bold text-[10px]">3</span>
                  <span>Les fiches déjà présentes (même UUID ou même matricule fiscal / RNE) seront automatiquement ignorées pour éviter les doublons.</span>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-800">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={migrationBackupConfirmed}
                    onChange={(e) => setMigrationBackupConfirmed(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-teal-500 focus:ring-teal-500"
                  />
                  <span>J'ai téléchargé une sauvegarde de précaution et souhaite synchroniser vers Supabase</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExportBackup}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-teal-400" />
                    Exporter sauvegarde
                  </button>
                  <button
                    onClick={handleStartMigration}
                    disabled={isMigrating || !migrationBackupConfirmed || !centralSyncStatus.isConnected}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-40 disabled:hover:bg-teal-600 text-white rounded-lg text-xs font-bold flex items-center gap-2 shadow"
                  >
                    <ArrowUpRight className={`w-4 h-4 ${isMigrating ? 'animate-spin' : ''}`} />
                    {isMigrating ? 'Migration en cours...' : 'Exécuter la migration vers Supabase'}
                  </button>
                </div>
              </div>
            </div>

            {/* Migration Report Result */}
            {migrationReport && (
              <div className="p-4 bg-slate-950 rounded-xl border border-teal-500/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-white flex items-center gap-2 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-teal-400" />
                    Rapport d'exécution de la migration ({new Date(migrationReport.timestamp).toLocaleTimeString('fr-FR')})
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-teal-400 font-bold">{migrationReport.migrated} migrées</span>
                    <span className="text-amber-400 font-bold">{migrationReport.skippedDuplicates} doublons ignorés</span>
                    <span className="text-rose-400 font-bold">{migrationReport.rejectedErrors} rejets</span>
                  </div>
                </div>

                <div className="max-h-48 overflow-y-auto space-y-1 divide-y divide-slate-800 text-[11px]">
                  {migrationReport.details.map((item, idx) => (
                    <div key={idx} className="pt-1 pb-1 flex items-center justify-between text-slate-300">
                      <span className="font-medium text-white">{item.name}</span>
                      {item.status === 'migrated' && (
                        <span className="text-teal-400 font-bold flex items-center gap-1">
                          ✓ Migré
                        </span>
                      )}
                      {item.status === 'skipped' && (
                        <span className="text-amber-400 flex items-center gap-1">
                          • Ignoré ({item.reason})
                        </span>
                      )}
                      {item.status === 'error' && (
                        <span className="text-rose-400 flex items-center gap-1">
                          ✕ Erreur ({item.reason})
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 1: DUPLICATES REVIEW & MERGE INTERFACE */}
      {activeSection === 'duplicates' && (
        <div className="space-y-4">
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg space-y-2">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-amber-400" />
              Arbitrage des Doublons Détectés ({duplicateCandidates.length} paires)
            </h3>
            <p className="text-xs text-slate-400">
              Conformément aux directives, la fusion n'est jamais automatique. Comparez chaque paire et choisissez de fusionner
              (en conservant toutes les activités, secteurs et l'historique d'audit) ou de maintenir les fiches séparées.
            </p>
          </div>

          {duplicateCandidates.length > 0 ? (
            <div className="space-y-4">
              {duplicateCandidates.map((pair) => (
                <div
                  key={pair.id}
                  className="bg-slate-850 border border-slate-700 rounded-2xl p-5 shadow-xl space-y-4"
                >
                  {/* Pair Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono">
                        Similarité : {Math.round(pair.similarityScore * 100)}%
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {pair.matchReasons.map((reason, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded text-[10px] bg-slate-900 text-slate-300 border border-slate-700"
                          >
                            ✓ {reason}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleDismissPair(pair.id)}
                        className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium transition-colors"
                      >
                        Conserver séparés
                      </button>
                    </div>
                  </div>

                  {/* Side-by-side comparison */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Actor A */}
                    <div className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] text-teal-400">ID: {pair.actorA.id}</span>
                        <span className="text-[10px] text-slate-400 font-semibold">{pair.actorA.validationStatus}</span>
                      </div>
                      <div className="text-base font-bold text-white">{pair.actorA.officialName}</div>
                      {pair.actorA.alternativeName && (
                        <div className="text-[11px] text-slate-400">Nom alternatif : {pair.actorA.alternativeName}</div>
                      )}
                      <div className="text-slate-300">
                        📍 {pair.actorA.governorate} • {pair.actorA.mainSector}
                      </div>
                      {pair.actorA.taxRegistrationNumber && (
                        <div className="text-teal-300 font-mono text-[11px]">
                          RNE : {pair.actorA.taxRegistrationNumber}
                        </div>
                      )}
                      <div className="text-slate-400 text-[11px] truncate">
                        Web : {pair.actorA.website || 'Non renseigné'}
                      </div>
                      <div className="text-slate-400 text-[11px]">
                        Email : {pair.actorA.publicEmail || 'Non renseigné'}
                      </div>
                      <div className="text-slate-400 text-[11px]">
                        Tél : {pair.actorA.publicPhone || 'Non renseigné'}
                      </div>
                      <div className="pt-2">
                        <button
                          onClick={() => handleExecuteMerge(pair, pair.actorA.id, pair.actorB.id)}
                          disabled={mergingPairId === pair.id}
                          className="w-full py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow"
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                          Conserver comme Fiche Principale (absorber B)
                        </button>
                      </div>
                    </div>

                    {/* Actor B */}
                    <div className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] text-cyan-400">ID: {pair.actorB.id}</span>
                        <span className="text-[10px] text-slate-400 font-semibold">{pair.actorB.validationStatus}</span>
                      </div>
                      <div className="text-base font-bold text-white">{pair.actorB.officialName}</div>
                      {pair.actorB.alternativeName && (
                        <div className="text-[11px] text-slate-400">Nom alternatif : {pair.actorB.alternativeName}</div>
                      )}
                      <div className="text-slate-300">
                        📍 {pair.actorB.governorate} • {pair.actorB.mainSector}
                      </div>
                      {pair.actorB.taxRegistrationNumber && (
                        <div className="text-teal-300 font-mono text-[11px]">
                          RNE : {pair.actorB.taxRegistrationNumber}
                        </div>
                      )}
                      <div className="text-slate-400 text-[11px] truncate">
                        Web : {pair.actorB.website || 'Non renseigné'}
                      </div>
                      <div className="text-slate-400 text-[11px]">
                        Email : {pair.actorB.publicEmail || 'Non renseigné'}
                      </div>
                      <div className="text-slate-400 text-[11px]">
                        Tél : {pair.actorB.publicPhone || 'Non renseigné'}
                      </div>
                      <div className="pt-2">
                        <button
                          onClick={() => handleExecuteMerge(pair, pair.actorB.id, pair.actorA.id)}
                          disabled={mergingPairId === pair.id}
                          className="w-full py-1.5 bg-cyan-700 hover:bg-cyan-600 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow"
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                          Conserver comme Fiche Principale (absorber A)
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-8 text-center text-slate-400 text-xs">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-400" />
              Aucun doublon suspect détecté dans la base actuelle. Toutes les fiches sont uniques.
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: QUALITY ISSUES TABLE */}
      {activeSection === 'quality' && (
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 space-y-4 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Journal des Alertes de Qualité des Données ({qualityIssues.length})
              </h3>
              <p className="text-xs text-slate-400">
                Détection de coordonnées hors frontières, absence de contact, révision dépassée ou sources manquantes.
              </p>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              {(['all', 'high', 'medium', 'low'] as const).map((sev) => (
                <button
                  key={sev}
                  onClick={() => setAuditFilter(sev)}
                  className={`px-2.5 py-1 rounded-lg border font-medium uppercase text-[10px] ${
                    auditFilter === sev
                      ? 'bg-slate-700 text-white border-slate-500'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {sev === 'all' ? 'Toutes' : sev}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[400px] overflow-y-auto border border-slate-700 rounded-xl">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900 sticky top-0 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-700">
                <tr>
                  <th className="py-2.5 px-3">Gravité</th>
                  <th className="py-2.5 px-3">Acteur Concerné</th>
                  <th className="py-2.5 px-3">Type d'Anomalie</th>
                  <th className="py-2.5 px-3">Description & Impact</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                {filteredIssues.map((issue) => {
                  const targetActor = actors.find((a) => a.id === issue.actorId);
                  return (
                    <tr key={issue.id} className="hover:bg-slate-800/80 transition-colors">
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            issue.severity === 'high'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : issue.severity === 'medium'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {issue.severity}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-white">
                        {issue.actorName} <span className="text-[10px] text-slate-400">({issue.governorate})</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 font-mono text-[11px]">{issue.type}</td>
                      <td className="py-2.5 px-3 text-slate-300">{issue.description}</td>
                      <td className="py-2.5 px-3 text-right">
                        {targetActor && (
                          <button
                            onClick={() => setSelectedActorForDetail(targetActor)}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-teal-300 rounded font-semibold text-[11px] transition-colors"
                          >
                            Corriger
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 3: VALIDATION QUEUE */}
      {activeSection === 'validation' && (
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-emerald-400" />
              File d'Attente de Validation Éditioriale ({pendingActors.length})
            </h3>
            <span className="text-[11px] text-slate-400">Validation après vérification des sources</span>
          </div>

          <div className="space-y-2">
            {pendingActors.length > 0 ? (
              pendingActors.map((actor) => (
                <div
                  key={actor.id}
                  className="p-3 bg-slate-900 rounded-xl border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span>{actor.officialName}</span>
                      <span className="text-[10px] text-teal-400">📍 {actor.governorate}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Secteur: {actor.mainSector} • Source: {actor.sourceReference || actor.sourceUrl || 'Non fournie'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setSelectedActorForDetail(actor)}
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium text-xs flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> Consulter
                    </button>
                    <button
                      onClick={() => setValidationStatus(actor.id, 'Validé', 'Homologation par le comité éditorial')}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Homologuer
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-400" />
                Toutes les fiches en attente ont été traitées.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: DATABASE & BACKUP REPOSITORY */}
      {activeSection === 'backup' && (
        <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-6 space-y-6 shadow-xl text-xs">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Database className="w-5 h-5 text-teal-400" />
              Répertoire de Sauvegarde & Migration PostgreSQL/PostGIS
            </h3>
            <p className="text-slate-400 text-xs mt-1">
              Statut des tables normalisées préparées pour la synchronisation backend.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
              <div className="text-slate-400 text-[10px] uppercase font-semibold">Acteurs enregistrés</div>
              <div className="text-2xl font-black text-teal-400 mt-1">{actors.length}</div>
            </div>
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
              <div className="text-slate-400 text-[10px] uppercase font-semibold">Infrastructures</div>
              <div className="text-2xl font-black text-white mt-1">{infrastructures.length}</div>
            </div>
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
              <div className="text-slate-400 text-[10px] uppercase font-semibold">Projets & Festivals</div>
              <div className="text-2xl font-black text-white mt-1">{projectsEvents.length}</div>
            </div>
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
              <div className="text-slate-400 text-[10px] uppercase font-semibold">Relations inter-acteurs</div>
              <div className="text-2xl font-black text-white mt-1">{relationships.length}</div>
            </div>
          </div>

          <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
            <div className="font-bold text-white">Fichier de schéma SQL : database/schema_v1.sql</div>
            <p className="text-slate-400 leading-relaxed">
              Le fichier de migration SQL normalisé avec support PostGIS, tables de jointure, contraintes de clés primaires/étrangères
              et index GiST a été généré à la racine du projet (`/database/schema_v1.sql`).
            </p>
          </div>

          {/* Reset button */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
            <span className="text-slate-400">Rétablissement du jeu de démonstration certifié :</span>
            {resetConfirm ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetToDemo}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold text-xs"
                >
                  Confirmer réinitialisation
                </button>
                <button
                  onClick={() => setResetConfirm(false)}
                  className="px-3.5 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-xs"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                onClick={() => setResetConfirm(true)}
                className="px-4 py-2 bg-slate-800 hover:bg-rose-950/60 hover:text-rose-300 text-slate-300 border border-slate-700 hover:border-rose-500/40 rounded-xl font-semibold transition-colors flex items-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Réinitialiser jeu Démo
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
