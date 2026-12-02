import crypto from 'crypto';
import {
  EcosystemNews,
  ICCActor,
  ICCSector,
  ProjectEvent,
  WebSource,
} from '../../src/models/types';
import {
  DiscoveredSourceCandidate,
  KeywordRule,
  WebSignalItem,
  WebWatchExecutionOutput,
  WebWatchRunReport,
  WebWatchState,
} from '../../src/models/webWatchTypes';
import { valueChainRepo } from '../repositories/valueChainRepository';
import { strategyRepo } from '../repositories/strategyRepository';
import { WebWatchRepository, webWatchRepo } from '../repositories/webWatchRepository';
import { applyAgentPatchToDossier } from './valueChainDossierEngine';
import {
  extractReadableTextFromHtml,
  fetchPublicWebPage,
  validatePublicHttpUrl,
} from './webScraperService';
import {
  EXPANSIVE_ICC_WEB_SOURCES,
  SECTOR_KEYWORD_HINTS,
} from './webWatchCatalog';

export interface ParsedFeedEntry {
  title: string;
  link: string;
  summary: string;
  publishedAt: string;
}

function stripXmlCdataAndTags(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagContent(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(re);
  return match ? stripXmlCdataAndTags(match[1]) : '';
}

/**
 * Parseur XML léger RSS 2.0 / Atom sans dépendance externe et 0 coût LLM.
 */
export function parseRssOrAtomItems(xmlText: string, baseUrl: string): ParsedFeedEntry[] {
  const items: ParsedFeedEntry[] = [];
  const itemMatches = xmlText.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];

  for (const block of itemMatches.slice(0, 20)) {
    const title = extractTagContent(block, 'title');
    let link = extractTagContent(block, 'link');
    if (!link) {
      const atomHref = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (atomHref) link = atomHref[1].trim();
    }
    if (!link) link = baseUrl;

    const rawDesc =
      extractTagContent(block, 'description') ||
      extractTagContent(block, 'summary') ||
      extractTagContent(block, 'content');
    const pubRaw =
      extractTagContent(block, 'pubDate') ||
      extractTagContent(block, 'updated') ||
      extractTagContent(block, 'published');

    let publishedAt = new Date().toISOString().slice(0, 10);
    if (pubRaw) {
      const parsedDate = new Date(pubRaw);
      if (!Number.isNaN(parsedDate.getTime())) {
        publishedAt = parsedDate.toISOString().slice(0, 10);
      }
    }

    if (title || rawDesc) {
      items.push({
        title: title || rawDesc.slice(0, 90),
        link,
        summary: (rawDesc || title).slice(0, 360),
        publishedAt,
      });
    }
  }

  return items;
}

export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s"'<>)\]]+/gi) || [];
  return Array.from(
    new Set(
      matches
        .map((u) => u.replace(/[.,;:!?]+$/, '').trim())
        .filter((u) => u.length >= 10)
    )
  );
}

function normalizeDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function isIgnoredAssetOrNoiseUrl(rawUrl: string): boolean {
  const lower = rawUrl.toLowerCase();
  if (
    /\.(jpg|jpeg|png|gif|svg|webp|ico|css|js|woff2?|ttf|mp4|mp3|zip)(\?|$)/i.test(lower)
  ) {
    return true;
  }
  const domain = normalizeDomain(rawUrl);
  return (
    !domain ||
    domain === 'localhost' ||
    domain === 'example.org' ||
    domain === 'example.com' ||
    domain.includes('w3.org') ||
    domain.includes('schema.org') ||
    domain.includes('aistudio.google.com') ||
    domain.includes('ai.dev')
  );
}

