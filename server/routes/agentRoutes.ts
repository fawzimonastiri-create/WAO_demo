import { Router, Request, Response, NextFunction } from 'express';
import { valueChainRepo } from '../repositories/valueChainRepository';
import {
  applyAgentPatchToDossier,
  createInitialDossier,
  renderDossierMarkdown,
  seedDossierFromObservatory,
  summarizeFinancialFlowsSafely,
} from '../services/valueChainDossierEngine';
import {
  buildSectorEnrichmentPatchFromStudy,
  TFANEN_REFERENCE_STUDY,
  TFANEN_SOURCE_CITATION,
} from '../services/tfanenReferenceStudy';
import {
  ingestDocumentText,
  isGeminiConfigured,
  processAdminChatTurn,
  runAutomatedWebCollection,
  SupportedGeminiModel,
  synthesizeDossierAnalysis,
} from '../services/iccValueChainAgent';
import { requireAdminAuth } from '../middleware/auth';
import { supabaseManager } from '../supabaseClient';

export const agentRouter = Router();

/**
 * Auth adaptative :
 * - Si Supabase ou ICC_ADMIN_KEY/ADMIN_API_KEY est configuré -> contrôle strict requireAdminAuth
 * - En environnement local non configuré -> autorise l'administrateur local de l'observatoire
 */
async function requireAdminOrLocalDev(req: Request, res: Response, next: NextFunction) {
  const hasServerAuthConfig =
    supabaseManager.hasConfiguration() ||
    Boolean((process.env.ICC_ADMIN_KEY || process.env.ADMIN_API_KEY || '').trim());

  if (hasServerAuthConfig) {
    return requireAdminAuth(req, res, next);
  }

  req.user = {
    id: 'local-admin',
    email: 'admin@icc-observatoire.local',
    role: 'admin',
    authMethod: 'admin_api_key',
  };
  req.isAdmin = true;
  next();
}

agentRouter.use(requireAdminOrLocalDev);

/**
 * GET /api/v1/agent/value-chain/status
 */
agentRouter.get('/status', async (_req: Request, res: Response) => {
  try {
    const dossiers = await valueChainRepo.listDossiers();
    res.json({
      success: true,
      geminiConfigured: isGeminiConfigured(),
      supportedModels: ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-4-carbon'],
      capabilities: [
        'automated_web_collection',
        'url_scraping_ssrf_protected',
        'admin_interactive_chat',
        'document_ingestion',
        'strict_9_part_icc_template',
        'evidence_qualification',
        'markdown_export',
      ],
      dossiersCount: dossiers.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'AGENT_STATUS_FAILED', message: err.message });
  }
});

/**
 * GET /api/v1/agent/value-chain/dossiers
 */
agentRouter.get('/dossiers', async (_req: Request, res: Response) => {
  try {
    const dossiers = await valueChainRepo.listDossiers();
    res.json({ success: true, count: dossiers.length, data: dossiers });
  } catch (err: any) {
    res.status(500).json({ error: 'LIST_DOSSIERS_FAILED', message: err.message });
  }
});

/**
 * GET /api/v1/agent/value-chain/dossiers/:id
 */
