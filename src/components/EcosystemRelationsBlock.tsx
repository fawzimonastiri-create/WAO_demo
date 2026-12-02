import React, { useMemo, useState } from 'react';
import {
  ActorPartnershipItem,
  Governorate,
  ICCSector,
  InitiativeRole,
  InitiativeTypology,
  LinkedInitiativeItem,
  ManagedInfrastructureItem,
  ManagedSpaceType,
  PartnershipLinkType,
  ProjectEvent,
} from '../models/types';
import {
  CANONICAL_INITIATIVE_ROLES,
  CANONICAL_MANAGED_SPACE_TYPES,
  CANONICAL_PARTNERSHIP_TYPES,
} from '../models/actorCanonical';
import { GOVERNORATES, INITIATIVE_TYPES } from '../models/constants';
import { useApp } from '../context/AppContext';
import {
  Building2,
  Calendar,
  ChevronDown,
  ChevronUp,
  Network,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';

export interface EcosystemRelationsValue {
  infrastructures: ManagedInfrastructureItem[];
  initiatives_associees: LinkedInitiativeItem[];
  relations_partenariats: ActorPartnershipItem[];
}

interface EcosystemRelationsBlockProps {
  currentActorId?: string;
  currentActorName?: string;
  defaultGovernorate?: Governorate;
  defaultSector?: ICCSector;
  value: EcosystemRelationsValue;
  onChange?: (next: EcosystemRelationsValue) => void;
  readOnly?: boolean;
  compact?: boolean;
  defaultOpen?: boolean;
}

export const EcosystemRelationsBlock: React.FC<EcosystemRelationsBlockProps> = ({
  currentActorId,
  currentActorName,
  defaultGovernorate = 'Tunis',
  defaultSector = 'Arts visuels & Plastiques',
  value,
  onChange,
  readOnly = false,
  compact = false,
  defaultOpen = true,
}) => {
  const { actors, projectsEvents, createProjectEvent } = useApp();
  const [isOpen, setIsOpen] = useState(defaultOpen);

  // 3.1 Infrastructures draft
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceType, setNewSpaceType] = useState<ManagedSpaceType>('Salle de spectacle');
  const [newSpaceCapacity, setNewSpaceCapacity] = useState('');
  const [newSpaceAddress, setNewSpaceAddress] = useState('');

  // 3.2 Initiatives search & inline quick creator
  const [initiativeQuery, setInitiativeQuery] = useState('');
  const [selectedInitRole, setSelectedInitRole] = useState<InitiativeRole>('Organisateur principal');
  const [showInitDropdown, setShowInitDropdown] = useState(false);
  const [showQuickInitModal, setShowQuickInitModal] = useState(false);
  const [quickInitTitle, setQuickInitTitle] = useState('');
  const [quickInitType, setQuickInitType] = useState<InitiativeTypology>('Festival');
  const [quickInitGov, setQuickInitGov] = useState<Governorate>(defaultGovernorate);
  const [quickInitRole, setQuickInitRole] = useState<InitiativeRole>('Organisateur principal');
  const [creatingInit, setCreatingInit] = useState(false);

  // 3.3 Actor Partnerships search
  const [partnerQuery, setPartnerQuery] = useState('');
  const [selectedPartnerType, setSelectedPartnerType] =
    useState<PartnershipLinkType>('Partenariat institutionnel');
  const [partnerDesc, setPartnerDesc] = useState('');
  const [showPartnerDropdown, setShowPartnerDropdown] = useState(false);

  const totalCount =
    value.infrastructures.length +
    value.initiatives_associees.length +
    value.relations_partenariats.length;

  const matchingInitiatives = useMemo(() => {
    const linkedIds = new Set(value.initiatives_associees.map((i) => i.initiative_id));
    const q = initiativeQuery.trim().toLowerCase();
    return projectsEvents
      .filter((p) => !linkedIds.has(p.id))
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.eventType.toLowerCase().includes(q) ||
          (p.organizerName && p.organizerName.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [projectsEvents, initiativeQuery, value.initiatives_associees]);

  const matchingActors = useMemo(() => {
    const linkedIds = new Set(value.relations_partenariats.map((r) => r.target_actor_id));
    const q = partnerQuery.trim().toLowerCase();
    return actors
      .filter((a) => a.id !== currentActorId && !linkedIds.has(a.id))
      .filter(
        (a) =>
          !q ||
          a.officialName.toLowerCase().includes(q) ||
          (a.alternativeName && a.alternativeName.toLowerCase().includes(q)) ||
          a.governorate.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [actors, currentActorId, partnerQuery, value.relations_partenariats]);

  const updateValue = (patch: Partial<EcosystemRelationsValue>) => {
    if (!onChange || readOnly) return;
    onChange({
      ...value,
      ...patch,
    });
  };

  // --- 3.1 Handlers ---
  const handleAddInfrastructure = () => {
    if (!newSpaceName.trim()) return;
    const capNum = newSpaceCapacity.trim() ? parseInt(newSpaceCapacity, 10) : undefined;
    const nextItem: ManagedInfrastructureItem = {
      id: `space-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nom_lieu: newSpaceName.trim(),
      type_espace: newSpaceType,
      capacite_accueil: Number.isFinite(capNum) ? capNum : undefined,
      adresse_specifique: newSpaceAddress.trim() || undefined,
    };
    updateValue({ infrastructures: [...value.infrastructures, nextItem] });
    setNewSpaceName('');
    setNewSpaceCapacity('');
    setNewSpaceAddress('');
  };

  const handleRemoveInfrastructure = (id: string) => {
    updateValue({
      infrastructures: value.infrastructures.filter((i) => i.id !== id),
    });
  };

  // --- 3.2 Handlers ---
  const handleAttachInitiative = (proj: ProjectEvent, role: InitiativeRole = selectedInitRole) => {
    if (value.initiatives_associees.some((i) => i.initiative_id === proj.id)) return;
    updateValue({
      initiatives_associees: [
        ...value.initiatives_associees,
        {
          initiative_id: proj.id,
          initiative_title: proj.title,
          role,
        },
      ],
    });
    setInitiativeQuery('');
    setShowInitDropdown(false);
  };

  const handleChangeInitiativeRole = (initId: string, role: InitiativeRole) => {
    updateValue({
      initiatives_associees: value.initiatives_associees.map((i) =>
        i.initiative_id === initId ? { ...i, role } : i
      ),
    });
  };

  const handleRemoveInitiative = (initId: string) => {
    updateValue({
      initiatives_associees: value.initiatives_associees.filter((i) => i.initiative_id !== initId),
    });
  };

  const handleCreateAndAttachInitiative = async () => {
    if (!quickInitTitle.trim()) return;
    setCreatingInit(true);
    try {
      const govMeta = GOVERNORATES.find((g) => g.name === quickInitGov) || GOVERNORATES[0];
      const newInitiative: ProjectEvent = {
        id: `init-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: quickInitTitle.trim(),
        eventType: quickInitType,
        organizerActorId: currentActorId,
        organizerName: currentActorName?.trim() || 'Acteur ICC en cours de création',
        sectors: [defaultSector],
        governorates: [quickInitGov],
        governorate: quickInitGov,
        latitude: govMeta.centroidLat,
        longitude: govMeta.centroidLng,
        geoPrecision: 'governorate_centroid',
        periodicity: 'Annuel',
        status: 'En préparation',
        validationStatus: 'En attente',
        description: `Initiative rattachée depuis le bloc Écosystème & Relations (${quickInitRole}).`,
        history: [
          {
            id: `hp-${Date.now()}`,
            timestamp: new Date().toISOString(),
            action: 'creation',
            author: 'Éditeur Unifié ActorForm',
            details: 'Création rapide et rattachement direct à une Fiche Acteur ICC',
          },
        ],
      };
      await createProjectEvent(newInitiative);
      handleAttachInitiative(newInitiative, quickInitRole);
      setQuickInitTitle('');
      setShowQuickInitModal(false);
    } finally {
      setCreatingInit(false);
    }
  };

  // --- 3.3 Handlers ---
  const handleAttachPartner = (partnerId: string, partnerName: string) => {
    if (value.relations_partenariats.some((r) => r.target_actor_id === partnerId)) return;
    updateValue({
      relations_partenariats: [
        ...value.relations_partenariats,
        {
          target_actor_id: partnerId,
          target_actor_name: partnerName,
          type_lien: selectedPartnerType,
          description: partnerDesc.trim() || undefined,
        },
      ],
    });
    setPartnerQuery('');
    setPartnerDesc('');
    setShowPartnerDropdown(false);
  };

  const handleChangePartnerType = (targetId: string, typeLien: PartnershipLinkType) => {
    updateValue({
      relations_partenariats: value.relations_partenariats.map((r) =>
        r.target_actor_id === targetId ? { ...r, type_lien: typeLien } : r
      ),
    });
  };

  const handleRemovePartner = (targetId: string) => {
    updateValue({
      relations_partenariats: value.relations_partenariats.filter(
        (r) => r.target_actor_id !== targetId
      ),
    });
  };

  return (
    <div
      data-testid="ecosystem-relations-block"
      className={`rounded-2xl border border-slate-700/80 bg-slate-900/75 overflow-hidden ${
        compact ? 'text-xs' : 'text-sm'
      }`}
    >
      {/* Collapsible Header */}
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="w-full px-4 py-3 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between gap-2 text-left hover:bg-slate-900 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-teal-400 shrink-0" />
          <span className="font-bold text-white text-xs uppercase tracking-wider">
            Écosystème &amp; Relations
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/20 text-teal-300 border border-teal-500/30">
            {totalCount} lien{totalCount > 1 ? 's' : ''}
          </span>
          {!readOnly && (
            <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              Actif &amp; Éditable
            </span>
          )}
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-slate-400" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400" />
        )}
      </button>

      {isOpen && (
        <div className={compact ? 'p-3 space-y-4' : 'p-5 space-y-5'}>
          {/* 3.1 Infrastructures & Lieux Gérés */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-teal-400" />
                Infrastructures &amp; Lieux Gérés ({value.infrastructures.length})
              </h4>
            </div>

            {value.infrastructures.length > 0 ? (
              <div className="space-y-2">
                {value.infrastructures.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-white">{item.nom_lieu}</div>
                      <div className="text-[11px] text-slate-400">
                        <span className="text-teal-300 font-medium">{item.type_espace}</span>
                        {item.capacite_accueil ? ` • Jauge : ${item.capacite_accueil} places` : ''}
                        {item.adresse_specifique ? ` • ${item.adresse_specifique}` : ''}
                      </div>
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleRemoveInfrastructure(item.id)}
                        aria-label={`Supprimer ${item.nom_lieu}`}
                        className="text-rose-400 hover:text-rose-300 p-1 rounded hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 italic">
                Aucun lieu physique ou équipement culturel renseigné.
              </p>
            )}

            {!readOnly && (
              <div className="pt-2 border-t border-slate-800/80 space-y-2">
                <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-4'}`}>
                  <input
                    type="text"
                    placeholder="Nom du lieu (ex: Salle Le Rio)"
                    value={newSpaceName}
                    onChange={(e) => setNewSpaceName(e.target.value)}
                    className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                  <select
                    aria-label="Type d'espace géré"
                    value={newSpaceType}
                    onChange={(e) => setNewSpaceType(e.target.value as ManagedSpaceType)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    {CANONICAL_MANAGED_SPACE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    placeholder="Jauge (places)"
                    value={newSpaceCapacity}
                    onChange={(e) => setNewSpaceCapacity(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Adresse spécifique (si différente du siège)"
                    value={newSpaceAddress}
                    onChange={(e) => setNewSpaceAddress(e.target.value)}
                    className="flex-1 min-w-[180px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddInfrastructure}
                    disabled={!newSpaceName.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter lieu
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3.2 Projets, Événements & Festivals Associés */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                Projets, Événements &amp; Festivals Associés ({value.initiatives_associees.length})
              </h4>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setShowQuickInitModal((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-[11px] font-bold cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  + Créer et rattacher une Initiative
                </button>
              )}
            </div>

            {value.initiatives_associees.length > 0 ? (
              <div className="space-y-2">
                {value.initiatives_associees.map((item) => (
                  <div
                    key={item.initiative_id}
                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{item.initiative_title}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        ID: {item.initiative_id}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {readOnly ? (
                        <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 text-[11px]">
                          {item.role}
                        </span>
                      ) : (
                        <>
                          <select
                            aria-label={`Rôle dans ${item.initiative_title}`}
                            value={item.role}
                            onChange={(e) =>
                              handleChangeInitiativeRole(
                                item.initiative_id,
                                e.target.value as InitiativeRole
                              )
                            }
                            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[11px] text-cyan-200"
                          >
                            {CANONICAL_INITIATIVE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRemoveInitiative(item.initiative_id)}
                            aria-label={`Détacher ${item.initiative_title}`}
                            className="text-rose-400 hover:text-rose-300 p-1 rounded hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 italic">
                Aucune Initiative Culturelle associée pour le moment.
              </p>
            )}

            {!readOnly && showQuickInitModal && (
              <div className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/40 space-y-2.5">
                <div className="text-[11px] font-bold text-cyan-200">
                  Nouvelle Fiche Initiative Culturelle (création et rattachement direct)
                </div>
                <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                  <input
                    type="text"
                    placeholder="Nom de l'initiative / festival *"
                    value={quickInitTitle}
                    onChange={(e) => setQuickInitTitle(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <select
                    value={quickInitType}
                    onChange={(e) => setQuickInitType(e.target.value as InitiativeTypology)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    {INITIATIVE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    value={quickInitRole}
                    onChange={(e) => setQuickInitRole(e.target.value as InitiativeRole)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    {CANONICAL_INITIATIVE_ROLES.map((r) => (
                      <option key={r} value={r}>
                        Rôle : {r}
                      </option>
                    ))}
                  </select>
                  <select
                    value={quickInitGov}
                    onChange={(e) => setQuickInitGov(e.target.value as Governorate)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    {GOVERNORATES.map((g) => (
                      <option key={g.name} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuickInitModal(false)}
                    className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 text-xs cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateAndAttachInitiative}
                    disabled={creatingInit || !quickInitTitle.trim()}
                    className="px-3 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {creatingInit ? 'Création...' : 'Créer & Rattacher'}
                  </button>
                </div>
              </div>
            )}

            {!readOnly && (
              <div className="pt-2 border-t border-slate-800/80 space-y-2 relative">
                <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'}`}>
                  <div className="sm:col-span-2 relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      placeholder="Auto-complétion : lier un événement / festival existant..."
                      value={initiativeQuery}
                      onFocus={() => setShowInitDropdown(true)}
                      onBlur={() => setTimeout(() => setShowInitDropdown(false), 180)}
                      onChange={(e) => {
                        setInitiativeQuery(e.target.value);
                        setShowInitDropdown(true);
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
                    />
                    {showInitDropdown && matchingInitiatives.length > 0 && (
                      <div className="absolute z-30 left-0 right-0 mt-1 max-h-44 overflow-y-auto bg-slate-900 border border-slate-700 rounded-xl shadow-2xl divide-y divide-slate-800">
                        {matchingInitiatives.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleAttachInitiative(p);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-800 text-xs flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-semibold text-white truncate">{p.title}</span>
                            <span className="text-[10px] text-cyan-300 shrink-0 ml-2">
                              {p.eventType}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <select
                    aria-label="Rôle par défaut pour l'initiative"
                    value={selectedInitRole}
                    onChange={(e) => setSelectedInitRole(e.target.value as InitiativeRole)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    {CANONICAL_INITIATIVE_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 3.3 Relations & Partenariats */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-3">
            <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Network className="w-3.5 h-3.5 text-purple-400" />
              Relations &amp; Partenariats ({value.relations_partenariats.length})
            </h4>

            {value.relations_partenariats.length > 0 ? (
              <div className="space-y-2">
                {value.relations_partenariats.map((rel) => (
                  <div
                    key={rel.target_actor_id}
                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{rel.target_actor_name}</div>
                      {rel.description && (
                        <div className="text-[11px] text-slate-400">{rel.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {readOnly ? (
                        <span className="px-2 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800 text-[11px]">
                          {rel.type_lien}
                        </span>
                      ) : (
                        <>
                          <select
                            aria-label={`Typologie lien avec ${rel.target_actor_name}`}
                            value={rel.type_lien}
                            onChange={(e) =>
                              handleChangePartnerType(
                                rel.target_actor_id,
                                e.target.value as PartnershipLinkType
                              )
                            }
                            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[11px] text-purple-200"
                          >
                            {CANONICAL_PARTNERSHIP_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRemovePartner(rel.target_actor_id)}
                            aria-label={`Supprimer partenariat ${rel.target_actor_name}`}
                            className="text-rose-400 hover:text-rose-300 p-1 rounded hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 italic">
                Aucune alliance ou partenariat inter-acteurs déclaré.
              </p>
            )}

            {!readOnly && (
              <div className="pt-2 border-t border-slate-800/80 space-y-2 relative">
                <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'}`}>
                  <div className="sm:col-span-2 relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      placeholder="Rechercher un acteur ICC partenaire..."
                      value={partnerQuery}
                      onFocus={() => setShowPartnerDropdown(true)}
                      onBlur={() => setTimeout(() => setShowPartnerDropdown(false), 180)}
                      onChange={(e) => {
                        setPartnerQuery(e.target.value);
                        setShowPartnerDropdown(true);
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                    {showPartnerDropdown && matchingActors.length > 0 && (
                      <div className="absolute z-30 left-0 right-0 mt-1 max-h-44 overflow-y-auto bg-slate-900 border border-slate-700 rounded-xl shadow-2xl divide-y divide-slate-800">
                        {matchingActors.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleAttachPartner(a.id, a.officialName);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-800 text-xs flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-semibold text-white truncate">
                              {a.officialName}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0 ml-2">
                              {a.governorate}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <select
                    aria-label="Typologie du lien partenarial"
                    value={selectedPartnerType}
                    onChange={(e) =>
                      setSelectedPartnerType(e.target.value as PartnershipLinkType)
                    }
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    {CANONICAL_PARTNERSHIP_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Précision sur le partenariat (optionnel : programme, convention...)"
                  value={partnerDesc}
                  onChange={(e) => setPartnerDesc(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
