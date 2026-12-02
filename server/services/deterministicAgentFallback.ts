import {
  AgentPatchPayload,
  EvidenceStatus,
  FinancialFlowCategory,
  FinancialFlowRow,
  InteractionMatrixRow,
  PriorityIssueRow,
  StrategicRecommendation,
  SynergyAnalysisSheet,
  TransversalFunctionItem,
  ValueChainActorSheet,
  ValueChainDossier,
  ValueChainStage,
} from '../../src/models/valueChainTypes';
import { summarizeFinancialFlowsSafely } from './valueChainDossierEngine';

/**
 * Détecte si une erreur API Gemini correspond à un dépassement de quota / rate limit (HTTP 429).
 */
export function isQuotaOrRateLimitError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  const status = err?.status || err?.statusCode || err?.code;
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('rate-limit') ||
    msg.includes('rate limit') ||
    msg.includes('resource_exhausted')
  );
}

/**
 * Parseur déterministe pour les apports de l'administrateur dans le chat.
 * Permet à l'admin de renseigner ou corriger les 9 parties du template même lorsque
 * le quota Gemini API est saturé (429) ou hors-ligne, en préservant la qualification exacte.
 */
export function parseAdminMessageDeterministically(
  rawMessage: string,
  adminAuthor: string,
  dossier: ValueChainDossier
): { patch: AgentPatchPayload; notes: string[] } {
  const patch: AgentPatchPayload = {};
  const notes: string[] = [];
  const today = new Date().toISOString().slice(0, 10);

  const urlsInMsg = Array.from(new Set(rawMessage.match(/https?:\/\/[^\s"'<>)\]]+/g) || []));
  const evidenceStatus: EvidenceStatus = urlsInMsg.length > 0 ? 'Fait documenté' : "Déclaration d'acteur";
  const sources = urlsInMsg.length > 0 ? urlsInMsg : [`Chat Admin (${adminAuthor}, ${today})`];

  const lines = rawMessage
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const etapes: ValueChainStage[] = [];
  const fonctionsTransversales: TransversalFunctionItem[] = [];
  const fichesActeurs: ValueChainActorSheet[] = [];
  const matriceInteractions: InteractionMatrixRow[] = [];
  const matriceFluxFinanciers: FinancialFlowRow[] = [];
  const fichesSynergies: SynergyAnalysisSheet[] = [];
  const enjeuxPrioritaires: PriorityIssueRow[] = [];
  const recommandations: StrategicRecommendation[] = [];
  const forcesList: string[] = [];
  const opportunitesList: string[] = [];

  for (const line of lines) {
    const clean = line.replace(/^[-*•]\s*/, '');
    const colonIdx = clean.indexOf(':');
    if (colonIdx <= 0) continue;

    const key = clean.slice(0, colonIdx).trim().toLowerCase();
    const val = clean.slice(colonIdx + 1).trim();
    if (!val) continue;

    if (key.startsWith('définition') || key.startsWith('definition')) {
      patch.partie1 = {
        ...patch.partie1,
        definition: {
          ...(patch.partie1?.definition as any),
          definitionFiliere: { value: val, status: evidenceStatus, sources },
        },
      };
      notes.push('Définition de la filière (1.2)');
    } else if (key.startsWith('activités') || key.startsWith('activites')) {
      const items = val.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
      patch.partie1 = {
        ...patch.partie1,
        definition: {
          ...(patch.partie1?.definition as any),
          principalesActivites: { value: items, status: evidenceStatus, sources },
        },
      };
      notes.push('Principales activités (1.2)');
    } else if (key.startsWith('produits') || key.startsWith('services')) {
      const items = val.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
      patch.partie1 = {
        ...patch.partie1,
        definition: {
          ...(patch.partie1?.definition as any),
          produitsServicesExperiences: { value: items, status: evidenceStatus, sources },
        },
      };
      notes.push('Produits & services culturels (1.2)');
    } else if (key.startsWith('spécificité') || key.startsWith('specificite')) {
      patch.partie1 = {
        ...patch.partie1,
        definition: {
          ...(patch.partie1?.definition as any),
          specificitesEconomiquesCreatives: { value: val, status: evidenceStatus, sources },
        },
      };
      notes.push('Spécificités économiques et créatives (1.2)');
    } else if (key.startsWith('organisation')) {
      patch.partie1 = {
        ...patch.partie1,
        caracteristiques: {
          ...(patch.partie1?.caracteristiques as any),
          organisationGenerale: { value: val, status: evidenceStatus, sources },
        },
      };
      notes.push('Organisation générale (1.3)');
    } else if (key.startsWith('structuration')) {
      patch.partie1 = {
        ...patch.partie1,
        caracteristiques: {
          ...(patch.partie1?.caracteristiques as any),
          niveauStructuration: { value: val, status: evidenceStatus, sources },
        },
      };
      notes.push('Niveau de structuration (1.3)');
    } else if (key.startsWith('marchés') || key.startsWith('marches')) {
      patch.partie1 = {
        ...patch.partie1,
        caracteristiques: {
          ...(patch.partie1?.caracteristiques as any),
          principauxMarches: { value: val, status: evidenceStatus, sources },
        },
      };
      notes.push('Principaux marchés (1.3)');
    } else if (key.startsWith('contrainte') || key.startsWith('réglement')) {
      patch.partie1 = {
        ...patch.partie1,
        caracteristiques: {
          ...(patch.partie1?.caracteristiques as any),
          contraintesReglementaires: { value: val, status: evidenceStatus, sources },
        },
      };
      notes.push('Contraintes réglementaires (1.3)');
    } else if (key.startsWith('étape') || key.startsWith('etape')) {
      // Format: Étape : Nom | Fonction | Acteurs | Valeur créée | Maillons manquants
      const parts = val.split('|').map((p) => p.trim());
      etapes.push({
        id: `st-${Date.now()}-${etapes.length}`,
        order: dossier.partie2.etapes.length + etapes.length + 1,
        etape: parts[0],
        fonctionPrincipale: parts[1] || parts[0],
        activites: parts[1] ? [parts[1]] : [],
        acteursConcernes: parts[2] ? parts[2].split(',').map((s) => s.trim()).filter(Boolean) : [],
        valeurCreee: parts[3] || 'À préciser',
        produitOuResultat: parts[4] || '',
        ressourcesNecessaires: [],
        competencesMobilisees: [],
        coutsOuInvestissementsConnus: '',
        revenusOuValorisationsPossibles: '',
        dependancesAutresEtapes: [],
        maillonsManquants: parts[5] ? parts[5].split(',').map((s) => s.trim()).filter(Boolean) : [],
        evidenceStatus,
        sources,
      });
    } else if (key.startsWith('fonction transversale') || key.startsWith('transversal')) {
      const parts = val.split('|').map((p) => p.trim());
      fonctionsTransversales.push({
        id: `tf-${Date.now()}-${fonctionsTransversales.length}`,
        fonction: parts[0],
        contributionChaine: parts[1] || val,
        acteursImpliques: parts[2] ? parts[2].split(',').map((s) => s.trim()).filter(Boolean) : [],
        lacunesIdentifiees: parts[3] || '',
        evidenceStatus,
        sources,
      });
    } else if (key.startsWith('acteur')) {
      const parts = val.split('|').map((p) => p.trim());
      fichesActeurs.push({
        id: `vca-${Date.now()}-${fichesActeurs.length}`,
        nomActeur: parts[0],
        categorie: parts[1] || 'Producteurs et entreprises créatives',
        fonctionDansChaine: parts[2] || 'Acteur identifié',
        etapePrincipale: parts[3] || 'Non précisée',
        activites: [],
        ressourcesMobilisees: [],
        competences: [],
        produitsOuServices: [],
        clientsOuBeneficiaires: [],
        partenaires: [],
        sourcesRevenusConnues: [],
        dependances: [],
        contributionCreationValeur: parts[4] || parts[2] || '',
        roleStructurel: (parts[5] as any) || 'Standard',
        evidenceStatus,
        sourcesDocumentaires: sources,
      });
    } else if (key.startsWith('interaction') || key.startsWith('relation')) {
      // Format: Interaction : Émetteur -> Destinataire | Type | Ressource | Objectif
      const arrowParts = val.split('->');
      if (arrowParts.length >= 2) {
        const emitter = arrowParts[0].trim();
        const rest = arrowParts.slice(1).join('->').split('|').map((p) => p.trim());
        matriceInteractions.push({
          id: `rel-${Date.now()}-${matriceInteractions.length}`,
          acteurEmetteur: emitter,
          acteurDestinataire: rest[0] || 'Destinataire',
          typeRelation: rest[1] || 'Partenariat',
          ressourceEchangee: rest[2] || 'Non précisée',
          objectif: rest[3] || '',
          frequence: rest[4] || 'Ponctuelle / À préciser',
          evidenceStatus: urlsInMsg.length > 0 ? 'Documentée' : 'Déclarée par un acteur',
          sources,
        });
      }
    } else if (key.startsWith('flux')) {
      // Format: Flux : Financeur -> Bénéficiaire | catégorie | nature | montant | devise | période | statut
      const parts = val.split('|').map((p) => p.trim());
      const actorsPart = (parts[0] || '').split('->');
      const rawAmount = parts[3] ? Number(parts[3].replace(/[^0-9.-]/g, '')) : NaN;
      const catCandidate = (parts[1] || 'financement').toLowerCase() as FinancialFlowCategory;
      const validCats: FinancialFlowCategory[] = [
        'financement',
        'revenu',
        'budget_previsionnel',
        'depense_realisee',
        'investissement',
        'chiffre_affaires',
      ];
      matriceFluxFinanciers.push({
        id: `fl-${Date.now()}-${matriceFluxFinanciers.length}`,
        financeurOuPayeur: actorsPart[0]?.trim() || 'Payeur',
        beneficiaire: actorsPart[1]?.trim() || 'Bénéficiaire',
        categorieFlux: validCats.includes(catCandidate) ? catCandidate : 'financement',
        natureFlux: parts[2] || 'Flux financier déclaré',
        montant: Number.isFinite(rawAmount) ? rawAmount : null,
        uniteMonetaire: parts[4] || 'TND',
        periode: parts[5] || dossier.partie1.identification.periodeReference,
        statut: parts[6] || 'déclaré',
        isObservedVsEstimate: (parts[7] || '').includes('observ') ? 'donnee_observee' : 'estimation',
        evidenceStatus,
        source: sources[0],
      });
    } else if (key.startsWith('synergie')) {
      const parts = val.split('|').map((p) => p.trim());
      fichesSynergies.push({
        id: `syn-${Date.now()}-${fichesSynergies.length}`,
        categorie: (parts[1] as any) || 'Synergies de ressources',
        synergieIdentifiee: parts[0],
        estExistante: !(parts[4] || '').toLowerCase().includes('potentiel'),
        acteursImpliques: parts[2] ? parts[2].split(',').map((s) => s.trim()).filter(Boolean) : [],
        besoinInitial: parts[3] || 'Mutualisation / accès marché',
        ressourcesComplementaires: [],
        formeCooperation: 'Coopération documentée/déclarée',
        mecanismeCreationValeur: parts[3] || parts[0],
        beneficesParActeur: [],
        beneficesCollectifs: parts[5] || 'Renforcement de la filière',
        conditionsFonctionnement: [],
        risques: [],
        resultatsDocumentes: parts[5] || '',
        potentielReproduction: 'À évaluer selon territoire',
        evidenceStatus,
        sources,
      });
    } else if (key.startsWith('force')) {
      val.split(';').map((s) => s.trim()).filter(Boolean).forEach((s) => forcesList.push(s));
    } else if (key.startsWith('opportunité') || key.startsWith('opportunite')) {
      val.split(';').map((s) => s.trim()).filter(Boolean).forEach((s) => opportunitesList.push(s));
    } else if (key.startsWith('enjeu')) {
      const parts = val.split('|').map((p) => p.trim());
      enjeuxPrioritaires.push({
        id: `enj-${Date.now()}-${enjeuxPrioritaires.length}`,
        enjeu: parts[0],
        causeIdentifiee: parts[1] || 'À documenter',
        acteursConcernes: parts[2] ? parts[2].split(',').map((s) => s.trim()).filter(Boolean) : [],
        consequence: parts[3] || 'Fragilisation de la chaîne',
        priorite: (parts[4] as any) || 'Haute',
        evidenceStatus,
        sources,
      });
    } else if (key.startsWith('recommandation') || key.startsWith('reco')) {
      const parts = val.split('|').map((p) => p.trim());
      const lvlRaw = (parts[0] || 'filiere').toLowerCase();
      const niveau = lvlRaw.includes('act') ? 'acteur' : lvlRaw.includes('eco') ? 'ecosysteme' : 'filiere';
      recommandations.push({
        id: `rec-${Date.now()}-${recommandations.length}`,
        niveau,
        problemeCible: parts[2] || 'Blocage identifié',
        actionProposee: parts[1] || val,
        acteursConcernes: [],
        synergieRecherchee: parts[3] || 'Coopération inter-acteurs',
        resultatAttendu: parts[4] || 'Amélioration structurelle',
        indicateurSuivi: parts[5] || 'Nombre d\'acteurs engagés / conventions signées',
        priorite: 'Haute',
        evidenceStatus: 'Interprétation analytique',
      });
    }
  }

  if (etapes.length) {
    patch.etapes = etapes;
    notes.push(`${etapes.length} étape(s) de chaîne de valeur`);
  }
  if (fonctionsTransversales.length) {
    patch.fonctionsTransversales = fonctionsTransversales;
    notes.push(`${fonctionsTransversales.length} fonction(s) transversale(s)`);
  }
  if (fichesActeurs.length) {
    patch.fichesActeurs = fichesActeurs;
    notes.push(`${fichesActeurs.length} fiche(s) acteur`);
  }
  if (matriceInteractions.length) {
    patch.matriceInteractions = matriceInteractions;
    notes.push(`${matriceInteractions.length} interaction(s)`);
  }
  if (matriceFluxFinanciers.length) {
    patch.matriceFluxFinanciers = matriceFluxFinanciers;
    notes.push(`${matriceFluxFinanciers.length} flux financier(s)`);
  }
  if (fichesSynergies.length) {
    patch.fichesSynergies = fichesSynergies;
    notes.push(`${fichesSynergies.length} synergie(s)`);
  }
  if (forcesList.length) {
    patch.forces = { value: forcesList, status: evidenceStatus, sources };
    notes.push(`${forcesList.length} force(s)`);
  }
  if (opportunitesList.length) {
    patch.opportunitesSynergies = { value: opportunitesList, status: evidenceStatus, sources };
    notes.push(`${opportunitesList.length} opportunité(s)`);
  }
  if (enjeuxPrioritaires.length) {
    patch.enjeuxPrioritaires = enjeuxPrioritaires;
    notes.push(`${enjeuxPrioritaires.length} enjeu(x) prioritaire(s)`);
  }
  if (recommandations.length) {
    patch.recommandations = recommandations;
    notes.push(`${recommandations.length} recommandation(s)`);
  }

  return { patch, notes };
}

/**
 * Synthèse déterministe (Parties 5.3, 7, 8 et 9) basée exclusivement sur les données réelles du dossier
 * sans jamais fabriquer d'acteur, de relation ou de chiffre. Utilisée en repli si Gemini est indisponible/429.
 */
export function buildDeterministicSynthesis(dossier: ValueChainDossier): {
  circulationValeur: ValueChainDossier['partie5']['circulationValeur'];
  patch: AgentPatchPayload;
} {
  const filiere = dossier.partie1.identification.filiereEtudiee;
  const territoire = dossier.partie1.identification.territoire;
  const etapesNoms = dossier.partie2.etapes.map((e) => e.etape);
  const acteursDominants = dossier.partie3.synthesePositionnement.acteursDominants;
  const acteursNoms = dossier.partie3.fichesActeurs.map((a) => a.nomActeur);
  const interactions = dossier.partie4.matriceInteractions;
  const flows = dossier.partie5.matriceFluxFinanciers;
  const safeAggs = summarizeFinancialFlowsSafely(flows);
  const synergies = dossier.partie6.fichesSynergies;
  const missingList = dossier.gaps.filter((g) => !g.resolved).map((g) => g.title);

  const flowLines = safeAggs.map(
    (a) => `${a.categorieFlux} (${a.statut}, ${a.isObservedVsEstimate}) : ${a.totalMontant.toLocaleString('fr-FR')} ${a.uniteMonetaire} [${a.periode}]`
  );

  const mkEntry = (text: string) => ({
    value: text,
    status: text.includes('Information absente') ? ('Information absente' as EvidenceStatus) : ('Interprétation analytique' as EvidenceStatus),
    sources: ['Synthèse déterministe du dossier'],
  });

  const circulationValeur: ValueChainDossier['partie5']['circulationValeur'] = {
    ouValeurEstCreee: mkEntry(
      etapesNoms.length > 0
        ? `La valeur créative et productive se forme principalement sur les étapes recensées : ${etapesNoms.join(' → ')}.`
        : 'Information absente : aucune étape de chaîne de valeur documentée.'
    ),
    ouValeurEstTransformee: mkEntry(
      dossier.partie2.etapes.some((e) => e.etape.toLowerCase().includes('post') || e.etape.toLowerCase().includes('distrib'))
        ? 'Transformation observée via les maillons de finalisation, curation et mise en marché.'
        : 'Information absente ou partielle sur la transformation aval.'
    ),
    quiCapteValeur: mkEntry(
      acteursDominants.length > 0
        ? `Selon les fiches actuelles, les acteurs structurants/dominants identifiés incluent : ${acteursDominants.join(', ')}.`
        : 'Information absente : les parts de captation de valeur par acteur nécessitent des données de revenus.'
    ),
    quiSupporteCoutsEtRisques: mkEntry(
      dossier.partie3.fichesActeurs.length > 0
        ? 'Les créateurs, ateliers et structures indépendantes supportent les coûts initiaux en amont lorsque les financements sont ponctuels.'
        : 'Information absente.'
    ),
    pouvoirNegociation: mkEntry(
      interactions.length > 0
        ? `Basé sur ${interactions.length} interaction(s) recensée(s) ; les détenteurs de lieux de diffusion et financeurs concentrent le pouvoir d'accès au marché.`
        : 'Information absente.'
    ),
    retentionFiliereVsFuite: mkEntry(
      'Rétention territoriale à confirmer par des données comptables (analyse quantitative insuffisante à ce stade).'
    ),
    desequilibresContributionRemuneration: mkEntry(
      dossier.partie7.enjeuxPrioritaires.length > 0
        ? dossier.partie7.enjeuxPrioritaires.map((e) => e.enjeu).join(' ; ')
        : 'À documenter via des déclarations ou bilans d\'acteurs.'
    ),
    analyseQuantitativeNote:
      flowLines.length > 0
        ? `Agrégats strictement séparés par nature/statut : ${flowLines.join(' | ')}`
        : 'Données quantitatives insuffisantes (aucun chiffre artificiel produit).',
    analyseQualitativeNote:
      'Synthèse analytique assemblée à partir des fiches vérifiées et déclarations enregistrées dans le dossier.',
  };

  const q1 = etapesNoms.length
    ? `La filière « ${filiere} » (${territoire}) s'articule autour de ${etapesNoms.length} étape(s) identifiée(s) (${etapesNoms.join(', ')}) mobilisant ${acteursNoms.length} acteur(s) recensé(s).`
    : `Information insuffisante : les étapes de la chaîne de valeur de « ${filiere} » restent à documenter.`;

  const q2 = acteursDominants.length
    ? `Acteurs dominants identifiés : ${acteursDominants.join(', ')} (sur ${acteursNoms.length} acteur(s) recensés).`
    : acteursNoms.length
    ? `${acteursNoms.length} acteur(s) recensés (${acteursNoms.slice(0, 6).join(', ')}${acteursNoms.length > 6 ? '...' : ''}) ; la hiérarchie de dominance reste à confirmer.`
    : 'Information absente : aucun acteur cartographié.';

  const q3 = interactions.length
    ? `${interactions.length} interaction(s) documentée(s)/déclarée(s), notamment : ${interactions
        .slice(0, 4)
        .map((i) => `${i.acteurEmetteur} → ${i.acteurDestinataire} (${i.typeRelation})`)
        .join(' ; ')}.`
    : 'Information absente : aucune interaction renseignée.';

  const q4 = flowLines.length
    ? `Flux recensés (non additionnés entre natures distinctes) : ${flowLines.join(' ; ')}.`
    : 'Information absente : aucun flux financier chiffré disponible.';

  const q5 = circulationValeur.ouValeurEstCreee.value;
  const q6 = synergies.length
    ? `${synergies.length} synergie(s) identifiée(s) : ${synergies.map((s) => `${s.synergieIdentifiee} (${s.estExistante ? 'existante' : 'potentielle'})`).join(' ; ')}.`
    : 'Information absente : aucune synergie documentée.';

  const q7 = dossier.partie6.modelesReussite.length
    ? dossier.partie6.modelesReussite.map((m) => m.titreCas).join(' ; ')
    : synergies.filter((s) => s.estExistante).map((s) => s.synergieIdentifiee).join(' ; ') ||
      'Aucun cas de réussite complet encore documenté.';

  const q8 = missingList.length
    ? `Blocages et lacunes observées : ${missingList.slice(0, 5).join(' ; ')}.`
    : 'Aucun blocage majeur signalé dans les données actuelles.';

  const q9 = dossier.partie7.opportunitesSynergies.value.length
    ? dossier.partie7.opportunitesSynergies.value.join(' ; ')
    : synergies.filter((s) => !s.estExistante).map((s) => s.synergieIdentifiee).join(' ; ') ||
      'À identifier via le chat admin ou la collecte web.';

  const q10 = dossier.partie8.recommandations.length
    ? dossier.partie8.recommandations.map((r) => `[${r.niveau}] ${r.actionProposee}`).join(' ; ')
    : 'Compléter la validation terrain des acteurs et formaliser des recommandations par niveau (Acteur, Filière, Écosystème).';

  const representationSynthetique = [
    `[FILIÈRE: ${filiere} | TERRITOIRE: ${territoire}]`,
    `Étapes (${etapesNoms.length}) : ${etapesNoms.join('  -->  ') || 'À documenter'}`,
    `Acteurs (${acteursNoms.length}) : ${acteursNoms.slice(0, 8).join(', ') || 'Aucun'}`,
    `Relations (${interactions.length}) | Flux financiers (${flows.length}) | Synergies (${synergies.length})`,
  ].join('\n');

  const patch: AgentPatchPayload = {
    partie9: {
      q1FonctionnementReel: q1,
      q2ActeursStructurants: q2,
      q3PrincipalesInteractions: q3,
      q4CirculationFinancementsRevenus: q4,
      q5CreationEtCaptationValeur: q5,
      q6SynergiesPerformance: q6,
      q7ModelesReussite: q7,
      q8PrincipauxBlocages: q8,
      q9OpportunitesCooperation: q9,
      q10ActionsRenforcementDurable: q10,
      representationSynthetique,
      evidenceStatus: 'Interprétation analytique',
    },
  };

  return { circulationValeur, patch };
}
