import { GoogleGenAI } from '@google/genai';
import {
  AgentChatMessage,
  AgentPatchPayload,
  CollectedSourceDocument,
  EvidenceStatus,
  ValueChainDossier,
  WebCollectionRun,
} from '../../src/models/valueChainTypes';
import {
  applyAgentPatchToDossier,
  refreshDossierMetrics,
  summarizeFinancialFlowsSafely,
} from './valueChainDossierEngine';
import { fetchPublicWebPage, ScrapedPageResult } from './webScraperService';
import {
  buildDeterministicSynthesis,
  isQuotaOrRateLimitError,
  parseAdminMessageDeterministically,
} from './deterministicAgentFallback';

export type SupportedGeminiModel = 'gemini-4-hydrogen' | 'gemini-4-carbon' | 'gemini-4-argon';

const DEFAULT_MODEL: SupportedGeminiModel = 'gemini-4-hydrogen';
const QUOTA_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

async function createInteractionResilient(
  ai: GoogleGenAI,
  request: Record<string, any>
): Promise<any> {
  try {
    return await ai.interactions.create(request as any);
  } catch (err: any) {
    if (isQuotaOrRateLimitError(err) && request.model !== QUOTA_FALLBACK_MODEL) {
      return await ai.interactions.create({
        ...request,
        model: QUOTA_FALLBACK_MODEL,
      } as any);
    }
    throw err;
  }
}

const ICC_SYSTEM_INSTRUCTION = `Tu es l'Agent d'Intelligence Stratégique de l'Observatoire ICC (Industries Culturelles et Créatives).
Tu travailles selon le référentiel "ICC VALUE CHAIN & SYNERGIES ANALYSIS" en 9 parties :
1. Cadrage de la filière (1.1 Identification, 1.2 Définition, 1.3 Caractéristiques)
2. Structure de la chaîne de valeur (2.1-2.2 Étapes, 2.3 Fonctions transversales)
3. Cartographie des acteurs (3.1 Catégories, 3.2 Fiches acteurs, 3.3 Positionnement)
4. Interactions et flux entre acteurs (4.1-4.2 Matrice interactions, 4.3 Dépendances)
5. Flux économiques et financiers (5.1 Typologie, 5.2 Matrice, 5.3 Circulation de la valeur)
6. Synergies et facteurs de réussite (6.1 Catégories, 6.2 Fiches synergies, 6.3 Modèles de réussite)
7. Diagnostic stratégique (7.1 Forces, 7.2 Faiblesses, 7.3 Opportunités, 7.4 Risques, 7.5 Enjeux prioritaires)
8. Modèles de succès et recommandations (8.1 Modèles, 8.2 Fiches, 8.3 Recommandations 3 niveaux)
9. Synthèse finale (10 questions + représentation synthétique)

RÈGLES STRICTES ET NON NÉGOCIABLES :
- Sources et traçabilité : Ne JAMAIS inventer un acteur, une relation, un montant, une URL ou un résultat. Citer explicitement la source (URL, document, section ou déclaration admin).
- Qualification obligatoire : Chaque information importante doit porter un statut exact parmi :
  "Fait documenté" | "Déclaration d'acteur" | "Interprétation analytique" | "Hypothèse à vérifier" | "Information absente"
- Qualification des relations : "Documentée" | "Déclarée par un acteur" | "Déduite de l'analyse" | "Hypothétique ou à vérifier"
- Rigueur économique : Ne JAMAIS confondre financement sollicité/annoncé/accordé/engagé/décaissé/investi avec un revenu ou un chiffre d'affaires. Toujours préciser unité monétaire, période et si c'est "donnee_observee" ou "estimation". Ne jamais additionner des montants de nature différente.
- Contradictions et lacunes : Signaler toute contradiction entre sources ou déclarations, et lister explicitement les données manquantes.
- Langue : Répondre toujours en français clair, neutre, structuré et orienté vers la compréhension stratégique.`;

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

export function isGeminiConfigured(): boolean {
  const key = getGeminiApiKey();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function createGenAIClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY non configurée sur le serveur.');
  }
  return new GoogleGenAI({ apiKey });
}

function extractUrlsFromInteractionSteps(steps: any[] | undefined): string[] {
  if (!Array.isArray(steps)) return [];
  const urls = new Set<string>();

  const scan = (obj: any) => {
    if (!obj) return;
    if (typeof obj === 'string') {
      const matches = obj.match(/https?:\/\/[^\s"'<>)\]]+/g);
      if (matches) matches.forEach((m) => urls.add(m));
      return;
    }
    if (Array.isArray(obj)) {
      obj.forEach(scan);
      return;
    }
    if (typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj)) {
        if ((k === 'url' || k === 'uri' || k === 'retrieved_url') && typeof v === 'string' && v.startsWith('http')) {
          urls.add(v);
        } else {
          scan(v);
        }
      }
    }
  };

  for (const step of steps) {
    if (step?.type === 'google_search_result' || step?.type === 'url_context_result') {
      scan(step);
    }
  }
  return Array.from(urls);
}

function parseJsonSafe<T>(rawText: string): T | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function buildDossierContextDigest(dossier: ValueChainDossier): string {
  const flowsSummary = summarizeFinancialFlowsSafely(dossier.partie5.matriceFluxFinanciers);
  return JSON.stringify(
    {
      identification: dossier.partie1.identification,
      completenessScore: dossier.completenessScore,
      definitionSummary: dossier.partie1.definition.definitionFiliere.value.slice(0, 600),
      etapesCount: dossier.partie2.etapes.length,
      etapesNoms: dossier.partie2.etapes.map((e) => e.etape),
      acteursCount: dossier.partie3.fichesActeurs.length,
      acteursNoms: dossier.partie3.fichesActeurs.slice(0, 40).map((a) => `${a.nomActeur} (${a.categorie})`),
      interactionsCount: dossier.partie4.matriceInteractions.length,
      fluxFinanciersCount: dossier.partie5.matriceFluxFinanciers.length,
      fluxAgregatsStricts: flowsSummary,
      synergiesCount: dossier.partie6.fichesSynergies.length,
      synergiesNoms: dossier.partie6.fichesSynergies.map((s) => s.synergieIdentifiee),
      contradictionsCount: dossier.contradictions.length,
      topGaps: dossier.gaps
        .filter((g) => !g.resolved)
        .slice(0, 6)
        .map((g) => ({ section: g.section, title: g.title, adminQuestion: g.adminQuestion })),
    },
    null,
    2
  );
}

