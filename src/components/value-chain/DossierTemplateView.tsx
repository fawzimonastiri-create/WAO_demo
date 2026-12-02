import React, { useMemo, useState } from 'react';
import {
  QualifiedEntry,
  ValueChainDossier,
} from '../../models/valueChainTypes';
import { FinancialAggregateRow } from '../../services/valueChainAgentService';
import { EvidenceBadge, RelationEvidenceBadge } from './EvidenceBadge';
import { EChartWrapper } from '../EChartWrapper';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Compass,
  DollarSign,
  FileWarning,
  GitBranch,
  Layers,
  Network,
  Sparkles,
  Target,
} from 'lucide-react';

interface DossierTemplateViewProps {
  dossier: ValueChainDossier;
  financialAggregates: FinancialAggregateRow[];
}

const PARTS = [
  { id: 1, label: '1. Cadrage' },
  { id: 2, label: '2. Chaîne de valeur' },
  { id: 3, label: '3. Acteurs' },
  { id: 4, label: '4. Interactions & Réseau' },
  { id: 5, label: '5. Flux financiers' },
  { id: 6, label: '6. Synergies' },
  { id: 7, label: '7. Diagnostic' },
  { id: 8, label: '8. Modèles & Recos' },
  { id: 9, label: '9. Synthèse finale' },
  { id: 10, label: 'Sources & Alertes' },
] as const;

const QualifiedBlock: React.FC<{ label: string; entry: QualifiedEntry<string> }> = ({ label, entry }) => (
  <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-bold text-slate-300">{label}</span>
      <EvidenceBadge status={entry.status} />
    </div>
    <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
      {entry.value.trim() ? entry.value : <span className="text-slate-500 italic">Information absente</span>}
    </p>
    {entry.sources.length > 0 && (
      <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
        Sources : {entry.sources.join(' · ')}
      </div>
    )}
  </div>
);