export function detectKeywordsAndSectors(
  text: string,
  keywordRules: KeywordRule[],
  fallbackSectors: ICCSector[] = []
): {
  matchedKeywords: string[];
  sectors: ICCSector[];
  category: EcosystemNews['category'];
  monetaryMentions: string[];
} {
  const lower = text.toLowerCase();
  const matchedKeywords = new Set<string>();
  const matchedSectors = new Set<ICCSector>();

  for (const rule of keywordRules) {
    const kwLower = rule.keyword.toLowerCase().trim();
    if (kwLower && lower.includes(kwLower)) {
      matchedKeywords.add(rule.keyword);
      rule.sectors.forEach((s) => matchedSectors.add(s));
    }
  }

  for (const hint of SECTOR_KEYWORD_HINTS) {
    for (const term of hint.terms) {
      if (lower.includes(term.toLowerCase())) {
        matchedKeywords.add(term);
        matchedSectors.add(hint.sector);
      }
    }
  }

  if (matchedSectors.size === 0) {
    fallbackSectors.forEach((s) => matchedSectors.add(s));
  }

  // Catégorisation déterministe
  let category: EcosystemNews['category'] = 'Politique culturelle';
  if (lower.includes('appel à projet') || lower.includes('appel à candidature') || lower.includes('résidence')) {
    category = 'Appel à projets';
  } else if (
    lower.includes('subvention') ||
    lower.includes('fonds') ||
    lower.includes('bourse') ||
    lower.includes('financement') ||
    lower.includes('fgic')
  ) {
    category = 'Opportunité de financement';
  } else if (lower.includes('festival') || lower.includes('biennale') || lower.includes('exposition') || lower.includes('concert')) {
    category = 'Événement / Festival';
  } else if (lower.includes('étude') || lower.includes('rapport') || lower.includes('enquête') || lower.includes('statistique')) {
    category = 'Étude / Rapport';
  }

  // Extraction d'éventuelles mentions monétaires (sans fabriquer)
  const monetaryMatches = text.match(/\b\d[\d\s.,]{1,12}\s?(?:TND|DT|EUR|€|USD|\$|M\s?TND|MD)\b/gi) || [];
  const monetaryMentions = Array.from(new Set(monetaryMatches.map((m) => m.replace(/\s+/g, ' ').trim()))).slice(0, 5);

  return {
    matchedKeywords: Array.from(matchedKeywords),
    sectors: Array.from(matchedSectors),
    category,
    monetaryMentions,
  };
}

/**
 * Fusionne de façon idempotente des sources entrantes + le catalogue élargi ICC (16 sources).
 */
export function mergeSourcesCatalog(
  existing: WebSource[],
  incoming: WebSource[] = [],
  includeExpansiveCatalog = true
): WebSource[] {
  const byUrlOrId = new Map<string, WebSource>();
  const normalizeUrlKey = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();

  for (const s of existing) {
    byUrlOrId.set(normalizeUrlKey(s.url), s);
  }

  const candidates = includeExpansiveCatalog
    ? [...incoming, ...EXPANSIVE_ICC_WEB_SOURCES]
    : [...incoming];

  for (const cand of candidates) {
    const key = normalizeUrlKey(cand.url);
    const prev = byUrlOrId.get(key);
    if (!prev) {
      byUrlOrId.set(key, { ...cand });
    } else {
      // Ne détruit pas l'historique plus récent ; enrichit seulement les mots-clés et remplace d'éventuelles dates vides
      byUrlOrId.set(key, {
        ...prev,
        keywords: Array.from(new Set([...(prev.keywords || []), ...(cand.keywords || [])])),
      });
    }
  }

  return Array.from(byUrlOrId.values());
}

/**
 * Analyse les interactions (chat admin, dossiers, acteurs, actualités, étude Tfanen)
 * pour détecter automatiquement mots-clés émergents et nouvelles sources web (0 token LLM).
 */
