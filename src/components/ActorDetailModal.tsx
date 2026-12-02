import React, { useState } from 'react';
import { ICCActor, ValidationStatus } from '../models/types';
import { useApp } from '../context/AppContext';
import { ICC_SECTORS } from '../models/constants';
import { toActorICC } from '../models/actorCanonical';
import { ActorForm } from './ActorForm';
import { EcosystemRelationsBlock } from './EcosystemRelationsBlock';
import {
  X,
  MapPin,
  Globe,
  Mail,
  Phone,
  CheckCircle,
  Clock,
  XCircle,
  Edit,
  Trash2,
  ExternalLink,
  Shield,
  AlertTriangle,
  DollarSign,
  Lock,
} from 'lucide-react';
import { ActorEconomicTab } from './ActorEconomicTab';

interface ActorDetailModalProps {
  actor: ICCActor;
  onClose: () => void;
}

export const ActorDetailModal: React.FC<ActorDetailModalProps> = ({ actor, onClose }) => {
  const {
    updateActor,
    deleteActor,
    setValidationStatus,
    infrastructures,
    projectsEvents,
    relationships,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'info' | 'sectors' | 'geo' | 'relations' | 'sources' | 'history' | 'economic'>('info');
  const [isEditing, setIsEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  const sectorInfo = ICC_SECTORS.find((s) => s.name === actor.mainSector);
  const canonicalView = toActorICC(actor, {
    infrastructures,
    projects: projectsEvents,
    relationships,
  });

  // Connected entities
  const linkedInfrastructures = canonicalView.infrastructures;
  const linkedProjects = canonicalView.initiatives_associees;
  const linkedRelationships = canonicalView.relations_partenariats;

  const handleDelete = async () => {
    await deleteActor(actor.id);
    onClose();
  };

  const handleQuickStatusChange = async (status: ValidationStatus) => {
    await setValidationStatus(actor.id, status, `Changement de statut rapide vers "${status}"`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 bg-slate-950/60 flex items-start justify-between gap-4">
          <div className="space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider text-white"
                style={{ backgroundColor: sectorInfo?.color || '#0ea5e9' }}
              >
                {actor.mainSector}
              </span>

              {actor.validationStatus === 'Validé' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  <CheckCircle className="w-3 h-3" /> Validé
                </span>
              )}
              {actor.validationStatus === 'En attente' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  <Clock className="w-3 h-3" /> En attente de validation
                </span>
              )}
              {actor.validationStatus === 'Rejeté' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                  <XCircle className="w-3 h-3" /> Rejeté
                </span>
              )}
              {actor.validationStatus === 'Nouveau' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
                  Nouveau
                </span>
              )}

              {/* Provenance Badge */}
              <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
                {actor.dataProvenance === 'demonstration'
                  ? 'Jeu de démonstration'
                  : actor.dataProvenance === 'verified_field'
                  ? 'Terrain vérifié'
                  : 'Contribution externe'}
              </span>

              {/* Precision Badge */}
              <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-900 text-teal-400 border border-slate-800">
                GPS: {actor.geoPrecision}
              </span>

              <span className="text-[11px] text-slate-500 font-mono">ID: {actor.id}</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-white leading-tight">
              {actor.officialName}
            </h2>
            {actor.alternativeName && (
              <p className="text-sm text-slate-400">Nom usuel : {actor.alternativeName}</p>
            )}
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Validation Quick Bar for Administrators */}
        <div className="bg-slate-850 px-5 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-400">
            <Shield className="w-4 h-4 text-teal-400" />
            <span className="font-semibold text-slate-300">Action de validation :</span>
          </div>

          <div className="flex items-center gap-2">
            {actor.validationStatus !== 'Validé' && (
              <button
                onClick={() => handleQuickStatusChange('Validé')}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium flex items-center gap-1 transition-colors"
              >
                <CheckCircle className="w-3.5 h-3.5" />
                Valider la fiche
              </button>
            )}
            {actor.validationStatus !== 'En attente' && (
              <button
                onClick={() => handleQuickStatusChange('En attente')}
                className="px-3 py-1 bg-amber-600/80 hover:bg-amber-600 text-white rounded font-medium flex items-center gap-1 transition-colors"
              >
                <Clock className="w-3.5 h-3.5" />
                Mettre en attente
              </button>
            )}
            {actor.validationStatus !== 'Rejeté' && (
              <button
                onClick={() => handleQuickStatusChange('Rejeté')}
                className="px-3 py-1 bg-rose-600/80 hover:bg-rose-600 text-white rounded font-medium flex items-center gap-1 transition-colors"
              >
                <XCircle className="w-3.5 h-3.5" />
                Rejeter
              </button>
            )}
            <button
              onClick={() => setIsEditing(!isEditing)}
              className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 rounded font-medium flex items-center gap-1 transition-colors"
            >
              <Edit className="w-3.5 h-3.5" />
              {isEditing ? 'Annuler modification' : 'Modifier'}
            </button>
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="px-2.5 py-1 text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 rounded transition-colors"
              title="Supprimer la fiche"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Delete Confirmation Warning */}
        {showDeleteConfirm && (
          <div className="p-4 bg-rose-950/50 border-b border-rose-500/40 flex items-center justify-between text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Êtes-vous certain de vouloir supprimer définitivement cet acteur ? Cette action est irréversible.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleDelete}
                className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded"
              >
                Confirmer la suppression
              </button>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-3 py-1 bg-slate-800 text-slate-300 rounded"
              >
                Annuler
              </button>
            </div>
          </div>
        )}

        {/* Tabs Bar */}
        <div className="flex border-b border-slate-800 bg-slate-900 px-5 text-xs font-semibold overflow-x-auto">
          <button
            onClick={() => setActiveTab('info')}
            className={`py-3 px-3 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'info'
                ? 'border-teal-400 text-teal-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Organisme & Activité
          </button>
          <button
            onClick={() => setActiveTab('sectors')}
            className={`py-3 px-3 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'sectors'
                ? 'border-teal-400 text-teal-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Secteurs & Modèle
          </button>
          <button
            onClick={() => setActiveTab('geo')}
            className={`py-3 px-3 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'geo'
                ? 'border-teal-400 text-teal-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Géographie ({actor.governorate})
          </button>
          <button
            onClick={() => setActiveTab('relations')}
            className={`py-3 px-3 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'relations'
                ? 'border-teal-400 text-teal-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Écosystème & Relations ({linkedInfrastructures.length + linkedProjects.length + linkedRelationships.length})
          </button>
          <button
            onClick={() => setActiveTab('sources')}
            className={`py-3 px-3 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'sources'
                ? 'border-teal-400 text-teal-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Sources & Traçabilité
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-3 px-3 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'history'
                ? 'border-teal-400 text-teal-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Historique ({actor.history?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('economic')}
            className={`py-3 px-3 border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
              activeTab === 'economic'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-emerald-400/80 hover:text-emerald-300'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Économie & Financements</span>
            <Lock className="w-3 h-3 text-amber-400 ml-0.5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
          {isEditing ? (
            <ActorForm
              mode="edit"
              initialActor={actor}
              saving={saving}
              onCancel={() => setIsEditing(false)}
              onSave={async (patch, meta) => {
                setSaving(true);
                try {
                  await updateActor(actor.id, patch, meta.contributorName, meta.auditNote);
                  setIsEditing(false);
                } finally {
                  setSaving(false);
                }
              }}
            />
          ) : (
            /* View Details */
            <>
              {activeTab === 'info' && (
                <div className="space-y-6">
                  <div>
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                      Description de l'organisme
                    </h4>
                    <p className="text-slate-200 leading-relaxed bg-slate-800/40 p-4 rounded-xl border border-slate-700/60">
                      {actor.description || 'Aucune description détaillée renseignée.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/60 space-y-3">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        Statut & Immatriculation
                      </h4>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Type :</span>
                          <span className="text-slate-200 font-semibold">{actor.organizationType}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Statut juridique :</span>
                          <span className="text-slate-200 font-semibold">{actor.legalStatus}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Matricule fiscal / RNE :</span>
                          <span className="text-teal-300 font-mono font-semibold">
                            {actor.taxRegistrationNumber || 'Non renseigné'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Modèle économique :</span>
                          <span className="text-slate-200 font-semibold">{actor.businessModel || 'Non spécifié'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Source / Quality Score :</span>
                          <span className="text-teal-300 font-mono font-semibold">
                            {canonicalView.source_acquisition} • {canonicalView.quality_score} %
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/60 space-y-3">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        Coordonnées Publiques &amp; Réseaux
                      </h4>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-teal-400 shrink-0" />
                          {actor.website ? (
                            <a
                              href={actor.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-teal-400 hover:underline truncate flex items-center gap-1"
                            >
                              {actor.website} <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-500 italic">Site web non renseigné</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Mail className="w-4 h-4 text-cyan-400 shrink-0" />
                          {actor.publicEmail ? (
                            <a href={`mailto:${actor.publicEmail}`} className="text-slate-200 hover:text-cyan-400">
                              {actor.publicEmail}
                            </a>
                          ) : (
                            <span className="text-slate-500 italic">Email public non renseigné</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                          {actor.publicPhone ? (
                            <span className="text-slate-200">{actor.publicPhone}</span>
                          ) : (
                            <span className="text-slate-500 italic">Téléphone non renseigné</span>
                          )}
                        </div>
                        {actor.postalCode && (
                          <div className="text-[11px] text-slate-300">
                            Code postal : <span className="font-mono text-teal-300">{actor.postalCode}</span>
                          </div>
                        )}
                        {actor.socialLinks &&
                          Object.values(actor.socialLinks).some((v) => Boolean(v?.trim())) && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {Object.entries(actor.socialLinks).map(([net, url]) =>
                                url ? (
                                  <a
                                    key={net}
                                    href={url.startsWith('http') ? url : `https://${url}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-cyan-300 capitalize hover:border-cyan-500"
                                  >
                                    {net}
                                  </a>
                                ) : null
                              )}
                            </div>
                          )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'sectors' && (
                <div className="space-y-6">
                  <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/60 space-y-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Classification Sectorielle
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="text-slate-400 block mb-1">Secteur Principal :</span>
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg font-bold text-white bg-slate-900 border border-slate-700">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sectorInfo?.color }} />
                          {actor.mainSector}
                        </div>
                      </div>
                      {actor.subsector && (
                        <div>
                          <span className="text-slate-400 block mb-1">Sous-secteur / Spécialisation :</span>
                          <span className="text-slate-200 font-semibold">{actor.subsector}</span>
                        </div>
                      )}
                    </div>

                    {actor.secondarySectors && actor.secondarySectors.length > 0 && (
                      <div className="pt-2 border-t border-slate-700/50">
                        <span className="text-slate-400 text-xs block mb-1.5">Secteurs Secondaires :</span>
                        <div className="flex flex-wrap gap-2">
                          {actor.secondarySectors.map((sec) => (
                            <span
                              key={sec}
                              className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-300 font-medium"
                            >
                              {sec}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/60 space-y-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Activités & Métiers</h4>
                    <div className="flex flex-wrap gap-2">
                      {actor.activities && actor.activities.length > 0 ? (
                        actor.activities.map((act, i) => (
                          <span
                            key={i}
                            className="px-3 py-1 bg-teal-950/60 border border-teal-500/30 text-teal-300 rounded-lg text-xs font-medium"
                          >
                            ✓ {act}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-500 italic text-xs">Aucune activité détaillée renseignée.</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'geo' && (
                <div className="space-y-6">
                  <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/60 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        Implantation Territoriale
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-500/20 text-teal-300 border border-teal-500/40">
                        Précision : {actor.geoPrecision}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400">Gouvernorat :</span>
                        <div className="text-base font-bold text-white mt-0.5">{actor.governorate}</div>
                      </div>
                      <div>
                        <span className="text-slate-400">Délégation :</span>
                        <div className="text-base font-bold text-slate-200 mt-0.5">{actor.delegation || '—'}</div>
                      </div>
                      <div>
                        <span className="text-slate-400">Localité / Ville :</span>
                        <div className="text-base font-bold text-slate-200 mt-0.5">{actor.locality || '—'}</div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-700/50 text-xs">
                      <span className="text-slate-400 block mb-1">Adresse postale complète :</span>
                      <span className="text-slate-200">{actor.address || 'Non spécifiée'}</span>
                    </div>
                  </div>

                  <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/60 space-y-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Coordonnées Géographiques (GPS)
                    </h4>
                    {typeof actor.latitude === 'number' && typeof actor.longitude === 'number' ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="font-mono text-emerald-400 bg-slate-900 px-3 py-2 rounded-lg border border-slate-700">
                          Lat: {actor.latitude} | Long: {actor.longitude}
                        </div>
                        <a
                          href={`https://www.google.com/maps?q=${actor.latitude},${actor.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-teal-600/30 hover:bg-teal-600/50 text-teal-300 rounded-lg font-medium inline-flex items-center gap-1.5 transition-colors self-start"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          Ouvrir sur carte
                        </a>
                      </div>
                    ) : (
                      <div className="p-3 bg-amber-950/40 border border-amber-500/40 rounded-lg text-amber-200 text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>
                          Coordonnées GPS exactes absentes. Seul le rattachement au gouvernorat de {actor.governorate} est certifié.
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Connected Ecosystem & Relationships — Bloc actif & éditable en consultation */}
              {activeTab === 'relations' && (
                <EcosystemRelationsBlock
                  currentActorId={actor.id}
                  currentActorName={actor.officialName}
                  defaultGovernorate={actor.governorate}
                  defaultSector={actor.mainSector}
                  defaultOpen={true}
                  value={{
                    infrastructures: canonicalView.infrastructures,
                    initiatives_associees: canonicalView.initiatives_associees,
                    relations_partenariats: canonicalView.relations_partenariats,
                  }}
                  onChange={(nextEco) => {
                    updateActor(
                      actor.id,
                      {
                        managedInfrastructures: nextEco.infrastructures,
                        linkedInitiatives: nextEco.initiatives_associees,
                        linkedPartnerships: nextEco.relations_partenariats,
                      },
                      'Administrateur',
                      'Mise à jour directe du bloc Écosystème & Relations'
                    );
                  }}
                />
              )}

              {activeTab === 'sources' && (
                <div className="space-y-4">
                  <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/60 space-y-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Traçabilité & Preuves de Source
                    </h4>
                    <div className="space-y-2 text-xs">
                      <div>
                        <span className="text-slate-400 block mb-1">URL de référence web :</span>
                        {actor.sourceUrl ? (
                          <a
                            href={actor.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-cyan-400 hover:underline break-all"
                          >
                            {actor.sourceUrl}
                          </a>
                        ) : (
                          <span className="text-slate-500 italic">Aucune URL fournie</span>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-700/60">
                        <span className="text-slate-400 block mb-1">Référence documentaire / JORT :</span>
                        <p className="text-slate-200">
                          {actor.sourceReference || 'Aucune référence documentaire officielle saisie.'}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        <div>
                          <span className="text-slate-400">Méthode d'acquisition :</span>
                          <div className="text-slate-200 font-mono font-medium">{actor.acquisitionMethod}</div>
                        </div>
                        <div>
                          <span className="text-slate-400">Statut de vérification source :</span>
                          <div className="text-emerald-400 font-bold">
                            {actor.isSourceVerified ? '✓ Source corroborée' : '⚠️ Non corroborée'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'history' && (
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Journal d'Audit & Modifications
                  </h4>
                  {actor.history && actor.history.length > 0 ? (
                    <div className="space-y-2.5">
                      {actor.history.map((entry) => (
                        <div
                          key={entry.id}
                          className="p-3 bg-slate-800/60 rounded-xl border border-slate-700/60 flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-white">{entry.author}</span>
                              <span className="text-[11px] text-slate-400">
                                {new Date(entry.timestamp).toLocaleString('fr-FR')}
                              </span>
                            </div>
                            <p className="text-slate-300">{entry.details}</p>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-900 text-teal-400 border border-slate-800 shrink-0">
                            {entry.action}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-400 text-xs italic">Aucune modification enregistrée.</p>
                  )}
                </div>
              )}

              {activeTab === 'economic' && (
                <ActorEconomicTab actor={actor} />
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <span>Observatoire ICC Tunisie — Référentiel National Consolidé</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-medium transition-colors"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