const QualifiedListBlock: React.FC<{ label: string; entry: QualifiedEntry<string[]> }> = ({ label, entry }) => (
  <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-bold text-slate-300">{label}</span>
      <EvidenceBadge status={entry.status} />
    </div>
    {entry.value.length > 0 ? (
      <ul className="list-disc list-inside text-xs text-slate-200 space-y-0.5">
        {entry.value.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    ) : (
      <p className="text-xs text-slate-500 italic">Information absente</p>
    )}
    {entry.sources.length > 0 && (
      <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
        Sources : {entry.sources.join(' · ')}
      </div>
    )}
  </div>
);

export const DossierTemplateView: React.FC<DossierTemplateViewProps> = ({
  dossier,
  financialAggregates,
}) => {
  const [activePart, setActivePart] = useState<number>(1);

  // Partie 4.4 : Représentation du réseau strictement à partir des relations enregistrées
  const networkChartOption = useMemo(() => {
    const relations = dossier.partie4.matriceInteractions;
    if (relations.length === 0) return null;

    const nodeNames = new Set<string>();
    relations.forEach((r) => {
      nodeNames.add(r.acteurEmetteur);
      nodeNames.add(r.acteurDestinataire);
    });

    const colorByType: Record<string, string> = {
      Financement: '#10b981',
      Commerciale: '#06b6d4',
      Partenariat: '#8b5cf6',
      Production: '#f59e0b',
      Distribution: '#3b82f6',
      Institutionnelle: '#ec4899',
    };

    const nodes = Array.from(nodeNames).map((name) => ({
      name,
      symbolSize: 24,
      itemStyle: { color: '#14b8a6' },
      label: { show: true, color: '#e2e8f0', fontSize: 10 },
    }));

    const links = relations.map((r) => ({
      source: r.acteurEmetteur,
      target: r.acteurDestinataire,
      value: `${r.typeRelation} (${r.evidenceStatus})`,
      lineStyle: {
        color: colorByType[r.typeRelation] || '#64748b',
        width: 2,
        curveness: 0.15,
      },
    }));

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => {
          if (params.dataType === 'edge') {
            return `${params.data.source} → ${params.data.target}<br/>${params.data.value}`;
          }
          return params.name;
        },
      },
      series: [
        {
          type: 'graph',
          layout: 'force',
          roam: true,
          draggable: true,
          edgeSymbol: ['circle', 'arrow'],
          edgeSymbolSize: [4, 8],
          force: { repulsion: 180, edgeLength: 110 },
          data: nodes,
          links,
        },
      ],
    };
  }, [dossier.partie4.matriceInteractions]);

  return (
    <div className="space-y-4">
      {/* Sub-navigation 9 parties */}
      <div className="flex flex-wrap gap-1.5 bg-slate-950/70 p-2 rounded-xl border border-slate-800">
        {PARTS.map((p) => (
          <button
            key={p.id}
            onClick={() => setActivePart(p.id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
              activePart === p.id
                ? 'bg-teal-600 text-white shadow'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* PARTIE 1 — CADRAGE */}
      {activePart === 1 && (
        <div className="space-y-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-teal-400" />
              1.1 Identification de la filière
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400">Filière étudiée :</span>{' '}
                <strong className="text-white">{dossier.partie1.identification.filiereEtudiee}</strong>
              </div>
              <div>
                <span className="text-slate-400">Territoire :</span>{' '}
                <strong className="text-white">{dossier.partie1.identification.territoire}</strong>
              </div>
              <div>
                <span className="text-slate-400">Période de référence :</span>{' '}
                <strong className="text-white">{dossier.partie1.identification.periodeReference}</strong>
              </div>
              <div>
                <span className="text-slate-400">Date d&apos;analyse :</span>{' '}
                <strong className="text-white">{dossier.partie1.identification.dateAnalyse}</strong>
              </div>
              <div className="md:col-span-2">
                <span className="text-slate-400">Périmètre géographique :</span>{' '}
                <span className="text-slate-200">{dossier.partie1.identification.perimetreGeographique}</span>
              </div>
              <div className="md:col-span-2">
                <span className="text-slate-400">Périmètre économique :</span>{' '}
                <span className="text-slate-200">{dossier.partie1.identification.perimetreEconomique}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <QualifiedBlock label="1.2 Définition de la filière" entry={dossier.partie1.definition.definitionFiliere} />
            <QualifiedBlock
              label="1.2 Spécificités économiques et créatives"
              entry={dossier.partie1.definition.specificitesEconomiquesCreatives}
            />
            <QualifiedListBlock label="1.2 Principales activités" entry={dossier.partie1.definition.principalesActivites} />
            <QualifiedListBlock
              label="1.2 Produits, services & expériences"
              entry={dossier.partie1.definition.produitsServicesExperiences}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <QualifiedBlock label="1.3 Organisation générale" entry={dossier.partie1.caracteristiques.organisationGenerale} />
            <QualifiedBlock label="1.3 Niveau de structuration" entry={dossier.partie1.caracteristiques.niveauStructuration} />
            <QualifiedBlock label="1.3 Principaux marchés" entry={dossier.partie1.caracteristiques.principauxMarches} />
            <QualifiedBlock
              label="1.3 Contraintes réglementaires & institutionnelles"
              entry={dossier.partie1.caracteristiques.contraintesReglementaires}
            />
          </div>
        </div>
      )}

      {/* PARTIE 2 — CHAÎNE DE VALEUR */}
      {activePart === 2 && (
        <div className="space-y-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-teal-400" />
              2.2 Tableau de la chaîne de valeur ({dossier.partie2.etapes.length} étapes)
            </h3>
            {dossier.partie2.etapes.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                Aucune étape encore documentée. Lancez la collecte web ou décrivez les étapes dans le chat admin.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3">Étape</th>
                      <th className="py-2 pr-3">Fonction principale</th>
                      <th className="py-2 pr-3">Acteurs concernés</th>
                      <th className="py-2 pr-3">Valeur créée</th>
                      <th className="py-2 pr-3">Maillons manquants</th>
                      <th className="py-2">Qualification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {dossier.partie2.etapes.map((st) => (
                      <tr key={st.id} className="hover:bg-slate-900">
                        <td className="py-2.5 pr-3 font-semibold text-white">{st.etape}</td>
                        <td className="py-2.5 pr-3 text-slate-300">{st.fonctionPrincipale}</td>
                        <td className="py-2.5 pr-3 text-slate-300">{st.acteursConcernes.join(', ') || '—'}</td>
                        <td className="py-2.5 pr-3 text-slate-300">{st.valeurCreee || '—'}</td>
                        <td className="py-2.5 pr-3 text-amber-300">{st.maillonsManquants.join(', ') || '—'}</td>
                        <td className="py-2.5">
                          <EvidenceBadge status={st.evidenceStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
              2.3 Fonctions transversales ({dossier.partie2.fonctionsTransversales.length})
            </h4>
            {dossier.partie2.fonctionsTransversales.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Information absente.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {dossier.partie2.fonctionsTransversales.map((ft) => (
                  <div key={ft.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-teal-300">{ft.fonction}</span>
                      <EvidenceBadge status={ft.evidenceStatus} />
                    </div>
                    <p className="text-slate-300">{ft.contributionChaine}</p>
                    {ft.lacunesIdentifiees && (
                      <p className="text-[11px] text-amber-300">Lacune : {ft.lacunesIdentifiees}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PARTIE 3 — ACTEURS */}
      {activePart === 3 && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-400" />
            3.2–3.3 Cartographie des acteurs ({dossier.partie3.fichesActeurs.length})
          </h3>
          {dossier.partie3.fichesActeurs.length === 0 ? (
            <p className="text-xs text-slate-400 italic">
              Aucun acteur encore cartographié. Utilisez « Importer depuis l&apos;Observatoire » ou la collecte web.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {dossier.partie3.fichesActeurs.map((act) => (
                <div key={act.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{act.nomActeur}</div>
                      <div className="text-[10px] text-teal-400">
                        {act.categorie} • {act.roleStructurel}
                      </div>
                    </div>
                    <EvidenceBadge status={act.evidenceStatus} />
                  </div>
                  <p className="text-slate-300">{act.fonctionDansChaine}</p>
                  {act.contributionCreationValeur && (
                    <p className="text-[11px] text-slate-400">{act.contributionCreationValeur}</p>
                  )}
                  {act.sourcesDocumentaires.length > 0 && (
                    <div className="text-[10px] text-slate-500 truncate">
                      Sources : {act.sourcesDocumentaires.join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PARTIE 4 — INTERACTIONS & RÉSEAU */}
      {activePart === 4 && (
        <div className="space-y-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-teal-400" />
              4.2 Matrice des interactions ({dossier.partie4.matriceInteractions.length})
            </h3>
            {dossier.partie4.matriceInteractions.length === 0 ? (
              <p className="text-xs text-slate-400 italic">Aucune interaction documentée.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3">Émetteur</th>
                      <th className="py-2 pr-3">Destinataire</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Ressource échangée</th>
                      <th className="py-2 pr-3">Fréquence</th>
                      <th className="py-2">Statut preuve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {dossier.partie4.matriceInteractions.map((rel) => (
                      <tr key={rel.id}>
                        <td className="py-2 pr-3 font-semibold text-white">{rel.acteurEmetteur}</td>
                        <td className="py-2 pr-3 font-semibold text-white">{rel.acteurDestinataire}</td>
                        <td className="py-2 pr-3 text-teal-300">{rel.typeRelation}</td>
                        <td className="py-2 pr-3 text-slate-300">{rel.ressourceEchangee || '—'}</td>
                        <td className="py-2 pr-3 text-slate-400">{rel.frequence}</td>
                        <td className="py-2">
                          <RelationEvidenceBadge status={rel.evidenceStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-white flex items-center gap-2">
              <Network className="w-4 h-4 text-cyan-400" />
              4.4 Représentation du réseau (liens documentés uniquement)
            </h4>
            {networkChartOption ? (
              <EChartWrapper option={networkChartOption} style={{ height: '320px' }} />
            ) : (
              <p className="text-xs text-slate-500 italic">
                Aucune relation enregistrée — aucun lien artificiel généré.
              </p>
            )}
          </div>
        </div>
      )}

      {/* PARTIE 5 — FLUX ÉCONOMIQUES ET FINANCIERS */}
      {activePart === 5 && (
        <div className="space-y-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                5.2 Matrice des flux financiers ({dossier.partie5.matriceFluxFinanciers.length})
              </h3>
              <span className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
                Règle : Financements, revenus, budgets et investissements ne sont jamais additionnés ensemble.
              </span>
            </div>

            {financialAggregates.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {financialAggregates.map((agg, idx) => (
                  <div key={idx} className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs">
                    <div className="text-[10px] uppercase font-bold text-teal-400">
                      {agg.categorieFlux} • {agg.statut} ({agg.isObservedVsEstimate})
                    </div>
                    <div className="text-sm font-black text-white mt-0.5">
                      {agg.totalMontant.toLocaleString('fr-FR')} {agg.uniteMonetaire}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Période : {agg.periode} • {agg.count} ligne(s)
                    </div>
                  </div>
                ))}
              </div>
            )}

            {dossier.partie5.matriceFluxFinanciers.length === 0 ? (
              <p className="text-xs text-slate-400 italic">Aucun flux financier documenté pour le moment.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-2">Financeur / Payeur</th>
                      <th className="py-2 pr-2">Bénéficiaire</th>
                      <th className="py-2 pr-2">Catégorie</th>
                      <th className="py-2 pr-2">Montant</th>
                      <th className="py-2 pr-2">Période</th>
                      <th className="py-2 pr-2">Statut</th>
                      <th className="py-2">Nature & Preuve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {dossier.partie5.matriceFluxFinanciers.map((fl) => (
                      <tr key={fl.id}>
                        <td className="py-2 pr-2 text-white font-semibold">{fl.financeurOuPayeur}</td>
                        <td className="py-2 pr-2 text-slate-300">{fl.beneficiaire}</td>
                        <td className="py-2 pr-2 text-cyan-300">{fl.categorieFlux}</td>
                        <td className="py-2 pr-2 text-white font-mono">
                          {fl.montant !== null ? `${fl.montant.toLocaleString('fr-FR')} ${fl.uniteMonetaire}` : 'N/C'}
                        </td>
                        <td className="py-2 pr-2 text-slate-400">{fl.periode}</td>
                        <td className="py-2 pr-2 text-amber-300">{fl.statut}</td>
                        <td className="py-2 space-y-1">
                          <EvidenceBadge status={fl.evidenceStatus} />
                          <div className="text-[10px] text-slate-500">{fl.isObservedVsEstimate}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <QualifiedBlock label="5.3 Où la valeur est créée" entry={dossier.partie5.circulationValeur.ouValeurEstCreee} />
            <QualifiedBlock label="5.3 Qui capte la valeur" entry={dossier.partie5.circulationValeur.quiCapteValeur} />
            <QualifiedBlock
              label="5.3 Qui supporte les coûts et risques"
              entry={dossier.partie5.circulationValeur.quiSupporteCoutsEtRisques}
            />
            <QualifiedBlock
              label="5.3 Pouvoir de négociation"
              entry={dossier.partie5.circulationValeur.pouvoirNegociation}
            />
          </div>
        </div>
      )}

      {/* PARTIE 6 — SYNERGIES */}
      {activePart === 6 && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-400" />
            6.1–6.3 Synergies & facteurs de réussite ({dossier.partie6.fichesSynergies.length})
          </h3>
          {dossier.partie6.fichesSynergies.length === 0 ? (
            <p className="text-xs text-slate-400 italic">Aucune synergie identifiée à ce stade.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {dossier.partie6.fichesSynergies.map((syn) => (
                <div key={syn.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{syn.synergieIdentifiee}</div>
                      <div className="text-[10px] text-teal-400">
                        {syn.categorie} • {syn.estExistante ? 'Existante' : 'Potentielle'}
                      </div>
                    </div>
                    <EvidenceBadge status={syn.evidenceStatus} />
                  </div>
                  <p className="text-slate-300">{syn.mecanismeCreationValeur}</p>
                  <div className="text-[11px] text-slate-400">
                    Acteurs : {syn.acteursImpliques.join(', ') || 'À préciser'}
                  </div>
                  {syn.resultatsDocumentes && (
                    <div className="text-[11px] text-emerald-300">Résultats : {syn.resultatsDocumentes}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PARTIE 7 — DIAGNOSTIC STRATÉGIQUE */}
      {activePart === 7 && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <QualifiedListBlock label="7.1 Forces de la chaîne de valeur" entry={dossier.partie7.forces} />
            <QualifiedListBlock label="7.3 Opportunités de synergies" entry={dossier.partie7.opportunitesSynergies} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-slate-200 uppercase tracking-wider">7.2 Faiblesses et ruptures</h4>
                <EvidenceBadge status={dossier.partie7.faiblessesRuptures.evidenceStatus} />
              </div>
              {[
                ['Maillons sous-développés', dossier.partie7.faiblessesRuptures.maillonsSousDeveloppes],
                ['Problèmes de coordination', dossier.partie7.faiblessesRuptures.problemesCoordination],
                ['Difficultés de financement', dossier.partie7.faiblessesRuptures.difficultesFinancement],
                ['Déficits de compétences', dossier.partie7.faiblessesRuptures.deficitsCompetences],
                ['Problèmes d’accès aux marchés', dossier.partie7.faiblessesRuptures.problemesAccesMarches],
                ['Dépendances critiques', dossier.partie7.faiblessesRuptures.dependancesCritiques],
              ].map(([lbl, arr]) => (
                <div key={String(lbl)}>
                  <span className="text-slate-400">{lbl} : </span>
                  <span className="text-slate-200">
                    {(arr as string[]).length > 0 ? (arr as string[]).join(', ') : 'Information absente'}
                  </span>
                </div>
              ))}
            </div>

            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-slate-200 uppercase tracking-wider">7.4 Risques et vulnérabilités</h4>
                <EvidenceBadge status={dossier.partie7.risquesVulnerabilites.evidenceStatus} />
              </div>
              {[
                ['Économiques', dossier.partie7.risquesVulnerabilites.economiques],
                ['Organisationnels', dossier.partie7.risquesVulnerabilites.organisationnels],
                ['Technologiques', dossier.partie7.risquesVulnerabilites.technologiques],
                ['Institutionnels', dossier.partie7.risquesVulnerabilites.institutionnels],
              ].map(([lbl, arr]) => (
                <div key={String(lbl)}>
                  <span className="text-slate-400">{lbl} : </span>
                  <span className="text-slate-200">
                    {(arr as string[]).length > 0 ? (arr as string[]).join(', ') : 'Information absente'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              7.5 Synthèse des enjeux prioritaires ({dossier.partie7.enjeuxPrioritaires.length})
            </h4>
            {dossier.partie7.enjeuxPrioritaires.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Cliquez sur « Synthétiser » une fois les données collectées.</p>
            ) : (
              <div className="space-y-2">
                {dossier.partie7.enjeuxPrioritaires.map((e) => (
                  <div key={e.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{e.enjeu}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300">
                        Priorité {e.priorite}
                      </span>
                    </div>
                    <p className="text-slate-400">Cause : {e.causeIdentifiee} → Conséquence : {e.consequence}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PARTIE 8 — MODÈLES & RECOMMANDATIONS */}
      {activePart === 8 && (
        <div className="space-y-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
            <h4 className="font-bold text-white uppercase tracking-wider">
              8.1–8.2 Modèles de coopération &amp; fiches modèles de succès ({dossier.partie8.fichesModelesSucces.length})
            </h4>
            {dossier.partie8.modelesCooperationPertinents.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {dossier.partie8.modelesCooperationPertinents.map((m, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded bg-slate-800 text-teal-300 text-[10px] font-semibold">
                    {m}
                  </span>
                ))}
              </div>
            )}
            {dossier.partie8.fichesModelesSucces.length === 0 ? (
              <p className="text-slate-500 italic">Aucune fiche modèle de succès encore documentée.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {dossier.partie8.fichesModelesSucces.map((mod) => (
                  <div key={mod.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{mod.nomModele}</span>
                      <EvidenceBadge status={mod.evidenceStatus} />
                    </div>
                    <div className="text-[11px] text-teal-400">{mod.typeCooperation}</div>
                    <p className="text-slate-300">{mod.mecanismeCooperation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-teal-400" />
              8.3 Recommandations stratégiques ({dossier.partie8.recommandations.length})
            </h3>
            {dossier.partie8.recommandations.length === 0 ? (
              <p className="text-xs text-slate-400 italic">Aucune recommandation générée à ce stade.</p>
            ) : (
              <div className="space-y-2.5">
                {dossier.partie8.recommandations.map((rec) => (
                  <div key={rec.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-300 text-[10px] font-bold uppercase">
                        Niveau {rec.niveau} • Priorité {rec.priorite}
                      </span>
                      <EvidenceBadge status={rec.evidenceStatus} />
                    </div>
                    <div className="font-bold text-white">{rec.actionProposee}</div>
                    <div className="text-slate-400">
                      Problème ciblé : {rec.problemeCible} | Synergie : {rec.synergieRecherchee}
                    </div>
                    <div className="text-[11px] text-emerald-300">Indicateur : {rec.indicateurSuivi}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PARTIE 9 — SYNTHÈSE FINALE */}
      {activePart === 9 && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-teal-400" />
              Partie 9 — Synthèse finale (10 questions stratégiques)
            </h3>
            <EvidenceBadge status={dossier.partie9.evidenceStatus} />
          </div>
          {[
            ['1. Fonctionnement réel de la chaîne', dossier.partie9.q1FonctionnementReel],
            ['2. Acteurs les plus structurants', dossier.partie9.q2ActeursStructurants],
            ['3. Principales interactions', dossier.partie9.q3PrincipalesInteractions],
            ['4. Circulation des financements et revenus', dossier.partie9.q4CirculationFinancementsRevenus],
            ['5. Création et captation de la valeur', dossier.partie9.q5CreationEtCaptationValeur],
            ['6. Synergies améliorant la performance', dossier.partie9.q6SynergiesPerformance],
            ['7. Modèles de réussite', dossier.partie9.q7ModelesReussite],
            ['8. Principaux blocages', dossier.partie9.q8PrincipauxBlocages],
            ['9. Opportunités de coopération', dossier.partie9.q9OpportunitesCooperation],
            ['10. Actions de renforcement durable', dossier.partie9.q10ActionsRenforcementDurable],
          ].map(([title, body]) => (
            <div key={title} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1">
              <div className="font-bold text-teal-300">{title}</div>
              <p className="text-slate-200 whitespace-pre-line">
                {body?.trim() ? body : <span className="text-slate-500 italic">À synthétiser</span>}
              </p>
            </div>
          ))}
          {dossier.partie9.representationSynthetique && (
            <div className="bg-slate-950 border border-teal-500/30 rounded-lg p-3 space-y-1">
              <div className="font-bold text-white">Représentation synthétique</div>
              <pre className="text-[11px] text-slate-300 whitespace-pre-wrap font-mono">
                {dossier.partie9.representationSynthetique}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* SOURCES & CONTRADICTIONS */}
      {activePart === 10 && (
        <div className="space-y-4 text-xs">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2">
            <h4 className="font-bold text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Contradictions signalées ({dossier.contradictions.length})
            </h4>
            {dossier.contradictions.length === 0 ? (
              <p className="text-slate-500 italic">Aucune contradiction détectée entre les sources.</p>
            ) : (
              dossier.contradictions.map((c) => (
                <div key={c.id} className="bg-amber-950/30 border border-amber-500/30 rounded-lg p-3 space-y-1">
                  <div className="font-bold text-amber-200">
                    [{c.section}] {c.description}
                  </div>
                  <div className="text-slate-300">Source A ({c.sourceA}) : {c.claimA}</div>
                  <div className="text-slate-300">Source B ({c.sourceB}) : {c.claimB}</div>
                </div>
              ))
            )}
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2">
            <h4 className="font-bold text-white flex items-center gap-2">
              <FileWarning className="w-4 h-4 text-cyan-400" />
              Sources documentaires collectées ({dossier.sourcesDocumentaires.length})
            </h4>
            {dossier.sourcesDocumentaires.length === 0 ? (
              <p className="text-slate-500 italic">Aucune source enregistrée.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {dossier.sourcesDocumentaires.map((doc) => (
                  <div key={doc.id} className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{doc.title}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {doc.sourceType}
                      </span>
                    </div>
                    {doc.url && (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-teal-400 hover:underline block truncate"
                      >
                        {doc.url}
                      </a>
                    )}
                    <p className="text-[11px] text-slate-400 line-clamp-2">{doc.excerpt}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