export async function scanInteractionsForKeywordsAndSources(
  state: WebWatchState,
  observatorySnapshot?: {
    actors?: ICCActor[];
    news?: EcosystemNews[];
    projectsEvents?: ProjectEvent[];
  }
): Promise<{
  state: WebWatchState;
  newKeywordsCount: number;
  newSourcesCount: number;
}> {
  const now = new Date().toISOString();
  const dossiers = await valueChainRepo.listDossiers();
  const studies = await strategyRepo.listStudies();

  const interactionCorpus: Array<{
    origin: DiscoveredSourceCandidate['detectedFrom'];
    text: string;
    sectors: ICCSector[];
  }> = [];

  for (const d of dossiers) {
    for (const msg of d.chatHistory) {
      interactionCorpus.push({
        origin: 'admin_chat',
        text: msg.text,
        sectors: [],
      });
    }
    for (const doc of d.sourcesDocumentaires) {
      interactionCorpus.push({
        origin: 'dossier_doc',
        text: `${doc.title} ${doc.url || ''} ${doc.excerpt}`,
        sectors: [],
      });
    }
  }

  for (const st of studies) {
    interactionCorpus.push({
      origin: 'strategy_study',
      text: `${st.title} ${st.officialIccDefinition} ${st.officialSectors
        .map((s) => `${s.officialName} ${s.keyRoadmapMeasures.join(' ')}`)
        .join(' ')}`,
      sectors: [],
    });
  }

  for (const act of observatorySnapshot?.actors || []) {
    interactionCorpus.push({
      origin: 'actor_registry',
      text: `${act.officialName} ${act.website || ''} ${act.sourceUrl || ''} ${act.description} ${(act.activities || []).join(' ')}`,
      sectors: [act.mainSector],
    });
  }

  for (const nw of observatorySnapshot?.news || []) {
    interactionCorpus.push({
      origin: 'actor_registry',
      text: `${nw.title} ${nw.summary} ${nw.sourceUrl || ''}`,
      sectors: nw.sectors,
    });
  }

  // 1. Mise à jour des compteurs de mots-clés et découverte de nouveaux termes fréquents ICC
  const updatedKeywords = state.activeKeywords.map((k) => ({ ...k }));
  const kwIndex = new Map(updatedKeywords.map((k) => [k.keyword.toLowerCase(), k]));
  let newKeywordsCount = 0;

  const existingSourceUrls = new Set(
    state.sources.map((s) => s.url.trim().replace(/\/+$/, '').toLowerCase())
  );
  const existingSourceDomains = new Set(state.sources.map((s) => normalizeDomain(s.url)));
  const existingQueueDomains = new Set(
    state.discoveredSourcesQueue.map((q) => q.domain.toLowerCase())
  );

  const newQueueItems: DiscoveredSourceCandidate[] = [];
  const autoAddedSources: WebSource[] = [];

  for (const item of interactionCorpus) {
    const analysis = detectKeywordsAndSectors(item.text, updatedKeywords, item.sectors);
    for (const kw of analysis.matchedKeywords) {
      const existingRule = kwIndex.get(kw.toLowerCase());
      if (existingRule) {
        existingRule.hitCount += 1;
        existingRule.lastSeenAt = now;
      } else {
        newKeywordsCount++;
        const newRule: KeywordRule = {
          id: `kw-det-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          keyword: kw,
          sectors: analysis.sectors,
          origin: 'interaction_detected',
          hitCount: 1,
          lastSeenAt: now,
        };
        updatedKeywords.push(newRule);
        kwIndex.set(kw.toLowerCase(), newRule);
      }
    }

    // Détection d'URLs / sources web dans les interactions
    const urls = extractUrlsFromText(item.text);
    for (const rawUrl of urls) {
      if (isIgnoredAssetOrNoiseUrl(rawUrl)) continue;
      const check = await validatePublicHttpUrl(rawUrl);
      if (!check.valid || !check.parsed) continue;

      const cleanRootUrl = `${check.parsed.protocol}//${check.parsed.host}`;
      const normFull = rawUrl.trim().replace(/\/+$/, '').toLowerCase();
      const normRoot = cleanRootUrl.toLowerCase();
      const domain = normalizeDomain(rawUrl);

      if (
        existingSourceUrls.has(normFull) ||
        existingSourceUrls.has(normRoot) ||
        existingSourceDomains.has(domain) ||
        existingQueueDomains.has(domain)
      ) {
        continue;
      }

      existingQueueDomains.add(domain);
      const suggestedName = domain.replace(/\.(tn|org|com|net|fr)$/i, '').toUpperCase();
      const autoAdd = state.autoAddDiscoveredSources;

      const candidate: DiscoveredSourceCandidate = {
        id: `disc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        url: rawUrl,
        domain,
        suggestedName: `Source détectée (${domain})`,
        detectedFrom: item.origin,
        contextSnippet: item.text.slice(0, 180),
        matchedKeywords: analysis.matchedKeywords.slice(0, 6),
        sectors: analysis.sectors.length > 0 ? analysis.sectors : ['Tiers-lieux & Fablabs culturels'],
        detectedAt: now,
        status: autoAdd ? 'added' : 'pending',
      };
      newQueueItems.push(candidate);

      if (autoAdd) {
        existingSourceUrls.add(normFull);
        existingSourceDomains.add(domain);
        autoAddedSources.push({
          id: `ws-auto-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: `${suggestedName} (${domain})`,
          url: rawUrl,
          sourceType: rawUrl.toLowerCase().includes('feed') || rawUrl.toLowerCase().includes('rss') ? 'Flux RSS' : 'Portail institutionnel',
          sectors: candidate.sectors,
          frequency: 'Hebdomadaire',
          status: 'En attente d extraction',
          extractedCount: 0,
          notes: `Détectée automatiquement via ${item.origin}`,
          keywords: candidate.matchedKeywords,
          discoveredFrom: item.origin === 'admin_chat' ? 'interaction_chat' : 'actor_registry',
        });
      }
    }
  }

  const nextState: WebWatchState = {
    ...state,
    sources: [...state.sources, ...autoAddedSources],
    activeKeywords: updatedKeywords.sort((a, b) => b.hitCount - a.hitCount),
    discoveredSourcesQueue: [...newQueueItems, ...state.discoveredSourcesQueue].slice(0, 100),
    updatedAt: now,
  };

  return {
    state: nextState,
    newKeywordsCount,
    newSourcesCount: newQueueItems.length,
  };
}

