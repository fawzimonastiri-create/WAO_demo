import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { ICCActor, Governorate, ICCSector, OrganizationType, ValidationStatus } from '../models/types';
import { ICC_SECTORS, GOVERNORATES, ORGANIZATION_TYPES } from '../models/constants';
import { exportActorsToCSV, exportActorsToExcel } from '../utils/exportUtils';
import {
  Search,
  Filter,
  Plus,
  Download,
  FileSpreadsheet,
  FileText,
  Eye,
  Trash2,
  CheckCircle,
  Clock,
  XCircle,
  ArrowUpDown,
  Building2,
  MapPin,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';

export const ActorsPage: React.FC = () => {
  const { filteredActors, deleteActor, setValidationStatus, setSelectedActorForDetail, setActiveTab } = useApp();

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [governorateFilter, setGovernorateFilter] = useState<string>('all');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [orgTypeFilter, setOrgTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [confidenceFilter, setConfidenceFilter] = useState<string>('all');

  // Sorting
  const [sortField, setSortField] = useState<'officialName' | 'governorate' | 'mainSector' | 'lastVerificationDate' | 'validationStatus'>('officialName');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Delete modal state
  const [actorToDelete, setActorToDelete] = useState<ICCActor | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  // Filtered & Sorted actors
  const processedActors = useMemo(() => {
    let result = [...filteredActors];

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (a) =>
          a.officialName.toLowerCase().includes(q) ||
          (a.alternativeName && a.alternativeName.toLowerCase().includes(q)) ||
          a.mainSector.toLowerCase().includes(q) ||
          a.governorate.toLowerCase().includes(q) ||
          (a.description && a.description.toLowerCase().includes(q)) ||
          (a.activities && a.activities.some((act) => act.toLowerCase().includes(q))) ||
          (a.tags && a.tags.some((tag) => tag.toLowerCase().includes(q)))
      );
    }

    // Governorate
    if (governorateFilter !== 'all') {
      result = result.filter((a) => a.governorate === governorateFilter);
    }

    // Sector
    if (sectorFilter !== 'all') {
      result = result.filter((a) => a.mainSector === sectorFilter);
    }

    // Org Type
    if (orgTypeFilter !== 'all') {
      result = result.filter((a) => a.organizationType === orgTypeFilter);
    }

    // Status
    if (statusFilter !== 'all') {
      result = result.filter((a) => a.validationStatus === statusFilter);
    }

    // Confidence
    if (confidenceFilter !== 'all') {
      result = result.filter((a) => a.confidenceLevel === confidenceFilter);
    }

    // Sorting
    result.sort((a, b) => {
      let valA = a[sortField] || '';
      let valB = b[sortField] || '';
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [
    filteredActors,
    searchQuery,
    governorateFilter,
    sectorFilter,
    orgTypeFilter,
    statusFilter,
    confidenceFilter,
    sortField,
    sortOrder,
  ]);

  const totalPages = Math.ceil(processedActors.length / pageSize) || 1;
  const currentActors = processedActors.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const handleConfirmDelete = async () => {
    if (actorToDelete) {
      await deleteActor(actorToDelete.id);
      setActorToDelete(null);
    }
  };

  const handleExportCSV = () => {
    exportActorsToCSV(processedActors, `acteurs_icc_tunisie_${new Date().toISOString().substring(0, 10)}.csv`);
  };

  const handleExportExcel = () => {
    exportActorsToExcel(processedActors, `acteurs_icc_tunisie_${new Date().toISOString().substring(0, 10)}.xlsx`);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <Building2 className="w-6 h-6 text-teal-400" />
            Répertoire des Acteurs ICC
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Gestion, consultation et homologation des organismes créatifs de Tunisie ({processedActors.length} affichés).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-4 h-4 text-slate-400" />
            CSV
          </button>
          <button
            onClick={handleExportExcel}
            className="px-3 py-2 bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-600/40 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Excel (.xlsx)
          </button>
          <button
            onClick={() => setActiveTab('collect')}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-md"
          >
            <Plus className="w-4 h-4" />
            Nouvel Acteur
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Search */}
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Rechercher par nom, mot-clé, tag..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-teal-500"
            />
          </div>

          {/* Governorate */}
          <div>
            <select
              value={governorateFilter}
              onChange={(e) => {
                setGovernorateFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-teal-500"
            >
              <option value="all">Tous gouvernorats (24)</option>
              {GOVERNORATES.map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {/* Sector */}
          <div>
            <select
              value={sectorFilter}
              onChange={(e) => {
                setSectorFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-teal-500 truncate"
            >
              <option value="all">Tous secteurs ICC (10)</option>
              {ICC_SECTORS.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Org Type */}
          <div>
            <select
              value={orgTypeFilter}
              onChange={(e) => {
                setOrgTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-teal-500 truncate"
            >
              <option value="all">Toutes organisations</option>
              {ORGANIZATION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {/* Validation Status */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-teal-500"
            >
              <option value="all">Tous statuts</option>
              <option value="Validé">Validé</option>
              <option value="En attente">En attente</option>
              <option value="Nouveau">Nouveau</option>
              <option value="Rejeté">Rejeté</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-900/90 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-700">
              <tr>
                <th
                  onClick={() => toggleSort('officialName')}
                  className="py-3 px-4 cursor-pointer hover:text-white"
                >
                  <div className="flex items-center gap-1.5">
                    Acteur & Dénomination
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('mainSector')}
                  className="py-3 px-4 cursor-pointer hover:text-white"
                >
                  <div className="flex items-center gap-1.5">
                    Secteur ICC
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('governorate')}
                  className="py-3 px-4 cursor-pointer hover:text-white"
                >
                  <div className="flex items-center gap-1.5">
                    Gouvernorat
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-4">Contact & Web</th>
                <th
                  onClick={() => toggleSort('validationStatus')}
                  className="py-3 px-4 cursor-pointer hover:text-white"
                >
                  <div className="flex items-center gap-1.5">
                    Statut
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('lastVerificationDate')}
                  className="py-3 px-4 cursor-pointer hover:text-white"
                >
                  <div className="flex items-center gap-1.5">
                    Vérification
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {currentActors.length > 0 ? (
                currentActors.map((actor) => {
                  const sector = ICC_SECTORS.find((s) => s.name === actor.mainSector);
                  return (
                    <tr
                      key={actor.id}
                      className="hover:bg-slate-700/40 transition-colors cursor-pointer group"
                      onClick={() => setSelectedActorForDetail(actor)}
                    >
                      {/* Name & Org */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-sm group-hover:text-teal-300 transition-colors">
                            {actor.officialName}
                          </span>
                          {actor.isDemoData ? (
                            <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-indigo-900/40 text-indigo-300 border border-indigo-700/40">
                              Démo
                            </span>
                          ) : (
                            <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-teal-900/40 text-teal-300 border border-teal-700/40">
                              Contribué
                            </span>
                          )}
                        </div>
                        {actor.alternativeName && (
                          <div className="text-[11px] text-slate-400">{actor.alternativeName}</div>
                        )}
                        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                          <span>{actor.organizationType}</span>
                          {actor.taxRegistrationNumber && (
                            <span className="text-[10px] text-teal-400 font-mono">
                              MF: {actor.taxRegistrationNumber}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Sector */}
                      <td className="py-3.5 px-4">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold text-white max-w-[200px] truncate"
                          style={{ backgroundColor: sector?.color || '#0d9488' }}
                        >
                          {actor.mainSector.split(',')[0]}
                        </span>
                        {actor.subsector && (
                          <div className="text-[11px] text-slate-400 mt-1 truncate max-w-[180px]">
                            {actor.subsector}
                          </div>
                        )}
                      </td>

                      {/* Governorate & Precision */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-200 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-teal-400 shrink-0" />
                          {actor.governorate}
                        </div>
                        {actor.delegation && (
                          <div className="text-[11px] text-slate-400">{actor.delegation}</div>
                        )}
                        <div className="mt-0.5">
                          {actor.geoPrecision === 'exact_address' && (
                            <span className="text-[10px] text-emerald-400 font-medium">GPS Précis</span>
                          )}
                          {actor.geoPrecision === 'approximate_locality' && (
                            <span className="text-[10px] text-sky-400 font-medium">Localité Approx.</span>
                          )}
                          {actor.geoPrecision === 'governorate_centroid' && (
                            <span className="text-[10px] text-indigo-400 font-medium">Chef-lieu</span>
                          )}
                          {(!actor.geoPrecision || actor.geoPrecision === 'unknown') && (
                            <span className="text-[10px] text-slate-500 font-medium">Non géolocalisé</span>
                          )}
                        </div>
                      </td>

                      {/* Contact & Web */}
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        <div className="space-y-0.5">
                          {actor.website && (
                            <a
                              href={actor.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-teal-400 hover:underline flex items-center gap-1 text-[11px] truncate max-w-[160px]"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              {actor.website.replace(/^https?:\/\//, '')}
                            </a>
                          )}
                          {actor.publicEmail && (
                            <div className="text-[11px] text-slate-300 truncate max-w-[160px]">
                              {actor.publicEmail}
                            </div>
                          )}
                          {actor.publicPhone && (
                            <div className="text-[11px] text-slate-400">{actor.publicPhone}</div>
                          )}
                        </div>
                      </td>

                      {/* Validation Status */}
                      <td className="py-3.5 px-4">
                        {actor.validationStatus === 'Validé' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            <CheckCircle className="w-3 h-3" /> Validé
                          </span>
                        )}
                        {actor.validationStatus === 'En attente' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            <Clock className="w-3 h-3" /> En attente
                          </span>
                        )}
                        {actor.validationStatus === 'Rejeté' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                            <XCircle className="w-3 h-3" /> Rejeté
                          </span>
                        )}
                        {actor.validationStatus === 'Nouveau' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
                            Nouveau
                          </span>
                        )}
                      </td>

                      {/* Verification Date */}
                      <td className="py-3.5 px-4 text-[11px] text-slate-400">
                        {actor.lastVerificationDate
                          ? new Date(actor.lastVerificationDate).toLocaleDateString('fr-FR')
                          : '—'}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedActorForDetail(actor)}
                            className="p-1.5 rounded-lg text-slate-300 hover:text-teal-300 hover:bg-slate-700 transition-colors"
                            title="Consulter le profil"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setActorToDelete(actor)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 transition-colors"
                            title="Supprimer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-500" />
                    Aucun acteur ne correspond aux critères de recherche.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-4 bg-slate-900/60 border-t border-slate-700/60 flex items-center justify-between text-xs text-slate-400">
          <div>
            Affichage de <span className="font-bold text-white">{currentActors.length}</span> sur{' '}
            <span className="font-bold text-white">{processedActors.length}</span> acteurs
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 rounded bg-slate-800 disabled:opacity-40 hover:bg-slate-700 text-white font-medium"
            >
              Précédent
            </button>
            <span className="px-2">
              Page {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 rounded bg-slate-800 disabled:opacity-40 hover:bg-slate-700 text-white font-medium"
            >
              Suivant
            </button>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {actorToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertCircle className="w-6 h-6" />
              <h3 className="text-lg font-bold text-white">Confirmer la suppression</h3>
            </div>
            <p className="text-xs text-slate-300">
              Êtes-vous sûr de vouloir supprimer l'acteur{' '}
              <strong className="text-white">{actorToDelete.officialName}</strong> ?
              Cette action retirera définitivement cette fiche de la base de données.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setActorToDelete(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold"
              >
                Annuler
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold"
              >
                Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
