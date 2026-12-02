import React, { useState, useEffect } from 'react';
import { ActorEconomicProfile, ICCActor } from '../models/types';
import { EconomicService } from '../services/economicService';
import { useApp } from '../context/AppContext';
import {
  Lock,
  ShieldCheck,
  AlertTriangle,
  TrendingUp,
  DollarSign,
  Briefcase,
  Users,
  Calendar,
  FileText,
  Clock,
  CheckCircle,
  Eye,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';

interface ActorEconomicTabProps {
  actor: ICCActor;
}

export const ActorEconomicTab: React.FC<ActorEconomicTabProps> = ({ actor }) => {
  const { adminJwtToken, setAdminJwtToken, clearAdminJwtToken } = useApp();
  const [sessionToken, setSessionToken] = useState<string>('');
  const [inputToken, setInputToken] = useState<string>('');
  const [profile, setProfile] = useState<ActorEconomicProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const loadProfile = async (tokenToUse: string) => {
    const cleanToken = tokenToUse.trim();
    if (!cleanToken) return;
    setLoading(true);
    setError(null);
    setErrorCode(null);

    try {
      const data = await EconomicService.getActorProfile(actor.id, cleanToken);
      // Keep profile purely in volatile React state; never persist in localStorage or IndexedDB
      setProfile(data);
      setSessionToken(cleanToken);
      setAdminJwtToken(cleanToken);
    } catch (err: any) {
      console.warn('Accès refusé au profil économique:', err.message);
      setErrorCode(err.code || null);
      // Immediately wipe all volatile financial data from RAM on auth failure
      setProfile(null);
      setSessionToken('');
      clearAdminJwtToken();

      if (err.code === 'SHARED_KEY_AUTH_NOT_ALLOWED' || err.status === 403) {
        setError(
          err.code === 'SHARED_KEY_AUTH_NOT_ALLOWED'
            ? 'Accès refusé : Les clés d\'administration partagées (x-admin-key) sont strictement proscrites pour la consultation des états financiers nominatifs. Seul un jeton de session JWT Supabase nominatif avec le rôle admin est accepté (traçabilité d\'audit légal obligatoire).'
            : err.message || 'Privilèges administrateur insuffisants dans le jeton d\'authentification.'
        );
      } else if (err.status === 401) {
        setError('Session expirée ou jeton révoqué (HTTP 401). Les données confidentielles ont été immédiatement purgées de la mémoire volatile. Veuillez fournir un jeton renouvelé pour reprendre la consultation.');
      } else {
        setError(err.message || 'Impossible de charger le profil économique individuel.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Strict Volatile Memory Management:
  // Purge sensitive economic state immediately when switching actors or unmounting
  // Reuse existing volatile JWT session from AppContext if available
  useEffect(() => {
    setProfile(null);
    setError(null);
    setErrorCode(null);

    if (adminJwtToken) {
      void loadProfile(adminJwtToken);
    }

    return () => {
      // Memory cleanup: wipe sensitive financials from RAM
      setProfile(null);
      setSessionToken('');
      setInputToken('');
    };
  }, [actor.id]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    loadProfile(inputToken);
  };

  const handleLockSession = () => {
    // Immediate memory purge
    setProfile(null);
    setSessionToken('');
    setInputToken('');
    setError(null);
    setErrorCode(null);
    clearAdminJwtToken();
  };

  const formatTnd = (val: number | null | undefined): string => {
    if (val === null || val === undefined) return '—';
    return new Intl.NumberFormat('fr-TN', {
      style: 'currency',
      currency: 'TND',
      maximumFractionDigits: 0,
    }).format(val);
  };

  return (
    <div className="space-y-6">
      {/* Confidentiality Warning Header */}
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-teal-500/20 text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-4 h-4" />
        </div>
        <div className="space-y-1 text-xs flex-1">
          <div className="font-bold text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span>Dossier Économique & Financier Confidentiel</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40">
                SECRET STATISTIQUE & COMPTABLE
              </span>
            </div>
            {profile && (
              <button
                onClick={handleLockSession}
                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-rose-300 hover:text-rose-200 rounded text-[11px] font-semibold flex items-center gap-1 border border-rose-500/30 transition-colors"
                title="Purger immédiatement les données financières confidentielles de la mémoire"
              >
                <Lock className="w-3 h-3 text-rose-400" />
                <span>Verrouiller & Purger la mémoire</span>
              </button>
            )}
          </div>
          <p className="text-slate-400">
            Cette section regroupe les états financiers certifiés, déclarations annuelles, et le grand livre des décaissements publics.
            Toute consultation par un administrateur est tracée et horodatée dans le registre d'audit institutionnel.
          </p>
        </div>
      </div>

      {/* Unlock Form if no profile and no valid session token */}
      {!profile && (
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-6 text-center space-y-4 max-w-lg mx-auto">
          <div className="w-12 h-12 rounded-full bg-slate-900 border border-slate-700 text-teal-400 flex items-center justify-center mx-auto shadow-inner">
            <Lock className="w-6 h-6 text-amber-400" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-white">Authentification Nominative Requise (Supabase Auth JWT)</h3>
            <p className="text-xs text-slate-400">
              Cette fiche contient des données économiques et fiscales individuelles protégées par le secret statistique.
              Conformément à la traçabilité nominative obligatoire, la consultation requiert un jeton de session JWT Supabase avec le rôle administrateur.
            </p>
          </div>

          <form onSubmit={handleUnlock} className="space-y-3">
            <div>
              <input
                type="password"
                placeholder="Collez votre jeton JWT Supabase nominatif (Bearer eyJhbGci...)"
                value={inputToken}
                onChange={(e) => setInputToken(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-teal-500 text-center font-mono placeholder:font-sans"
              />
              <div className="text-[11px] text-slate-400 mt-1.5">
                Note : Les clés administratives partagées (<code className="text-amber-400">x-admin-key</code>) sont strictement interdites pour l'accès aux fiches individuelles.
              </div>
            </div>
            <button
              type="submit"
              disabled={loading || !inputToken.trim()}
              className="w-full py-2 bg-teal-600 hover:bg-teal-500 disabled:bg-slate-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Vérification cryptographique du jeton...
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Déverrouiller avec le jeton nominatif
                </>
              )}
            </button>
          </form>

          {error && (
            <div className="p-3 bg-rose-950/60 border border-rose-500/50 rounded-xl text-xs text-rose-200 text-left space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-rose-300">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorCode === 'SHARED_KEY_AUTH_NOT_ALLOWED' ? 'Clé Partagée Interdite (Rejet 403)' : 'Accès Refusé'}</span>
              </div>
              <p className="text-rose-200/90 leading-relaxed text-[11px]">
                {error}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Unlocked Profile View */}
      {profile && (
        <div className="space-y-6">
          {/* Audit Banner */}
          <div className="p-3 bg-emerald-950/40 border border-emerald-600/40 rounded-xl text-xs text-emerald-300 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span>
                Consultation auditée par : <b>{profile.metadata.accessedBy}</b>
              </span>
            </div>
            <span className="text-[10px] text-emerald-400/80 font-mono">
              Horodatage : {new Date(profile.metadata.accessedAt).toLocaleTimeString('fr-FR')} (Enregistré dans audit_history)
            </span>
          </div>

          {profile.metadata.schemaPending && (
            <div className="p-3 bg-slate-900 border border-slate-700 rounded-xl text-xs text-slate-300">
              {profile.metadata.schemaNotice ||
                'Les tables économiques (migration 003) ne sont pas encore déployées sur Supabase.'}
            </div>
          )}

          {/* Overall Summary KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800">
              <div className="text-[10px] font-semibold text-slate-400 uppercase">Financements Contractés</div>
              <div className="text-base font-black text-emerald-300 mt-1">
                {formatTnd(profile.summary.totalFundingContractedTnd)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {profile.summary.asBeneficiaryAllocationsCount} convention(s)
              </div>
            </div>

            <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800">
              <div className="text-[10px] font-semibold text-slate-400 uppercase">Décaissements Reçus</div>
              <div className="text-base font-black text-cyan-300 mt-1">
                {formatTnd(profile.summary.totalFundingNetDisbursedTnd)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Trésorerie nette perçue</div>
            </div>

            <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800">
              <div className="text-[10px] font-semibold text-slate-400 uppercase">Taux d'Exécution</div>
              <div className="text-base font-black text-white mt-1">
                {profile.summary.executionRatePct !== null ? `${profile.summary.executionRatePct} %` : 'N/A'}
              </div>
              <div className="text-[10px] text-teal-400 mt-0.5">Conformité contractuelle</div>
            </div>

            <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800">
              <div className="text-[10px] font-semibold text-slate-400 uppercase">Dernier Chiffre d'Affaires</div>
              <div className="text-base font-black text-amber-300 mt-1">
                {formatTnd(profile.summary.latestRevenueTnd)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Exercice {profile.summary.latestFiscalYear || 'N/A'}
              </div>
            </div>
          </div>

          {/* Section 1 : États Annuels Déclarés (Bilans, CA, VA, Export, Effectifs) */}
          <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-teal-400" />
              Historique des Exercices & États Financiers Déclarés ({profile.economicRecords.length})
            </h4>

            {profile.economicRecords.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-2 px-3">Exercice</th>
                      <th className="py-2 px-3 text-right">Chiffre d'Affaires</th>
                      <th className="py-2 px-3 text-right">Part Export</th>
                      <th className="py-2 px-3 text-right">Valeur Ajoutée</th>
                      <th className="py-2 px-3 text-center">Effectifs (CDI/Sais.)</th>
                      <th className="py-2 px-3 text-center">Source & Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono text-[11px]">
                    {profile.economicRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-850">
                        <td className="py-2.5 px-3 font-bold text-white">{rec.fiscalYear}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-400 font-bold">
                          {formatTnd(rec.revenueTnd)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-sky-400">
                          {formatTnd(rec.exportRevenueTnd)}
                          {rec.revenueTnd && rec.exportRevenueTnd ? (
                            <span className="text-[10px] text-slate-400 block font-sans">
                              {((rec.exportRevenueTnd / rec.revenueTnd) * 100).toFixed(1)}% export
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3 text-right text-indigo-300">
                          {formatTnd(rec.addedValueTnd)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans text-xs">
                          <span className="text-white font-bold">{rec.permanentEmployeesCount || 0}</span> perm. •{' '}
                          <span className="text-slate-400">{rec.temporaryEmployeesCount || 0}</span> sais.
                          <div className="text-[10px] text-slate-500 font-mono">{rec.totalFteCount || 0} ETP</div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans text-[10px]">
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                            {rec.dataProvenance || 'bilan_comptable'}
                          </span>
                          <div className="text-[9px] text-teal-400 mt-0.5 uppercase">{rec.confidenceLevel}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic p-3 bg-slate-950/50 rounded-lg">
                Aucun exercice financier antérieur n'a encore été rattaché à cet acteur.
              </p>
            )}
          </div>

          {/* Section 2 : Financements & Décaissements Détaillés */}
          <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-4">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-emerald-400" />
              Conventions de Financement & Décaissements Réalisés
            </h4>

            {profile.fundingAsBeneficiary.length > 0 ? (
              <div className="space-y-4">
                {profile.fundingAsBeneficiary.map((alloc) => (
                  <div key={alloc.id} className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-2">
                          <span>{alloc.beneficiaryProjectName || 'Convention de Financement'}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-teal-400">
                            {alloc.documentReference}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Programme : {alloc.fundingMechanismName || 'Subvention directe'} • Exercice {alloc.fiscalYear}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs font-bold text-white font-mono">
                          Plafond : {formatTnd(alloc.contractedAmountTnd)}
                        </div>
                        <div className="text-[11px] text-cyan-400 font-mono">
                          Décaissé net : {formatTnd(alloc.netDisbursedTnd)} ({alloc.executionRatePct !== null && alloc.executionRatePct !== undefined ? `${alloc.executionRatePct}%` : 'N/A'})
                        </div>
                      </div>
                    </div>

                    {/* Grand livre des décaissements pour cette convention */}
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Écritures de Décaissement (Grand Livre Immuable) :
                      </div>

                      {alloc.disbursements && alloc.disbursements.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-[11px] font-mono text-slate-300">
                            <thead className="bg-slate-900 text-[10px] text-slate-400 border-b border-slate-800">
                              <tr>
                                <th className="py-1.5 px-2">Date</th>
                                <th className="py-1.5 px-2">Type d'Écriture</th>
                                <th className="py-1.5 px-2">Référence Documentaire</th>
                                <th className="py-1.5 px-2 text-right">Montant (TND)</th>
                                <th className="py-1.5 px-2">Opérateur</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800">
                              {alloc.disbursements.map((d) => {
                                const isPositive = d.entryType === 'standard' || d.entryType === 'ajustement_positif';
                                return (
                                  <tr key={d.id} className="hover:bg-slate-900/60">
                                    <td className="py-1.5 px-2 text-slate-300">
                                      {new Date(d.disbursementDate).toLocaleDateString('fr-FR')}
                                    </td>
                                    <td className="py-1.5 px-2">
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold ${
                                          isPositive
                                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                            : 'bg-rose-950 text-rose-300 border border-rose-800'
                                        }`}
                                      >
                                        {d.entryType}
                                      </span>
                                    </td>
                                    <td className="py-1.5 px-2 text-slate-400">{d.documentReference}</td>
                                    <td
                                      className={`py-1.5 px-2 text-right font-bold ${
                                        isPositive ? 'text-emerald-400' : 'text-rose-400'
                                      }`}
                                    >
                                      {isPositive ? '+' : '-'}
                                      {formatTnd(d.amountTnd)}
                                    </td>
                                    <td className="py-1.5 px-2 text-slate-400 text-[10px]">{d.createdBy}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 italic">
                          Aucun décaissement n'a encore été émis pour cette allocation.
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic p-3 bg-slate-950/50 rounded-lg">
                Aucune convention de subvention publique rattachée à ce jour pour cet acteur.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