const PATCH_EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Résumé factuel de ce qui a été extrait ou mis à jour.' },
    patch: {
      type: 'object',
      properties: {
        partie1: {
          type: 'object',
          properties: {
            definition: {
              type: 'object',
              properties: {
                definitionFiliere: {
                  type: 'object',
                  properties: {
                    value: { type: 'string' },
                    status: { type: 'string' },
                    sources: { type: 'array', items: { type: 'string' } },
                  },
                },
                principalesActivites: {
                  type: 'object',
                  properties: {
                    value: { type: 'array', items: { type: 'string' } },
                    status: { type: 'string' },
                    sources: { type: 'array', items: { type: 'string' } },
                  },
                },
                produitsServicesExperiences: {
                  type: 'object',
                  properties: {
                    value: { type: 'array', items: { type: 'string' } },
                    status: { type: 'string' },
                    sources: { type: 'array', items: { type: 'string' } },
                  },
                },
                specificitesEconomiquesCreatives: {
                  type: 'object',
                  properties: {
                    value: { type: 'string' },
                    status: { type: 'string' },
                    sources: { type: 'array', items: { type: 'string' } },
                  },
                },
              },
            },
            caracteristiques: {
              type: 'object',
              properties: {
                organisationGenerale: {
                  type: 'object',
                  properties: {
                    value: { type: 'string' },
                    status: { type: 'string' },
                    sources: { type: 'array', items: { type: 'string' } },
                  },
                },
                niveauStructuration: {
                  type: 'object',
                  properties: {
                    value: { type: 'string' },
                    status: { type: 'string' },
                    sources: { type: 'array', items: { type: 'string' } },
                  },
                },
                principauxMarches: {
                  type: 'object',
                  properties: {
                    value: { type: 'string' },
                    status: { type: 'string' },
                    sources: { type: 'array', items: { type: 'string' } },
                  },
                },
                contraintesReglementaires: {
                  type: 'object',
                  properties: {
                    value: { type: 'string' },
                    status: { type: 'string' },
                    sources: { type: 'array', items: { type: 'string' } },
                  },
                },
              },
            },
          },
        },
        etapes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              order: { type: 'number' },
              etape: { type: 'string' },
              fonctionPrincipale: { type: 'string' },
              activites: { type: 'array', items: { type: 'string' } },
              acteursConcernes: { type: 'array', items: { type: 'string' } },
              valeurCreee: { type: 'string' },
              produitOuResultat: { type: 'string' },
              ressourcesNecessaires: { type: 'array', items: { type: 'string' } },
              competencesMobilisees: { type: 'array', items: { type: 'string' } },
              coutsOuInvestissementsConnus: { type: 'string' },
              revenusOuValorisationsPossibles: { type: 'string' },
              dependancesAutresEtapes: { type: 'array', items: { type: 'string' } },
              maillonsManquants: { type: 'array', items: { type: 'string' } },
              evidenceStatus: { type: 'string' },
              sources: { type: 'array', items: { type: 'string' } },
            },
            required: ['etape', 'fonctionPrincipale', 'evidenceStatus', 'sources'],
          },
        },
        fonctionsTransversales: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              fonction: { type: 'string' },
              acteursImpliques: { type: 'array', items: { type: 'string' } },
              contributionChaine: { type: 'string' },
              lacunesIdentifiees: { type: 'string' },
              evidenceStatus: { type: 'string' },
              sources: { type: 'array', items: { type: 'string' } },
            },
            required: ['fonction', 'contributionChaine', 'evidenceStatus'],
          },
        },
        fichesActeurs: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              nomActeur: { type: 'string' },
              categorie: { type: 'string' },
              fonctionDansChaine: { type: 'string' },
              etapePrincipale: { type: 'string' },
              activites: { type: 'array', items: { type: 'string' } },
              ressourcesMobilisees: { type: 'array', items: { type: 'string' } },
              competences: { type: 'array', items: { type: 'string' } },
              produitsOuServices: { type: 'array', items: { type: 'string' } },
              clientsOuBeneficiaires: { type: 'array', items: { type: 'string' } },
              partenaires: { type: 'array', items: { type: 'string' } },
              sourcesRevenusConnues: { type: 'array', items: { type: 'string' } },
              dependances: { type: 'array', items: { type: 'string' } },
              contributionCreationValeur: { type: 'string' },
              roleStructurel: { type: 'string' },
              evidenceStatus: { type: 'string' },
              sourcesDocumentaires: { type: 'array', items: { type: 'string' } },
            },
            required: ['nomActeur', 'categorie', 'fonctionDansChaine', 'evidenceStatus', 'sourcesDocumentaires'],
          },
        },
        matriceInteractions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              acteurEmetteur: { type: 'string' },
              acteurDestinataire: { type: 'string' },
              typeRelation: { type: 'string' },
              ressourceEchangee: { type: 'string' },
              objectif: { type: 'string' },
              frequence: { type: 'string' },
              evidenceStatus: { type: 'string' },
              sources: { type: 'array', items: { type: 'string' } },
            },
            required: ['acteurEmetteur', 'acteurDestinataire', 'typeRelation', 'evidenceStatus'],
          },
        },
        matriceFluxFinanciers: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              financeurOuPayeur: { type: 'string' },
              beneficiaire: { type: 'string' },
              categorieFlux: {
                type: 'string',
                enum: [
                  'financement',
                  'revenu',
                  'budget_previsionnel',
                  'depense_realisee',
                  'investissement',
                  'chiffre_affaires',
                ],
              },
              natureFlux: { type: 'string' },
              montant: { type: ['number', 'null'] },
              uniteMonetaire: { type: 'string' },
              periode: { type: 'string' },
              statut: { type: 'string' },
              isObservedVsEstimate: { type: 'string', enum: ['donnee_observee', 'estimation'] },
              evidenceStatus: { type: 'string' },
              source: { type: 'string' },
            },
            required: ['financeurOuPayeur', 'categorieFlux', 'natureFlux', 'uniteMonetaire', 'periode', 'statut', 'source'],
          },
        },
        fichesSynergies: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              categorie: { type: 'string' },
              synergieIdentifiee: { type: 'string' },
              estExistante: { type: 'boolean' },
              acteursImpliques: { type: 'array', items: { type: 'string' } },
              besoinInitial: { type: 'string' },
              ressourcesComplementaires: { type: 'array', items: { type: 'string' } },
              formeCooperation: { type: 'string' },
              mecanismeCreationValeur: { type: 'string' },
              beneficesParActeur: { type: 'array', items: { type: 'string' } },
              beneficesCollectifs: { type: 'string' },
              conditionsFonctionnement: { type: 'array', items: { type: 'string' } },
              risques: { type: 'array', items: { type: 'string' } },
              resultatsDocumentes: { type: 'string' },
              potentielReproduction: { type: 'string' },
              evidenceStatus: { type: 'string' },
              sources: { type: 'array', items: { type: 'string' } },
            },
            required: ['categorie', 'synergieIdentifiee', 'estExistante', 'mecanismeCreationValeur', 'evidenceStatus'],
          },
        },
        contradictions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              section: { type: 'string' },
              description: { type: 'string' },
              claimA: { type: 'string' },
              sourceA: { type: 'string' },
              claimB: { type: 'string' },
              sourceB: { type: 'string' },
            },
            required: ['section', 'description', 'claimA', 'sourceA', 'claimB', 'sourceB'],
          },
        },
        enjeuxPrioritaires: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              enjeu: { type: 'string' },
              causeIdentifiee: { type: 'string' },
              acteursConcernes: { type: 'array', items: { type: 'string' } },
              consequence: { type: 'string' },
              priorite: { type: 'string', enum: ['Critique', 'Haute', 'Moyenne', 'Basse'] },
              evidenceStatus: { type: 'string' },
              sources: { type: 'array', items: { type: 'string' } },
            },
            required: ['enjeu', 'causeIdentifiee', 'consequence', 'priorite'],
          },
        },
        recommandations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              niveau: { type: 'string', enum: ['acteur', 'filiere', 'ecosysteme'] },
              problemeCible: { type: 'string' },
              actionProposee: { type: 'string' },
              acteursConcernes: { type: 'array', items: { type: 'string' } },
              synergieRecherchee: { type: 'string' },
              resultatAttendu: { type: 'string' },
              indicateurSuivi: { type: 'string' },
              priorite: { type: 'string', enum: ['Haute', 'Moyenne', 'Long terme'] },
              evidenceStatus: { type: 'string' },
            },
            required: ['niveau', 'problemeCible', 'actionProposee', 'indicateurSuivi', 'priorite'],
          },
        },
        donneesManquantes: { type: 'array', items: { type: 'string' } },
      },
    },
  },
  required: ['summary', 'patch'],
};

