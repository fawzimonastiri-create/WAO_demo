import React from 'react';
import { EvidenceStatus, RelationEvidenceStatus } from '../../models/valueChainTypes';

const EVIDENCE_STYLES: Record<EvidenceStatus, string> = {
  'Fait documenté': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  "Déclaration d'acteur": 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  'Interprétation analytique': 'bg-violet-500/15 text-violet-300 border-violet-500/40',
  'Hypothèse à vérifier': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  'Information absente': 'bg-slate-800 text-slate-400 border-slate-700',
};

const RELATION_STYLES: Record<RelationEvidenceStatus, string> = {
  Documentée: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'Déclarée par un acteur': 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  "Déduite de l'analyse": 'bg-violet-500/15 text-violet-300 border-violet-500/40',
  'Hypothétique ou à vérifier': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
};

export const EvidenceBadge: React.FC<{ status: EvidenceStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${
      EVIDENCE_STYLES[status] || EVIDENCE_STYLES['Hypothèse à vérifier']
    }`}
  >
    {status}
  </span>
);

export const RelationEvidenceBadge: React.FC<{ status: RelationEvidenceStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${
      RELATION_STYLES[status] || RELATION_STYLES['Hypothétique ou à vérifier']
    }`}
  >
    {status}
  </span>
);
