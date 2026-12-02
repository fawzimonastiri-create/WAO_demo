import { Router, Request, Response } from 'express';
import { strategyRepo } from '../repositories/strategyRepository';
import { webWatchRepo } from '../repositories/webWatchRepository';
import { valueChainRepo } from '../repositories/valueChainRepository';
import { applyAgentPatchToDossier } from '../services/valueChainDossierEngine';
import { fetchPublicWebPage } from '../services/webScraperService';
import { detectKeywordsAndSectors, mergeSourcesCatalog } from '../services/webWatchEngine';
import { ICCActor, ICCSector, WebSource } from '../../src/models/types';
import { EnrichedImportPreviewItem } from '../../src/utils/smartSpreadsheetParser';

export const importEnrichmentRouter = Router();

function extractDomain(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

/**
 * POST /api/v1/import/cross-enrich
 * Croise les lignes importées avec :
 * 1) L'Assise Stratégique Nationale (Tfanen/MAC, 11 filières, NAT 2009)
 * 2) Le registre Sources Web & mots-clés détectés
 * 3) Optionnellement la vérification HTTP en direct sur Internet (0 token LLM)
 */
importEnrichmentRouter.post('/cross-enrich', async (req: Request, res: Response) => {
  try {
    const { items, verifyWithInternet } = req.body as {
      items: EnrichedImportPreviewItem[];
      verifyWithInternet?: boolean;
    };

    if (!Array.isArray(items)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Liste items requise.' });
    }

    const [studies, watchState] = await Promise.all([
      strategyRepo.listStudies(),
      webWatchRepo.getState(),
    ]);
    const refStudy = studies[0];

    const watchSourcesByDomain = new Map<string, WebSource>();
    watchState.sources.forEach((s) => {
      const dom = extractDomain(s.url);
      if (dom) watchSourcesByDomain.set(dom, s);
    });

    const newDiscoveredWebSources: WebSource[] = [];
    const enrichedItems: EnrichedImportPreviewItem[] = [];
    let matchedTfanenCount = 0;
    let matchedWatchCount = 0;
    let liveWebCheckedCount = 0;

    // Cap live HTTP checks at 8 items per batch to stay fast and economical
    let liveBudget = verifyWithInternet ? 8 : 0;

    for (const item of items) {
      const next: EnrichedImportPreviewItem = {
        ...item,
        mappedActor: { ...item.mappedActor },
        anomalies: [...(item.anomalies || [])],
        autoFixes: [...(item.autoFixes || [])],
      };

      // 1. Croisement Assise Stratégique (Tfanen/MAC)
      if (refStudy && next.mappedActor.mainSector) {
        const officialMatch = refStudy.officialSectors.find((os) =>
          os.mappedObservatorySectors.includes(next.mappedActor.mainSector as ICCSector)
        );
        if (officialMatch) {
          matchedTfanenCount++;
          if (!next.tfanenContext) {
            next.tfanenContext = {
              officialSectorName: officialMatch.officialName,
              natCodes: officialMatch.nat2009Codes,
            };
          }
          next.mappedActor.tags = Array.from(
            new Set([...(next.mappedActor.tags || []), ...officialMatch.nat2009Codes])
          );
        }
      }

      // 2. Croisement avec la base Sources Web + mots-clés
      const actorUrl = next.mappedActor.website || next.mappedActor.sourceUrl;
      const dom = extractDomain(actorUrl);
      if (dom && watchSourcesByDomain.has(dom)) {
        const matchedSrc = watchSourcesByDomain.get(dom)!;
        matchedWatchCount++;
        next.webEnrichment = {
          ...next.webEnrichment,
          matchedWebSourceName: matchedSrc.name,
        };
        next.mappedActor.isSourceVerified = true;
        if (!next.mappedActor.sourceUrl) next.mappedActor.sourceUrl = matchedSrc.url;
        if (!next.mappedActor.sourceReference) {
          next.mappedActor.sourceReference = `Sources Web (${matchedSrc.name})`;
        }
      } else if (actorUrl && /^https?:\/\//i.test(actorUrl) && dom) {
        newDiscoveredWebSources.push({
          id: `ws-imp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: `${next.mappedActor.officialName || dom} (${dom})`,
          url: actorUrl,
          sourceType: 'Portail institutionnel',
          sectors: next.mappedActor.mainSector ? [next.mappedActor.mainSector as ICCSector] : ['Arts visuels & Plastiques'],
          frequency: 'Hebdomadaire',
          status: 'En attente d extraction',
          extractedCount: 0,
          notes: `Découverte lors de l'importation fichier`,
          discoveredFrom: 'actor_registry',
        });
      }

      // Enrichissement sémantique par mots-clés économiques (0 token)
      const textForKw = `${next.mappedActor.officialName || ''} ${next.mappedActor.description || ''} ${next.mappedActor.subsector || ''}`;
      const kwAnalysis = detectKeywordsAndSectors(textForKw, watchState.activeKeywords);
      if (kwAnalysis.matchedKeywords.length > 0) {
        next.mappedActor.activities = Array.from(
          new Set([...(next.mappedActor.activities || []), ...kwAnalysis.matchedKeywords.slice(0, 5)])
        );
      }

      // 3. Vérification Internet en direct (optionnelle, sans simulation, 0 token)
      if (liveBudget > 0 && actorUrl && /^https?:\/\//i.test(actorUrl)) {
        liveBudget--;
        liveWebCheckedCount++;
        const fetched = await fetchPublicWebPage(actorUrl);
        if (fetched.ok && fetched.textExcerpt) {
          next.webEnrichment = {
            ...next.webEnrichment,
            liveHttpChecked: true,
            liveHttpOk: true,
            fetchedTitle: fetched.title,
          };
          if (!next.mappedActor.description || next.mappedActor.description.length < 15) {
            next.mappedActor.description = fetched.textExcerpt.slice(0, 240);
            next.autoFixes.push('Description complétée via page web');
          }
          if (!next.mappedActor.publicEmail) {
            const emailMatch = fetched.textExcerpt.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
            if (emailMatch) {
              next.mappedActor.publicEmail = emailMatch[0];
              next.autoFixes.push(`Email trouvé en ligne (${emailMatch[0]})`);
            }
          }
          next.mappedActor.isSourceVerified = true;
        } else {
          next.webEnrichment = {
            ...next.webEnrichment,
            liveHttpChecked: true,
            liveHttpOk: false,
            error: fetched.error || 'Page inaccessible',
          };
          next.anomalies.push({
            rowIndex: next.rowNumber,
            column: 'Site Web',
            code: 'url_scheme_added',
            severity: 'warning',
            message: `Vérification Internet : ${actorUrl} inaccessible (${fetched.error || 'erreur'}).`,
          });
        }
      }

      enrichedItems.push(next);
    }

    // Ajoute les nouvelles URLs découvertes dans Sources Web si non présentes
    if (newDiscoveredWebSources.length > 0) {
      const merged = mergeSourcesCatalog(watchState.sources, newDiscoveredWebSources, false);
      await webWatchRepo.saveState({ ...watchState, sources: merged });
    }

    res.json({
      success: true,
      data: enrichedItems,
      stats: {
        totalProcessed: enrichedItems.length,
        matchedTfanenCount,
        matchedWatchCount,
        liveWebCheckedCount,
        newWebSourcesRegistered: newDiscoveredWebSources.length,
      },
    });
  } catch (err: any) {
    console.error('[Import /cross-enrich] Error:', err);
    res.status(500).json({ error: 'CROSS_ENRICH_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/import/propagate-to-dossiers
 * Alimente les dossiers Chaîne de Valeur correspondants avec les acteurs importés.
 */
importEnrichmentRouter.post('/propagate-to-dossiers', async (req: Request, res: Response) => {
  try {
    const { actors, filename } = req.body as { actors: Partial<ICCActor>[]; filename?: string };
    if (!Array.isArray(actors) || actors.length === 0) {
      return res.json({ success: true, dossiersUpdated: 0 });
    }

    const dossiers = await valueChainRepo.listDossiers();
    let dossiersUpdated = 0;

    for (const dossier of dossiers) {
      const filiereLower = dossier.partie1.identification.filiereEtudiee.toLowerCase();
      const matching = actors.filter((a) => {
        const sec = (a.mainSector || '').toLowerCase();
        return (
          filiereLower.includes('écosystème global') ||
          sec === filiereLower ||
          filiereLower.includes(sec.split(',')[0])
        );
      });
      if (matching.length === 0) continue;

      const sheets = matching.map((a, idx) => ({
        id: `vca-imp-${Date.now()}-${idx}`,
        nomActeur: String(a.officialName || 'Acteur importé'),
        categorie: 'Producteurs et entreprises créatives',
        fonctionDansChaine: String(a.subsector || a.organizationType || 'Acteur importé'),
        etapePrincipale: 'À qualifier',
        activites: a.activities || [],
        ressourcesMobilisees: [a.governorate || 'Tunisie'].filter(Boolean),
        competences: [],
        produitsOuServices: a.activities || [],
        clientsOuBeneficiaires: [],
        partenaires: [],
        sourcesRevenusConnues: a.businessModel ? [a.businessModel] : [],
        dependances: [],
        contributionCreationValeur: a.description || `Importé depuis ${filename || 'fichier Excel/CSV'}`,
        roleStructurel: 'Standard' as const,
        evidenceStatus: a.isSourceVerified ? ('Fait documenté' as const) : ("Déclaration d'acteur" as const),
        sourcesDocumentaires: [
          a.sourceUrl || '',
          a.sourceReference || `Import Excel/CSV (${filename || 'lot'})`,
        ].filter(Boolean),
      }));

      const { dossier: updated } = applyAgentPatchToDossier(dossier, { fichesActeurs: sheets });
      await valueChainRepo.saveDossier(updated);
      dossiersUpdated++;
    }

    res.json({ success: true, dossiersUpdated });
  } catch (err: any) {
    res.status(500).json({ error: 'PROPAGATE_IMPORT_FAILED', message: err.message });
  }
});