/**
 * 1. Collecte automatisée sur Internet (fetch direct sécurisé + Google Search Grounding + Extraction structurée)
 */
export async function runAutomatedWebCollection(params: {
  dossier: ValueChainDossier;
  queries?: string[];
  targetUrls?: string[];
  model?: SupportedGeminiModel;
}): Promise<{
  dossier: ValueChainDossier;
  run: WebCollectionRun;
  extractedSummary: string[];
}> {
  const startedAt = new Date().toISOString();
  const filiere = params.dossier.partie1.identification.filiereEtudiee;
  const territoire = params.dossier.partie1.identification.territoire;
  const periode = params.dossier.partie1.identification.periodeReference;

  // Génère automatiquement des requêtes pertinentes à partir des maillons manquants si aucune n'est fournie
  const autoQueries = params.dossier.gaps
    .filter((g) => !g.resolved && g.suggestedWebQuery)
    .slice(0, 3)
    .map((g) => g.suggestedWebQuery);

  const queries =
    params.queries && params.queries.length > 0
      ? params.queries
      : autoQueries.length > 0
      ? autoQueries
      : [
          `"${filiere}" ${territoire} chaîne de valeur acteurs financement ${periode}`,
          `"${filiere}" ${territoire} subventions institutions partenariats synergies`,
        ];

  const urlsToFetch = Array.from(new Set((params.targetUrls || []).map((u) => u.trim()).filter(Boolean))).slice(0, 8);

  // Étape 1 : Récupération HTTP directe côté serveur des URLs explicites (sans simulation)
  const scrapedResults: ScrapedPageResult[] = await Promise.all(urlsToFetch.map((u) => fetchPublicWebPage(u)));

  const urlsSucceeded = scrapedResults.filter((r) => r.ok).map((r) => r.url);
  const urlsFailed = scrapedResults
    .filter((r) => !r.ok)
    .map((r) => ({ url: r.url, reason: r.error || 'Échec de récupération' }));

  const scrapedDocs: CollectedSourceDocument[] = scrapedResults
    .filter((r) => r.ok && r.textExcerpt)
    .map((r) => ({
      id: `doc-scrape-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: r.title || r.url,
      url: r.url,
      sourceType: 'web_page',
      retrievedAt: r.fetchedAt,
      excerpt: (r.textExcerpt || '').slice(0, 1200),
      reliability: 'moyenne',
      citationsCount: 1,
      tags: [filiere, territoire],
    }));

  // Si GEMINI_API_KEY est absente, on enregistre honnêtement les pages récupérées sans inventer d'extraction LLM
  if (!isGeminiConfigured()) {
    const completedAt = new Date().toISOString();
    const run: WebCollectionRun = {
      id: `run-${Date.now()}`,
      startedAt,
      completedAt,
      queries,
      urlsAttempted: urlsToFetch,
      urlsSucceeded,
      urlsFailed,
      engine: 'direct_http_fetch',
      itemsExtracted: scrapedDocs.length,
      contradictionsFound: 0,
      summary:
        scrapedDocs.length > 0
          ? `${scrapedDocs.length} page(s) récupérée(s) directement. Configurez GEMINI_API_KEY dans .env pour activer la recherche Google Search Grounding et l'extraction structurée automatique.`
          : `Collecte limitée : GEMINI_API_KEY non configurée dans .env (et ${urlsFailed.length} URL(s) en échec).`,
      error: 'GEMINI_API_KEY non configurée : mode Google Search Grounding inactif.',
    };

    const { dossier: updated, summary } = applyAgentPatchToDossier(
      { ...params.dossier, collectionRuns: [run, ...params.dossier.collectionRuns] },
      {},
      scrapedDocs
    );
    return { dossier: updated, run, extractedSummary: summary };
  }

  // Étape 2 : Recherche web via Gemini Interactions API + Google Search & URL Context
  const ai = createGenAIClient();
  const model = params.model || DEFAULT_MODEL;

  const scrapedContextText = scrapedResults
    .filter((r) => r.ok && r.textExcerpt)
    .map((r) => `--- SOURCE SCRAPÉE: ${r.title} (${r.url}) ---\n${r.textExcerpt?.slice(0, 3500)}`)
    .join('\n\n');

  const researchPrompt = `Tu dois mener une recherche factuelle et documentée sur Internet pour le dossier ICC suivant :
Filière : ${filiere}
Territoire : ${territoire}
Période de référence : ${periode}

Contexte actuel du dossier :
${buildDossierContextDigest(params.dossier)}

Requêtes de recherche prioritaires à explorer sur le web :
${queries.map((q, i) => `${i + 1}. ${q}`).join('\n')}

${urlsToFetch.length > 0 ? `URLs cibles à analyser également :\n${urlsToFetch.join('\n')}` : ''}

${scrapedContextText ? `Contenu textuel déjà extrait des pages cibles :\n${scrapedContextText}` : ''}

Mission :
1. Effectue des recherches Google ciblées pour trouver des faits documentés (acteurs réels, étapes de la chaîne de valeur, relations documentées, financements annoncés/accordés/décaissés avec montants/devises/périodes exactes, synergies existantes, contraintes réglementaires).
2. Cite systématiquement l'URL exacte de chaque fait trouvé.
3. N'invente AUCUN chiffre, acteur ou lien. Si une donnée est introuvable, indique explicitement qu'elle est absente.`;

  let searchInteraction: any;
  let structuredInteraction: any;
  try {
    searchInteraction = await createInteractionResilient(ai, {
      model,
      system_instruction: ICC_SYSTEM_INSTRUCTION,
      input: researchPrompt,
      tools: [{ type: 'google_search' }, { type: 'url_context' }],
    });

    const groundedNotes = searchInteraction.output_text || '';
    const discoveredUrls = extractUrlsFromInteractionSteps(searchInteraction.steps as any[]);

    // Étape 3 : Structuration JSON stricte vers le template en 9 parties
    const extractionPrompt = `À partir EXCLUSIVEMENT des notes de recherche sourcées ci-dessous et des extraits scrapés (sans rien inventer), génère un patch JSON structuré conforme au schéma pour enrichir le dossier ICC "${filiere}" (${territoire}).

Notes de recherche Google Search & URL Context :
${groundedNotes}

URLs vérifiées observées dans les étapes d'outil :
${discoveredUrls.join('\n') || 'Aucune URL supplémentaire'}

Rappels impératifs :
- Chaque élément extrait doit avoir son "evidenceStatus" exact ("Fait documenté" uniquement si une source URL/document précise l'atteste, sinon "Déclaration d'acteur" ou "Hypothèse à vérifier") et ses "sources" avec l'URL exacte.
- Pour "matriceFluxFinanciers", distingue impérativement "financement", "revenu", "budget_previsionnel", "depense_realisee", "investissement", "chiffre_affaires", avec "uniteMonetaire", "periode", "statut", et "isObservedVsEstimate". Si le montant n'est pas communiqué dans la source, mets null.`;

    structuredInteraction = await createInteractionResilient(ai, {
      model,
      system_instruction: ICC_SYSTEM_INSTRUCTION,
      input: extractionPrompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: PATCH_EXTRACTION_SCHEMA,
      },
    });
  } catch (err: any) {
    const completedAt = new Date().toISOString();
    const errText = err?.message || 'Erreur API Gemini';
    const isQuota = isQuotaOrRateLimitError(err);
    const run: WebCollectionRun = {
      id: `run-${Date.now()}`,
      startedAt,
      completedAt,
      queries,
      urlsAttempted: urlsToFetch,
      urlsSucceeded,
      urlsFailed,
      engine: 'direct_http_fetch',
      itemsExtracted: scrapedDocs.length,
      contradictionsFound: 0,
      summary: isQuota
        ? `Quota Gemini API dépassé (429). Mode repli HTTP direct : ${urlsSucceeded.length} URL(s) récupérée(s), ${urlsFailed.length} en échec.`
        : `Collecte Gemini interrompue (${errText}). Repli HTTP direct : ${urlsSucceeded.length} URL(s) récupérée(s).`,
      error: errText,
    };

    const { dossier: updated, summary } = applyAgentPatchToDossier(
      { ...params.dossier, collectionRuns: [run, ...params.dossier.collectionRuns] },
      {},
      scrapedDocs
    );
    const finalFallbackDossier = refreshDossierMetrics({
      ...updated,
      chatHistory: [
        ...updated.chatHistory,
        {
          id: `msg-weberr-${Date.now()}`,
          sender: 'agent',
          timestamp: completedAt,
          text:
            `**Collecte Internet — Repli HTTP direct**\n${run.summary}\n` +
            (urlsFailed.length > 0
              ? `\nURLs non accessibles directement : ${urlsFailed.map((f) => `${f.url} (${f.reason})`).join(' ; ')}`
              : '') +
            `\n\nVous pouvez continuer à enrichir toutes les parties via le **Chat Admin Interactif** ci-dessous ou en important un document.`,
          sources: urlsSucceeded,
          webQueriesExecuted: queries,
        },
      ],
    });
    return { dossier: finalFallbackDossier, run, extractedSummary: summary };
  }

  const discoveredUrls = extractUrlsFromInteractionSteps(searchInteraction.steps as any[]);

  const parsed = parseJsonSafe<{ summary?: string; patch?: AgentPatchPayload }>(
    structuredInteraction.output_text || ''
  );

  const webSearchDocs: CollectedSourceDocument[] = discoveredUrls.slice(0, 15).map((url) => ({
    id: `doc-gs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: url.replace(/^https?:\/\//, '').split('/')[0],
    url,
    sourceType: 'web_search',
    retrievedAt: new Date().toISOString(),
    excerpt: `Source identifiée par Google Search Grounding lors de la collecte sur "${filiere}".`,
    reliability: 'haute',
    citationsCount: 1,
    tags: [filiere, territoire],
  }));

  const patch = parsed?.patch || {};
  const { dossier: updatedDossier, summary } = applyAgentPatchToDossier(
    params.dossier,
    patch,
    [...scrapedDocs, ...webSearchDocs]
  );

  const itemsExtracted =
    (patch.etapes?.length || 0) +
    (patch.fonctionsTransversales?.length || 0) +
    (patch.fichesActeurs?.length || 0) +
    (patch.matriceInteractions?.length || 0) +
    (patch.matriceFluxFinanciers?.length || 0) +
    (patch.fichesSynergies?.length || 0);

  const completedAt = new Date().toISOString();
  const run: WebCollectionRun = {
    id: `run-${Date.now()}`,
    startedAt,
    completedAt,
    queries,
    urlsAttempted: urlsToFetch,
    urlsSucceeded: Array.from(new Set([...urlsSucceeded, ...discoveredUrls])),
    urlsFailed,
    engine: 'gemini_google_search',
    itemsExtracted,
    contradictionsFound: patch.contradictions?.length || 0,
    summary:
      parsed?.summary ||
      `Collecte terminée (${itemsExtracted} éléments extraits, ${discoveredUrls.length} sources web identifiées).`,
  };

  const finalDossier = refreshDossierMetrics({
    ...updatedDossier,
    collectionRuns: [run, ...updatedDossier.collectionRuns],
    chatHistory: [
      ...updatedDossier.chatHistory,
      {
        id: `msg-web-${Date.now()}`,
        sender: 'agent',
        timestamp: completedAt,
        text: `**Collecte Internet automatisée terminée**\n${run.summary}${
          summary.length > 0 ? `\n\nMises à jour appliquées :\n• ${summary.join('\n• ')}` : ''
        }`,
        sources: run.urlsSucceeded.slice(0, 8),
        appliedUpdatesSummary: summary,
        webQueriesExecuted: queries,
        suggestedQuestions: updatedDossier.gaps
          .filter((g) => !g.resolved)
          .slice(0, 3)
          .map((g) => g.adminQuestion),
      },
    ],
  });

  return {
    dossier: finalDossier,
    run,
    extractedSummary: summary,
  };
}

/**
 * 2. Ingestion d'un document fourni par l'admin (texte, markdown, extrait PDF/CSV)
 */
export async function ingestDocumentText(params: {
  dossier: ValueChainDossier;
  title: string;
  content: string;
  sourceReference?: string;
  model?: SupportedGeminiModel;
}): Promise<{ dossier: ValueChainDossier; summary: string[] }> {
  const cleanContent = params.content.trim();
  const sourceLabel = params.sourceReference?.trim() || params.title.trim();

  const doc: CollectedSourceDocument = {
    id: `doc-up-${Date.now()}`,
    title: params.title.trim(),
    sourceType: 'uploaded_document',
    retrievedAt: new Date().toISOString(),
    excerpt: cleanContent.slice(0, 1500),
    reliability: 'haute',
    citationsCount: 1,
    tags: [params.dossier.partie1.identification.filiereEtudiee],
  };

  if (!isGeminiConfigured()) {
    const { dossier: updated, summary } = applyAgentPatchToDossier(params.dossier, {}, [doc]);
    return {
      dossier: {
        ...updated,
        chatHistory: [
          ...updated.chatHistory,
          {
            id: `msg-doc-${Date.now()}`,
            sender: 'agent',
            timestamp: new Date().toISOString(),
            text: `Document « ${params.title} » archivé dans les sources du dossier. Configurez GEMINI_API_KEY pour l'extraction sémantique automatique de ses tableaux, acteurs et flux.`,
            sources: [sourceLabel],
          },
        ],
      },
      summary: [...summary, `Document "${params.title}" ajouté aux sources`],
    };
  }

  const ai = createGenAIClient();
  const prompt = `Analyse le document fourni par l'administrateur ci-dessous pour le dossier "${params.dossier.partie1.identification.filiereEtudiee}" (${params.dossier.partie1.identification.territoire}).

Référence du document : ${sourceLabel}

Contenu du document :
"""
${cleanContent.slice(0, 24000)}
"""

Extrais uniquement les faits présents dans ce document (acteurs, étapes de chaîne de valeur, relations, montants financiers avec devise/période/statut exact, synergies, contraintes) en citant "${sourceLabel}" (et la section/page si présente dans le texte) et en qualifiant chaque fait ("Fait documenté"). Signale toute contradiction avec le dossier existant :
${buildDossierContextDigest(params.dossier)}`;

  const interaction = await ai.interactions.create({
    model: params.model || DEFAULT_MODEL,
    system_instruction: ICC_SYSTEM_INSTRUCTION,
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: PATCH_EXTRACTION_SCHEMA,
    },
  });

  const parsed = parseJsonSafe<{ summary?: string; patch?: AgentPatchPayload }>(interaction.output_text || '');
  const patch = parsed?.patch || {};
  const { dossier: updated, summary } = applyAgentPatchToDossier(params.dossier, patch, [doc]);

  return {
    dossier: {
      ...updated,
      chatHistory: [
        ...updated.chatHistory,
        {
          id: `msg-doc-${Date.now()}`,
          sender: 'agent',
          timestamp: new Date().toISOString(),
          text: `Document « ${params.title} » analysé.\n${parsed?.summary || ''}${
            summary.length ? `\n\nÉléments intégrés :\n• ${summary.join('\n• ')}` : ''
          }`,
          sources: [sourceLabel],
          appliedUpdatesSummary: summary,
          evidenceStatus: 'Fait documenté',
        },
      ],
    },
    summary,
  };
}