agentRouter.get('/dossiers/:id', async (req: Request, res: Response) => {
  try {
    const dossier = await valueChainRepo.getDossierById(req.params.id);
    if (!dossier) {
      return res.status(404).json({ error: 'DOSSIER_NOT_FOUND', message: 'Dossier introuvable.' });
    }
    res.json({
      success: true,
      data: dossier,
      financialAggregates: summarizeFinancialFlowsSafely(dossier.partie5.matriceFluxFinanciers),
    });
  } catch (err: any) {
    res.status(500).json({ error: 'GET_DOSSIER_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/agent/value-chain/dossiers
 */
agentRouter.post('/dossiers', async (req: Request, res: Response) => {
  try {
    const { filiere, territoire, periodeReference, perimetreGeographique, perimetreEconomique, title } = req.body || {};
    if (!filiere || typeof filiere !== 'string' || !filiere.trim()) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'La filière étudiée est obligatoire.' });
    }

    const dossier = createInitialDossier({
      filiere: filiere.trim(),
      territoire: territoire?.trim() || 'Tunisie',
      periodeReference: periodeReference?.trim() || String(new Date().getFullYear()),
      perimetreGeographique: perimetreGeographique?.trim(),
      perimetreEconomique: perimetreEconomique?.trim(),
      title: title?.trim(),
    });

    await valueChainRepo.saveDossier(dossier);
    res.status(201).json({ success: true, data: dossier });
  } catch (err: any) {
    res.status(500).json({ error: 'CREATE_DOSSIER_FAILED', message: err.message });
  }
});

/**
 * DELETE /api/v1/agent/value-chain/dossiers/:id
 */
agentRouter.delete('/dossiers/:id', async (req: Request, res: Response) => {
  try {
    const deleted = await valueChainRepo.deleteDossier(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'DOSSIER_NOT_FOUND', message: 'Dossier introuvable.' });
    }
    res.json({ success: true, message: 'Dossier supprimé.' });
  } catch (err: any) {
    res.status(500).json({ error: 'DELETE_DOSSIER_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/agent/value-chain/dossiers/:id/seed-from-observatory
 * Importe les données locales/centrales de l'observatoire (acteurs, relations, dispositifs, sources web)
 */
agentRouter.post('/dossiers/:id/seed-from-observatory', async (req: Request, res: Response) => {
  try {
    const dossier = await valueChainRepo.getDossierById(req.params.id);
    if (!dossier) {
      return res.status(404).json({ error: 'DOSSIER_NOT_FOUND', message: 'Dossier introuvable.' });
    }

    const { actors, relationships, fundingMechanisms, projectsEvents, infrastructures, webSources } = req.body || {};
    const { dossier: updated, addedCounts } = seedDossierFromObservatory(dossier, {
      actors,
      relationships,
      fundingMechanisms,
      projectsEvents,
      infrastructures,
      webSources,
    });

    await valueChainRepo.saveDossier(updated);
    res.json({ success: true, data: updated, addedCounts });
  } catch (err: any) {
    res.status(500).json({ error: 'SEED_DOSSIER_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/agent/value-chain/dossiers/:id/collect-web
 * Lance la collecte automatisée sur Internet (fetch URLs + Google Search Grounding + structuration)
 */
agentRouter.post('/dossiers/:id/collect-web', async (req: Request, res: Response) => {
  try {
    const dossier = await valueChainRepo.getDossierById(req.params.id);
    if (!dossier) {
      return res.status(404).json({ error: 'DOSSIER_NOT_FOUND', message: 'Dossier introuvable.' });
    }

    const { queries, targetUrls, model } = req.body || {};
    const result = await runAutomatedWebCollection({
      dossier,
      queries: Array.isArray(queries) ? queries : undefined,
      targetUrls: Array.isArray(targetUrls) ? targetUrls : undefined,
      model: model as SupportedGeminiModel | undefined,
    });

    await valueChainRepo.saveDossier(result.dossier);
    res.json({
      success: true,
      data: result.dossier,
      run: result.run,
      extractedSummary: result.extractedSummary,
    });
  } catch (err: any) {
    console.error('[Agent /collect-web] Error:', err);
    res.status(500).json({ error: 'WEB_COLLECTION_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/agent/value-chain/dossiers/:id/ingest-document
 * Ingère un document texte/markdown/rapport fourni par l'admin
 */
agentRouter.post('/dossiers/:id/ingest-document', async (req: Request, res: Response) => {
  try {
    const dossier = await valueChainRepo.getDossierById(req.params.id);
    if (!dossier) {
      return res.status(404).json({ error: 'DOSSIER_NOT_FOUND', message: 'Dossier introuvable.' });
    }

    const { title, content, sourceReference, model } = req.body || {};
    if (!title || !content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Titre et contenu du document requis.' });
    }

    const result = await ingestDocumentText({
      dossier,
      title: String(title),
      content: String(content),
      sourceReference: sourceReference ? String(sourceReference) : undefined,
      model: model as SupportedGeminiModel | undefined,
    });

    await valueChainRepo.saveDossier(result.dossier);
    res.json({ success: true, data: result.dossier, summary: result.summary });
  } catch (err: any) {
    console.error('[Agent /ingest-document] Error:', err);
    res.status(500).json({ error: 'DOCUMENT_INGESTION_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/agent/value-chain/dossiers/:id/chat
 * Chat interactif avec l'administrateur
 */
agentRouter.post('/dossiers/:id/chat', async (req: Request, res: Response) => {
  try {
    const dossier = await valueChainRepo.getDossierById(req.params.id);
    if (!dossier) {
      return res.status(404).json({ error: 'DOSSIER_NOT_FOUND', message: 'Dossier introuvable.' });
    }

    const { message, allowWebLookup, model } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Le message est obligatoire.' });
    }

    const adminAuthor = req.user?.email || req.user?.id || 'Administrateur ICC';
    const result = await processAdminChatTurn({
      dossier,
      message,
      adminAuthor,
      allowWebLookup: Boolean(allowWebLookup),
      model: model as SupportedGeminiModel | undefined,
    });

    await valueChainRepo.saveDossier(result.dossier);
    res.json({
      success: true,
      data: result.dossier,
      reply: result.replyMessage,
    });
  } catch (err: any) {
    console.error('[Agent /chat] Error:', err);
    res.status(500).json({ error: 'AGENT_CHAT_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/agent/value-chain/dossiers/:id/synthesize
 * Génère la synthèse stratégique (Parties 5.3, 7, 8, 9) à partir des preuves du dossier
 */
agentRouter.post('/dossiers/:id/synthesize', async (req: Request, res: Response) => {
  try {
    const dossier = await valueChainRepo.getDossierById(req.params.id);
    if (!dossier) {
      return res.status(404).json({ error: 'DOSSIER_NOT_FOUND', message: 'Dossier introuvable.' });
    }

    const { model } = req.body || {};
    const result = await synthesizeDossierAnalysis({
      dossier,
      model: model as SupportedGeminiModel | undefined,
    });

    await valueChainRepo.saveDossier(result.dossier);
    res.json({ success: true, data: result.dossier, summary: result.summary });
  } catch (err: any) {
    console.error('[Agent /synthesize] Error:', err);
    res.status(500).json({ error: 'SYNTHESIS_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/agent/value-chain/dossiers/:id/enrich-from-strategy
 * Enrichit le dossier à partir de l'étude nationale de référence (Tfanen / MAC)
 */
agentRouter.post('/dossiers/:id/enrich-from-strategy', async (req: Request, res: Response) => {
  try {
    const dossier = await valueChainRepo.getDossierById(req.params.id);
    if (!dossier) {
      return res.status(404).json({ error: 'DOSSIER_NOT_FOUND', message: 'Dossier introuvable.' });
    }

    const { patch, matchedOfficialSectors } = buildSectorEnrichmentPatchFromStudy(
      dossier.partie1.identification.filiereEtudiee
    );
    const { dossier: updated, summary } = applyAgentPatchToDossier(dossier, patch, [
      {
        id: 'doc-tfanen-ref',
        title: TFANEN_REFERENCE_STUDY.shortName,
        sourceType: 'uploaded_document',
        retrievedAt: new Date().toISOString(),
        excerpt: `Cadrage officiel (${matchedOfficialSectors.join(', ') || 'Général'}), subventions MAC 2019 (46,3 M TND) et réformes GAR associées.`,
        reliability: 'haute',
        citationsCount: 1,
        tags: matchedOfficialSectors,
      },
    ]);

    const finalDossier = {
      ...updated,
      chatHistory: [
        ...updated.chatHistory,
        {
          id: `msg-strat-${Date.now()}`,
          sender: 'agent' as const,
          timestamp: new Date().toISOString(),
          text:
            matchedOfficialSectors.length > 0
              ? `Assise stratégique nationale liée (${matchedOfficialSectors.join(', ')}).\nSource : ${TFANEN_SOURCE_CITATION}`
              : `Référence stratégique générale ajoutée (${TFANEN_SOURCE_CITATION}).`,
          evidenceStatus: 'Fait documenté' as const,
          sources: [TFANEN_SOURCE_CITATION],
          appliedUpdatesSummary: summary,
        },
      ],
    };

    await valueChainRepo.saveDossier(finalDossier);
    res.json({
      success: true,
      data: finalDossier,
      matchedOfficialSectors,
      summary,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'ENRICH_STRATEGY_FAILED', message: err.message });
  }
});

/**
 * GET /api/v1/agent/value-chain/dossiers/:id/export/markdown
 */
agentRouter.get('/dossiers/:id/export/markdown', async (req: Request, res: Response) => {
  try {
    const dossier = await valueChainRepo.getDossierById(req.params.id);
    if (!dossier) {
      return res.status(404).json({ error: 'DOSSIER_NOT_FOUND', message: 'Dossier introuvable.' });
    }
    const markdown = renderDossierMarkdown(dossier);
    res.json({ success: true, markdown });
  } catch (err: any) {
    res.status(500).json({ error: 'EXPORT_MARKDOWN_FAILED', message: err.message });
  }
});
