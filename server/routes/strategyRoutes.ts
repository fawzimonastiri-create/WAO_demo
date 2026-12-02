import { Router, Request, Response } from 'express';
import { strategyRepo } from '../repositories/strategyRepository';
import { valueChainRepo } from '../repositories/valueChainRepository';
import {
  buildMacroTfanenValueChainDossier,
  getObservatorySeedEntitiesFromStudy,
  TFANEN_REFERENCE_STUDY,
} from '../services/tfanenReferenceStudy';
import { NationalReferenceStudy } from '../../src/models/nationalStrategyTypes';

export const strategyRouter = Router();

/**
 * GET /api/v1/strategy/studies
 * Retourne toutes les études stratégiques de référence (dont Tfanen / MAC).
 */
strategyRouter.get('/studies', async (_req: Request, res: Response) => {
  try {
    const studies = await strategyRepo.listStudies();
    res.json({ success: true, count: studies.length, data: studies });
  } catch (err: any) {
    res.status(500).json({ error: 'LIST_STUDIES_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/strategy/studies
 * Permet d'accueillir de nouvelles études stratégiques nationales ou sectorielles structurées.
 */
strategyRouter.post('/studies', async (req: Request, res: Response) => {
  try {
    const body = req.body as Partial<NationalReferenceStudy>;
    if (!body?.title || !body?.territory) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: "Le titre et le territoire de l'étude sont obligatoires.",
      });
    }

    const now = new Date().toISOString();
    const newStudy: NationalReferenceStudy = {
      ...TFANEN_REFERENCE_STUDY,
      ...body,
      id: body.id || `study-${Date.now()}`,
      shortName: body.shortName || body.title.slice(0, 60),
      referencePeriod: body.referencePeriod || String(new Date().getFullYear()),
      frameworkProgram: body.frameworkProgram || 'Étude stratégique importée',
      partners: body.partners || [],
      officialSectors: body.officialSectors || [],
      garEffects: body.garEffects || [],
      interinstitutionalDependencies: body.interinstitutionalDependencies || [],
      methodologicalReservations: body.methodologicalReservations || [],
      sourceAttribution: body.sourceAttribution || body.title,
      createdAt: now,
      updatedAt: now,
    };

    const saved = await strategyRepo.saveStudy(newStudy);
    res.status(201).json({ success: true, data: saved });
  } catch (err: any) {
    res.status(500).json({ error: 'SAVE_STUDY_FAILED', message: err.message });
  }
});

/**
 * POST /api/v1/strategy/seed-macro-dossier
 * Crée ou actualise le dossier Chaîne de Valeur macro complet (9 parties)
 * issu de l'étude Tfanen / MAC.
 */
strategyRouter.post('/seed-macro-dossier', async (_req: Request, res: Response) => {
  try {
    const macro = buildMacroTfanenValueChainDossier();
    const existing = await valueChainRepo.getDossierById(macro.id);
    if (existing) {
      // Préserve l'historique chat admin éventuel tout en garantissant le socle documenté
      macro.chatHistory = existing.chatHistory.length > 1 ? existing.chatHistory : macro.chatHistory;
    }
    await valueChainRepo.saveDossier(macro);
    res.json({ success: true, data: macro });
  } catch (err: any) {
    res.status(500).json({ error: 'SEED_MACRO_DOSSIER_FAILED', message: err.message });
  }
});

/**
 * GET /api/v1/strategy/observatory-seed
 * Retourne les acteurs structurants, dispositifs financiers et relations de l'étude
 * pour injection idempotente dans la base locale IndexedDB.
 */
strategyRouter.get('/observatory-seed', async (_req: Request, res: Response) => {
  try {
    const entities = getObservatorySeedEntitiesFromStudy();
    res.json({ success: true, data: entities });
  } catch (err: any) {
    res.status(500).json({ error: 'OBSERVATORY_SEED_FAILED', message: err.message });
  }
});

/**
 * GET /api/v1/strategy/sector-context
 * Renvoie les données officielles Tfanen/MAC correspondant à une filière Observatoire.
 */
strategyRouter.get('/sector-context', async (req: Request, res: Response) => {
  try {
    const sector = String(req.query.sector || '').trim().toLowerCase();
    const studies = await strategyRepo.listStudies();
    const ref = studies[0] || TFANEN_REFERENCE_STUDY;

    const matched = ref.officialSectors.filter(
      (s) =>
        !sector ||
        s.mappedObservatorySectors.some((m) => m.toLowerCase() === sector || m.toLowerCase().includes(sector)) ||
        s.officialName.toLowerCase().includes(sector)
    );

    res.json({
      success: true,
      studyTitle: ref.shortName,
      sourceAttribution: ref.sourceAttribution,
      matchedSectors: matched,
      empiricalSurvey: ref.empiricalSurvey,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'SECTOR_CONTEXT_FAILED', message: err.message });
  }
});