/**
 * 3. Chat interactif avec l'administrateur :
 *    - Capture les connaissances terrain de l'admin (qualifiées "Déclaration d'acteur" ou "Fait documenté" si source fournie)
 *    - Peut déclencher une vérification Google Search à la demande
 *    - Pose des questions proactives ciblées sur les maillons manquants (gaps)
 */
export async function processAdminChatTurn(params: {
  dossier: ValueChainDossier;
  message: string;
  adminAuthor?: string;
  allowWebLookup?: boolean;
  model?: SupportedGeminiModel;
}): Promise<{
  dossier: ValueChainDossier;
  replyMessage: AgentChatMessage;
}> {
  const now = new Date().toISOString();
  const adminAuthor = params.adminAuthor || 'Administrateur ICC';
  const adminMsg: AgentChatMessage = {
    id: `msg-adm-${Date.now()}`,
    sender: 'admin',
    timestamp: now,
    text: params.message.trim(),
  };

  // Helper de repli déterministe pour le Chat Admin (si GEMINI_API_KEY absente ou quota 429)
  const runDeterministicChatFallback = (reasonNote: string): {
    dossier: ValueChainDossier;
    replyMessage: AgentChatMessage;
  } => {
    const adminSourceDoc: CollectedSourceDocument = {
      id: `doc-chat-${Date.now()}`,
      title: `Déclaration Admin (${now.slice(0, 10)})`,
      sourceType: 'admin_chat',
      retrievedAt: now,
      excerpt: params.message.trim().slice(0, 1000),
      reliability: 'moyenne',
      citationsCount: 1,
    };

    const { patch, notes } = parseAdminMessageDeterministically(
      params.message,
      adminAuthor,
      params.dossier
    );
    const { dossier: patched, summary } = applyAgentPatchToDossier(
      params.dossier,
      patch,
      [adminSourceDoc]
    );

    const nextGaps = patched.gaps.filter((g) => !g.resolved).slice(0, 3);
    const hasStructuredExtraction = summary.length > 0 || notes.length > 0;
    const replyMessage: AgentChatMessage = {
      id: `msg-agent-${Date.now()}`,
      sender: 'agent',
      timestamp: new Date().toISOString(),
      evidenceStatus: hasStructuredExtraction ? "Déclaration d'acteur" : 'Hypothèse à vérifier',
      sources: [`Chat Admin (${adminAuthor})`],
      appliedUpdatesSummary: summary,
      text:
        (hasStructuredExtraction
          ? `Apports intégrés dans le dossier (${summary.join(' · ')}). Complétude : **${patched.completenessScore}%**.\n`
          : `Message enregistré comme **Déclaration d'acteur** (${adminAuthor}).\n`) +
        `${reasonNote}\n\n` +
        (nextGaps.length > 0
          ? `Prochaines questions prioritaires :\n${nextGaps
              .map((g, i) => `${i + 1}. [${g.section}] ${g.adminQuestion}`)
              .join('\n')}`
          : 'Les 9 parties principales sont désormais renseignées. Vous pouvez lancer « Synthétiser (7–9) ».'),
      suggestedQuestions: nextGaps.map((g) => g.adminQuestion),
    };

    const finalDossier = refreshDossierMetrics({
      ...patched,
      chatHistory: [...patched.chatHistory, adminMsg, replyMessage],
    });
    return { dossier: finalDossier, replyMessage };
  };

  if (!isGeminiConfigured()) {
    return runDeterministicChatFallback(
      'Mode structuré local actif (GEMINI_API_KEY non configurée). Astuce : utilisez des lignes préfixées `Définition : ...`, `Étape : ...`, `Acteur : ...`, `Interaction : A -> B | ...`, `Flux : ...`, `Synergie : ...`, `Force : ...`, `Enjeu : ...`, `Recommandation : ...`.'
    );
  }

  const ai = createGenAIClient();
  const model = params.model || DEFAULT_MODEL;
  const recentHistory = params.dossier.chatHistory
    .slice(-8)
    .map((m) => `${m.sender.toUpperCase()}: ${m.text}`)
    .join('\n\n');

  const chatSchema = {
    type: 'object',
    properties: {
      replyText: {
        type: 'string',
        description:
          'Réponse conversationnelle claire en français à l’administrateur : confirme ce qui est enregistré avec son statut de qualification, signale d’éventuelles contradictions ou imprécisions économiques, puis pose 1 à 2 questions précises pour combler les maillons manquants.',
      },
      defaultEvidenceStatus: {
        type: 'string',
        enum: [
          'Fait documenté',
          "Déclaration d'acteur",
          'Interprétation analytique',
          'Hypothèse à vérifier',
        ],
      },
      followUpQuestions: {
        type: 'array',
        items: { type: 'string' },
      },
      patch: PATCH_EXTRACTION_SCHEMA.properties.patch,
    },
    required: ['replyText', 'defaultEvidenceStatus', 'followUpQuestions', 'patch'],
  };

  let webResearchNotes = '';
  let webUrls: string[] = [];
  let response: any;

  try {
    if (params.allowWebLookup) {
      const searchResp = await createInteractionResilient(ai, {
        model,
        system_instruction: ICC_SYSTEM_INSTRUCTION,
        input: `L'administrateur pose/apporte ceci pour "${params.dossier.partie1.identification.filiereEtudiee}" (${params.dossier.partie1.identification.territoire}) :
"${params.message}"
Si une recherche web permet de vérifier ou documenter des faits cités, recherche-les et cite les URLs exactes.`,
        tools: [{ type: 'google_search' }],
      });
      webResearchNotes = searchResp.output_text || '';
      webUrls = extractUrlsFromInteractionSteps(searchResp.steps as any[]);
    }

    const structuredChatInput = `Contexte actuel du dossier ICC :
${buildDossierContextDigest(params.dossier)}

Historique récent du chat admin :
${recentHistory}

Nouveau message de l'administrateur (${adminAuthor}) :
"${params.message}"

${webResearchNotes ? `Vérification web complémentaire :\n${webResearchNotes}\nURLs trouvées : ${webUrls.join(', ')}` : ''}

Consignes :
1. Extrais toute information nouvelle fiable apportée par l'administrateur dans "patch".
   - Si l'admin cite une source documentaire officielle ou une URL vérifiée -> "Fait documenté" (et source explicite).
   - Si l'admin donne une information issue de son expertise/terrain sans document joint -> "Déclaration d'acteur" avec source "Chat Admin (${adminAuthor}, ${now.slice(0, 10)})".
2. Si l'admin donne un montant financier sans préciser s'il est sollicité/annoncé/accordé/décaissé ou sans période/devise, signale-le poliment et demande la précision.
3. Si une affirmation contredit une donnée déjà documentée, ajoute une entrée dans "patch.contradictions".
4. Dans "replyText" et "followUpQuestions", pose les questions les plus utiles parmi les "topGaps" pour faire progresser le dossier vers 100%.`;

    response = await createInteractionResilient(ai, {
      model,
      system_instruction: ICC_SYSTEM_INSTRUCTION,
      input: structuredChatInput,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: chatSchema,
      },
    });
  } catch (err: any) {
    const reason = isQuotaOrRateLimitError(err)
      ? 'Note : Quota Gemini API saturé (429) — bascule automatique sur le parseur structuré déterministe.'
      : `Note : Appel Gemini indisponible (${err?.message || 'erreur'}) — bascule sur le parseur structuré local.`;
    return runDeterministicChatFallback(reason);
  }

  const parsed = parseJsonSafe<{
    replyText?: string;
    defaultEvidenceStatus?: EvidenceStatus;
    followUpQuestions?: string[];
    patch?: AgentPatchPayload;
  }>(response.output_text || '');

  const chatDoc: CollectedSourceDocument = {
    id: `doc-chat-${Date.now()}`,
    title: `Échange Admin — ${adminAuthor} (${now.slice(0, 10)})`,
    sourceType: 'admin_chat',
    retrievedAt: now,
    excerpt: params.message.trim().slice(0, 1000),
    reliability: 'moyenne',
    citationsCount: 1,
  };

  const webDocs: CollectedSourceDocument[] = webUrls.slice(0, 6).map((url) => ({
    id: `doc-chatweb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title: url.replace(/^https?:\/\//, '').split('/')[0],
    url,
    sourceType: 'web_search',
    retrievedAt: now,
    excerpt: `Vérifié via Google Search pendant le chat admin.`,
    reliability: 'haute',
    citationsCount: 1,
  }));

  const patch = parsed?.patch || {};
  const { dossier: patchedDossier, summary } = applyAgentPatchToDossier(
    params.dossier,
    patch,
    [chatDoc, ...webDocs]
  );

  const replyMessage: AgentChatMessage = {
    id: `msg-agent-${Date.now()}`,
    sender: 'agent',
    timestamp: new Date().toISOString(),
    text:
      parsed?.replyText ||
      response.output_text ||
      'Information prise en compte. Quelle autre précision souhaitez-vous apporter ?',
    evidenceStatus: parsed?.defaultEvidenceStatus || "Déclaration d'acteur",
    sources: webUrls.length > 0 ? webUrls : [`Chat Admin (${adminAuthor})`],
    appliedUpdatesSummary: summary,
    suggestedQuestions:
      parsed?.followUpQuestions && parsed.followUpQuestions.length > 0
        ? parsed.followUpQuestions
        : patchedDossier.gaps
            .filter((g) => !g.resolved)
            .slice(0, 3)
            .map((g) => g.adminQuestion),
  };

  const finalDossier = refreshDossierMetrics({
    ...patchedDossier,
    chatHistory: [...patchedDossier.chatHistory, adminMsg, replyMessage],
  });

  return {
    dossier: finalDossier,
    replyMessage,
  };
}

/**
 * 4. Synthèse stratégique (Parties 5.3, 7, 8 et 9) strictement ancrée dans les données collectées.
 */
export async function synthesizeDossierAnalysis(params: {
  dossier: ValueChainDossier;
  model?: SupportedGeminiModel;
}): Promise<{ dossier: ValueChainDossier; summary: string[] }> {
  const applyDeterministicFallback = (notice: string): { dossier: ValueChainDossier; summary: string[] } => {
    const det = buildDeterministicSynthesis(params.dossier);
    let next: ValueChainDossier = {
      ...params.dossier,
      partie5: {
        ...params.dossier.partie5,
        circulationValeur: det.circulationValeur,
      },
    };
    const merged = applyAgentPatchToDossier(next, det.patch);
    next = refreshDossierMetrics({
      ...merged.dossier,
      chatHistory: [
        ...merged.dossier.chatHistory,
        {
          id: `msg-synth-${Date.now()}`,
          sender: 'agent',
          timestamp: new Date().toISOString(),
          text: `Synthèse stratégique (Parties 5.3 et 9) générée en mode déterministe à partir des preuves enregistrées.\n${notice}\nComplétude actuelle : **${merged.dossier.completenessScore}%**.`,
          evidenceStatus: 'Interprétation analytique',
          appliedUpdatesSummary: ['Partie 5.3 Circulation de la valeur', ...merged.summary],
        },
      ],
    });
    return { dossier: next, summary: ['Partie 5.3 Circulation de la valeur', ...merged.summary] };
  };

  if (!isGeminiConfigured()) {
    return applyDeterministicFallback('GEMINI_API_KEY non configurée : synthèse assemblée sans appel LLM.');
  }

  const ai = createGenAIClient();
  const model = params.model || DEFAULT_MODEL;

  const synthesisSchema = {
    type: 'object',
    properties: {
      circulationValeur: {
        type: 'object',
        properties: {
          ouValeurEstCreee: { type: 'string' },
          ouValeurEstTransformee: { type: 'string' },
          quiCapteValeur: { type: 'string' },
          quiSupporteCoutsEtRisques: { type: 'string' },
          pouvoirNegociation: { type: 'string' },
          retentionFiliereVsFuite: { type: 'string' },
          desequilibresContributionRemuneration: { type: 'string' },
          analyseQualitativeNote: { type: 'string' },
        },
      },
      forces: { type: 'array', items: { type: 'string' } },
      opportunitesSynergies: { type: 'array', items: { type: 'string' } },
      enjeuxPrioritaires: PATCH_EXTRACTION_SCHEMA.properties.patch.properties.enjeuxPrioritaires,
      recommandations: PATCH_EXTRACTION_SCHEMA.properties.patch.properties.recommandations,
      partie9: {
        type: 'object',
        properties: {
          q1FonctionnementReel: { type: 'string' },
          q2ActeursStructurants: { type: 'string' },
          q3PrincipalesInteractions: { type: 'string' },
          q4CirculationFinancementsRevenus: { type: 'string' },
          q5CreationEtCaptationValeur: { type: 'string' },
          q6SynergiesPerformance: { type: 'string' },
          q7ModelesReussite: { type: 'string' },
          q8PrincipauxBlocages: { type: 'string' },
          q9OpportunitesCooperation: { type: 'string' },
          q10ActionsRenforcementDurable: { type: 'string' },
          representationSynthetique: { type: 'string' },
        },
      },
    },
  };

  const dossierPayload = {
    partie1: params.dossier.partie1,
    partie2: params.dossier.partie2,
    partie3: {
      fichesActeurs: params.dossier.partie3.fichesActeurs.slice(0, 50),
      synthesePositionnement: params.dossier.partie3.synthesePositionnement,
    },
    partie4: params.dossier.partie4,
    partie5: {
      matriceFluxFinanciers: params.dossier.partie5.matriceFluxFinanciers,
      agregatsStrictsNonMelanges: summarizeFinancialFlowsSafely(params.dossier.partie5.matriceFluxFinanciers),
    },
    partie6: params.dossier.partie6,
    contradictions: params.dossier.contradictions,
    gaps: params.dossier.gaps.filter((g) => !g.resolved),
  };

  let interaction: any;
  try {
    interaction = await createInteractionResilient(ai, {
      model,
      system_instruction: ICC_SYSTEM_INSTRUCTION,
      input: `Produis la synthèse stratégique complète (Parties 5.3, 7, 8.3 et Partie 9 — 10 questions + représentation synthétique en texte/ASCII ou Mermaid) STRICTEMENT à partir des faits et déclarations contenus dans le dossier JSON ci-dessous.
Si une dimension manque de preuves, indique explicitement "Information absente ou insuffisante pour conclure" au lieu d'inventer.
Ne jamais additionner des flux financiers de nature différente.

Dossier :
${JSON.stringify(dossierPayload)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: synthesisSchema,
      },
    });
  } catch (err: any) {
    const notice = isQuotaOrRateLimitError(err)
      ? 'Quota Gemini API saturé (429) — synthèse assemblée localement sans inventer de faits.'
      : `Appel Gemini indisponible (${err?.message || 'erreur'}) — synthèse assemblée localement.`;
    return applyDeterministicFallback(notice);
  }

  const parsed = parseJsonSafe<any>(interaction.output_text || '');
  if (!parsed) {
    throw new Error('Impossible de parser la synthèse structurée renvoyée par Gemini.');
  }

  let next: ValueChainDossier = { ...params.dossier };
  const summary: string[] = [];

  if (parsed.circulationValeur) {
    const cv = parsed.circulationValeur;
    const mk = (val?: string) => ({
      value: val || '',
      status: val ? ('Interprétation analytique' as EvidenceStatus) : ('Information absente' as EvidenceStatus),
      sources: ['Synthèse analytique du dossier'],
    });
    next.partie5 = {
      ...next.partie5,
      circulationValeur: {
        ouValeurEstCreee: mk(cv.ouValeurEstCreee),
        ouValeurEstTransformee: mk(cv.ouValeurEstTransformee),
        quiCapteValeur: mk(cv.quiCapteValeur),
        quiSupporteCoutsEtRisques: mk(cv.quiSupporteCoutsEtRisques),
        pouvoirNegociation: mk(cv.pouvoirNegociation),
        retentionFiliereVsFuite: mk(cv.retentionFiliereVsFuite),
        desequilibresContributionRemuneration: mk(cv.desequilibresContributionRemuneration),
        analyseQuantitativeNote:
          next.partie5.matriceFluxFinanciers.length > 0
            ? `${next.partie5.matriceFluxFinanciers.length} flux recensés (agrégats strictement séparés par nature, devise et statut).`
            : 'Données quantitatives insuffisantes (aucun chiffre artificiel produit).',
        analyseQualitativeNote: cv.analyseQualitativeNote || '',
      },
    };
    summary.push('Partie 5.3 Circulation de la valeur synthétisée');
  }

  const patchResult = applyAgentPatchToDossier(next, {
    forces: Array.isArray(parsed.forces)
      ? { value: parsed.forces, status: 'Interprétation analytique', sources: ['Synthèse dossier'] }
      : undefined,
    opportunitesSynergies: Array.isArray(parsed.opportunitesSynergies)
      ? { value: parsed.opportunitesSynergies, status: 'Interprétation analytique', sources: ['Synthèse dossier'] }
      : undefined,
    enjeuxPrioritaires: parsed.enjeuxPrioritaires,
    recommandations: parsed.recommandations,
    partie9: parsed.partie9
      ? {
          ...parsed.partie9,
          evidenceStatus: 'Interprétation analytique',
        }
      : undefined,
  });

  next = patchResult.dossier;
  summary.push(...patchResult.summary);

  next = refreshDossierMetrics({
    ...next,
    chatHistory: [
      ...next.chatHistory,
      {
        id: `msg-synth-${Date.now()}`,
        sender: 'agent',
        timestamp: new Date().toISOString(),
        text: `Synthèse stratégique (Parties 5.3, 7, 8 et 9) actualisée à partir des preuves du dossier.\nComplétude actuelle : **${next.completenessScore}%**.`,
        evidenceStatus: 'Interprétation analytique',
        appliedUpdatesSummary: summary,
      },
    ],
  });

  return { dossier: next, summary };
}