function isSourceDueForCollection(source: WebSource, nowMs: number): boolean {
  if (!source.lastCollectionDate) return true;
  const lastMs = new Date(source.lastCollectionDate).getTime();
  if (Number.isNaN(lastMs)) return true;

  const daysSince = (nowMs - lastMs) / (1000 * 60 * 60 * 24);
  if (source.frequency === 'Quotidien') return daysSince >= 1;
  if (source.frequency === 'Hebdomadaire') return daysSince >= 7;
  if (source.frequency === 'Mensuel') return daysSince >= 30;
  return daysSince >= 7;
}

/**
 * Exécute la collecte économique (RSS/Atom + HTML + mots-clés + cache hash = 0 token LLM)
 * et alimente les autres socles : Actualités, Acteurs candidats, Dossiers Chaîne de Valeur.
 */
export async function executeEconomicWebWatch(params: {
  repo?: WebWatchRepository;
  trigger: WebWatchRunReport['trigger'];
  force?: boolean;
  sourceIds?: string[];
  observatorySnapshot?: {
    actors?: ICCActor[];
    news?: EcosystemNews[];
    projectsEvents?: ProjectEvent[];
    sources?: WebSource[];
  };
}): Promise<WebWatchExecutionOutput> {
  const repo = params.repo || webWatchRepo;
  const startedAt = new Date().toISOString();
  const nowMs = Date.now();

  let state = await repo.getState();

  // Synchronise d'abord avec les sources passées par le client + catalogue élargi
  if (params.observatorySnapshot?.sources) {
    state = {
      ...state,
      sources: mergeSourcesCatalog(state.sources, params.observatorySnapshot.sources, true),
    };
  }

  // 1. Scanner les interactions (chat admin, documents, acteurs, étude Tfanen)
  const scanRes = await scanInteractionsForKeywordsAndSources(state, params.observatorySnapshot);
  state = scanRes.state;

  // 2. Sélectionner les sources à collecter
  const targets = state.sources.filter((s) => {
    if (params.sourceIds && params.sourceIds.length > 0) {
      return params.sourceIds.includes(s.id);
    }
    return params.force ? true : isSourceDueForCollection(s, nowMs);
  });

  const existingNewsUrls = new Set(
    (params.observatorySnapshot?.news || []).map((n) => (n.sourceUrl || n.title).toLowerCase())
  );
  const existingSignalUrls = new Set(state.recentSignals.map((sig) => sig.url.toLowerCase()));
  const existingActorNames = new Set(
    (params.observatorySnapshot?.actors || []).map((a) => a.officialName.toLowerCase())
  );

  const generatedNews: EcosystemNews[] = [];
  const generatedCandidateActors: ICCActor[] = [];
  const newSignals: WebSignalItem[] = [];
  const sourcesFailed: WebWatchRunReport['sourcesFailed'] = [];
  let sourcesSucceeded = 0;
  let sourcesSkippedUnchanged = 0;

  // 3. Collecte HTTP/RSS parallèle limitée (batches de 4)
  const updatedSourcesMap = new Map(state.sources.map((s) => [s.id, { ...s }]));

  for (let i = 0; i < targets.length; i += 4) {
    const batch = targets.slice(i, i + 4);
    const results = await Promise.all(
      batch.map(async (src) => {
        const fetched = await fetchPublicWebPage(src.url);
        return { src, fetched };
      })
    );

    for (const { src, fetched } of results) {
      const targetRef = updatedSourcesMap.get(src.id)!;
      if (!fetched.ok || !fetched.textExcerpt) {
        targetRef.status = 'Erreur de connexion';
        targetRef.lastStatusMessage = fetched.error || 'Échec réseau';
        targetRef.lastCollectionDate = fetched.fetchedAt;
        sourcesFailed.push({
          sourceId: src.id,
          name: src.name,
          url: src.url,
          reason: fetched.error || 'Échec réseau',
        });
        continue;
      }

      sourcesSucceeded++;
      const hash = crypto
        .createHash('sha256')
        .update(fetched.textExcerpt)
        .digest('hex')
        .slice(0, 16);

      if (!params.force && targetRef.contentHash && targetRef.contentHash === hash) {
        // Page strictement identique -> économie de traitement
        targetRef.status = 'Actif';
        targetRef.lastCollectionDate = fetched.fetchedAt;
        targetRef.lastStatusMessage = 'Contenu inchangé (cache hash économique)';
        sourcesSkippedUnchanged++;
        continue;
      }

      targetRef.contentHash = hash;
      targetRef.status = 'Actif';
      targetRef.lastCollectionDate = fetched.fetchedAt;
      targetRef.lastStatusMessage = `Collecté (${fetched.statusCode || 200})`;

      // Parse RSS/Atom si flux XML, sinon extrait HTML
      const isRss =
        (fetched.contentType || '').includes('xml') ||
        (fetched.contentType || '').includes('rss') ||
        fetched.textExcerpt.includes('<item>') ||
        fetched.textExcerpt.includes('<entry>');

      const entries: ParsedFeedEntry[] = isRss
        ? parseRssOrAtomItems(fetched.textExcerpt, src.url)
        : [
            {
              title: fetched.title || src.name,
              link: fetched.url,
              summary: extractReadableTextFromHtml(fetched.textExcerpt).text.slice(0, 360),
              publishedAt: fetched.fetchedAt.slice(0, 10),
            },
          ];

      let extractedHere = 0;
      for (const entry of entries.slice(0, 5)) {
        const combined = `${entry.title} ${entry.summary}`;
        const kwAnalysis = detectKeywordsAndSectors(combined, state.activeKeywords, src.sectors);
        if (kwAnalysis.matchedKeywords.length === 0 && !isRss) continue;

        extractedHere++;
        targetRef.keywords = Array.from(
          new Set([...(targetRef.keywords || []), ...kwAnalysis.matchedKeywords])
        ).slice(0, 12);

        const signalUrl = entry.link || fetched.url;
        if (!existingSignalUrls.has(signalUrl.toLowerCase())) {
          existingSignalUrls.add(signalUrl.toLowerCase());
          const willFeedNews =
            !existingNewsUrls.has(signalUrl.toLowerCase()) &&
            !existingNewsUrls.has(entry.title.toLowerCase());

          const sig: WebSignalItem = {
            id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sourceId: src.id,
            sourceName: src.name,
            title: entry.title,
            url: signalUrl,
            publishedAt: entry.publishedAt,
            detectedAt: fetched.fetchedAt,
            summary: entry.summary,
            matchedKeywords: kwAnalysis.matchedKeywords,
            sectors: kwAnalysis.sectors.length > 0 ? kwAnalysis.sectors : src.sectors,
            category: kwAnalysis.category,
            monetaryMentions: kwAnalysis.monetaryMentions,
            propagatedToNews: willFeedNews,
            propagatedToDossiersCount: 0,
            propagatedToActors: false,
          };

          if (willFeedNews) {
            existingNewsUrls.add(signalUrl.toLowerCase());
            generatedNews.push({
              id: `news-web-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              title: entry.title,
              summary: entry.summary,
              category: kwAnalysis.category,
              sourceName: src.name,
              sourceUrl: signalUrl,
              date: entry.publishedAt,
              sectors: sig.sectors,
              status: 'En cours de diffusion',
            });
          }

          newSignals.push(sig);
        }
      }

      // Candidat acteur si la source portail elle-même n'est pas encore dans les acteurs
      const cleanOrgName = src.name.replace(/\s*—\s*Flux RSS/i, '').trim();
      if (
        src.sourceType !== 'Flux RSS' &&
        !existingActorNames.has(cleanOrgName.toLowerCase()) &&
        src.sectors.length > 0
      ) {
        existingActorNames.add(cleanOrgName.toLowerCase());
        generatedCandidateActors.push({
          id: `act-web-${src.id}-${Date.now()}`,
          officialName: cleanOrgName,
          description: `${src.notes || src.name} (fiche candidate générée par veille Sources Web).`,
          website: src.url,
          organizationType:
            src.sourceType === 'Portail institutionnel'
              ? 'Établissement public / Ministère / Centre'
              : 'Association culturelle / ONG',
          legalStatus: 'Autre',
          mainSector: src.sectors[0],
          secondarySectors: src.sectors.slice(1),
          activities: src.keywords || ['Veille culturelle'],
          governorate: 'Tunis',
          geoPrecision: 'governorate_centroid',
          approximateLatitude: 36.8065,
          approximateLongitude: 10.1815,
          sourceUrl: src.url,
          sourceReference: `Sources Web — ${src.name}`,
          isSourceVerified: false,
          collectionDate: fetched.fetchedAt,
          lastVerificationDate: fetched.fetchedAt,
          acquisitionMethod: 'web_scraping',
          confidenceLevel: 'Moyen',
          validationStatus: 'Nouveau',
          dataProvenance: 'contributed',
          isDemoData: false,
          history: [
            {
              id: `h-web-${Date.now()}`,
              timestamp: fetched.fetchedAt,
              action: 'creation',
              author: 'Moteur Veille Sources Web',
              details: `Candidat détecté automatiquement depuis ${src.url}`,
            },
          ],
        });
      }

      targetRef.extractedCount += extractedHere;
    }
  }

  // 4. Propagation directe vers les Dossiers Chaîne de Valeur correspondants
  const enrichedDossierIds: string[] = [];
  if (newSignals.length > 0) {
    const dossiers = await valueChainRepo.listDossiers();
    for (const dossier of dossiers) {
      const filiereLower = dossier.partie1.identification.filiereEtudiee.toLowerCase();
      const matchingSignals = newSignals.filter((sig) =>
        filiereLower.includes('écosystème global') ||
        sig.sectors.some(
          (s) =>
            s.toLowerCase() === filiereLower ||
            filiereLower.includes(s.toLowerCase().split(',')[0])
        )
      );
      if (matchingSignals.length === 0) continue;

      const docsToAdd = matchingSignals.slice(0, 8).map((sig) => ({
        id: `doc-watch-${sig.id}`,
        title: `[Veille Web] ${sig.title}`,
        url: sig.url,
        sourceType: 'web_page' as const,
        retrievedAt: sig.detectedAt,
        excerpt: `${sig.summary} [Mots-clés : ${sig.matchedKeywords.join(', ')}]`,
        reliability: 'moyenne' as const,
        citationsCount: 1,
        tags: sig.matchedKeywords,
      }));

      const { dossier: updatedDossier } = applyAgentPatchToDossier(dossier, {}, docsToAdd);
      await valueChainRepo.saveDossier(updatedDossier);
      enrichedDossierIds.push(dossier.id);
      matchingSignals.forEach((s) => {
        s.propagatedToDossiersCount += 1;
      });
    }
  }

  const completedAt = new Date().toISOString();
  const nextWeekIso = new Date(
    Date.now() + (state.weeklyIntervalDays || 7) * 24 * 60 * 60 * 1000
  ).toISOString();

  const runReport: WebWatchRunReport = {
    id: `watch-run-${Date.now()}`,
    trigger: params.trigger,
    mode: 'economic_rss_html',
    llmTokensUsed: 0,
    startedAt,
    completedAt,
    sourcesChecked: targets.length,
    sourcesSucceeded,
    sourcesSkippedUnchanged,
    sourcesFailed,
    signalsDetected: newSignals.length,
    newNewsItemsCount: generatedNews.length,
    newCandidateActorsCount: generatedCandidateActors.length,
    dossiersEnrichedCount: enrichedDossierIds.length,
    newKeywordsDiscovered: scanRes.newKeywordsCount,
    newSourcesDiscovered: scanRes.newSourcesCount,
    summary:
      `Veille économique (0 token LLM) : ${sourcesSucceeded}/${targets.length} source(s) jointe(s)` +
      (sourcesSkippedUnchanged > 0 ? ` (${sourcesSkippedUnchanged} inchangée(s) en cache)` : '') +
      ` · ${newSignals.length} signal(aux) · ${generatedNews.length} actualité(s) · ${enrichedDossierIds.length} dossier(s) enrichi(s).`,
  };

  const nextState = await repo.saveState({
    ...state,
    lastScheduledRunAt: completedAt,
    nextScheduledRunAt: nextWeekIso,
    sources: Array.from(updatedSourcesMap.values()),
    recentSignals: [...newSignals, ...state.recentSignals].slice(0, 80),
    runs: [runReport, ...state.runs].slice(0, 30),
  });

  return {
    state: nextState,
    run: runReport,
    generatedNews,
    generatedCandidateActors,
    enrichedDossierIds,
  };
}

let schedulerTimer: NodeJS.Timeout | null = null;

/**
 * Planificateur hebdomadaire économique côté serveur :
 * Vérifie au démarrage puis toutes les 6h si la veille hebdomadaire (7j) est due.
 */
export function startWeeklyWebWatchScheduler(): void {
  if (schedulerTimer) return;

  const checkAndRunIfDue = async () => {
    try {
      const state = await webWatchRepo.getState();
      if (!state.autoWeeklyEnabled) return;

      const intervalMs = (state.weeklyIntervalDays || 7) * 24 * 60 * 60 * 1000;
      const lastRunMs = state.lastScheduledRunAt ? new Date(state.lastScheduledRunAt).getTime() : 0;
      const isDue = !lastRunMs || Date.now() - lastRunMs >= intervalMs;

      if (isDue) {
        console.log('[WebWatch Scheduler] Exécution hebdomadaire économique déclenchée.');
        const res = await executeEconomicWebWatch({ trigger: 'weekly_scheduler' });
        console.log(`[WebWatch Scheduler] ${res.run.summary}`);
      }
    } catch (err: any) {
      console.warn('[WebWatch Scheduler] Erreur non bloquante:', err?.message);
    }
  };

  setTimeout(() => {
    void checkAndRunIfDue();
  }, 15_000);

  schedulerTimer = setInterval(() => {
    void checkAndRunIfDue();
  }, 6 * 60 * 60 * 1000);
}
