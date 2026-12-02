import crypto from 'node:crypto';
import { Router, Request, Response } from 'express';
import { openBudgetRepo } from '../repositories/openBudgetRepository';
import {
  classifyExpenseType,
  classifyGboProgram,
  classifyGeoZone,
  computeExecutionRate,
  computeOpenBudgetRatios,
  crawlOfficialOpenBudgetPortal,
  ingestUploadedBudgetBuffer,
  parseNumericTnd,
  propagateOpenBudgetToPillars,
} from '../services/openBudgetEngine';
import {
  OpenBudgetRatios,
  OpenBudgetRecord,
  OpenBudgetStoreState,
  PapRapIndicator,
} from '../../src/models/openBudgetTypes';

export const openBudgetRouter = Router();

function buildRatiosByYear(state: OpenBudgetStoreState): Record<string, OpenBudgetRatios> {
  const years = Array.from(
    new Set([
      ...state.records.map((r) => r.annee),
      ...state.pap_rap_indicators.map((i) => i.annee),
    ])
  ).sort((a, b) => b - a);

  const out: Record<string, OpenBudgetRatios> = {};
  for (const y of years) {
    out[String(y)] = computeOpenBudgetRatios(state, y);
  }
  return out;
}

openBudgetRouter.get('/state', async (_req: Request, res: Response) => {
  try {
    const state = await openBudgetRepo.getState();
    const ratiosByYear = buildRatiosByYear(state);
    const years = Object.keys(ratiosByYear)
      .map(Number)
      .sort((a, b) => b - a);
    res.json({
      state,
      years,
      latestYear: years[0] ?? null,
      ratiosByYear,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur lecture Open Budget',
    });
  }
});

openBudgetRouter.post('/sync-official', async (req: Request, res: Response) => {
  try {
    const requestedYears = Array.isArray(req.body?.years)
      ? req.body.years.map(Number).filter((y: number) => Number.isFinite(y) && y >= 2018 && y <= 2030)
      : undefined;

    const { state, run } = await crawlOfficialOpenBudgetPortal({
      years: requestedYears,
    });
    const ratiosByYear = buildRatiosByYear(state);
    const years = Object.keys(ratiosByYear)
      .map(Number)
      .sort((a, b) => b - a);

    res.json({
      run,
      state,
      years,
      latestYear: years[0] ?? null,
      ratiosByYear,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur lors de la synchronisation Open Budget',
    });
  }
});

openBudgetRouter.post('/upload', async (req: Request, res: Response) => {
  try {
    const { fileName, contentBase64, textContent, sourceUrl, fallbackYear } = req.body || {};
    if (!fileName || (!contentBase64 && !textContent)) {
      res.status(400).json({ error: 'fileName et contenu du fichier requis.' });
      return;
    }

    const buffer = contentBase64
      ? Buffer.from(String(contentBase64), 'base64')
      : Buffer.from(String(textContent), 'utf-8');

    const result = await ingestUploadedBudgetBuffer({
      fileName: String(fileName),
      buffer,
      sourceUrl: sourceUrl ? String(sourceUrl) : undefined,
      fallbackYear: fallbackYear ? Number(fallbackYear) : undefined,
    });

    const ratiosByYear = buildRatiosByYear(result.state);
    const years = Object.keys(ratiosByYear)
      .map(Number)
      .sort((a, b) => b - a);

    res.json({
      ...result,
      years,
      latestYear: years[0] ?? null,
      ratiosByYear,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur import fichier Open Budget',
    });
  }
});

openBudgetRouter.post('/records', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    if (!body.source_url || !String(body.source_url).trim()) {
      res.status(400).json({
        error: "Auditabilité requise : source_url (URL officielle ou référence documentaire) est obligatoire.",
      });
      return;
    }

    if (body.kind === 'pap_rap') {
      const annee = Number(body.annee);
      const indicateur = String(body.indicateur || '').trim();
      if (!Number.isFinite(annee) || !indicateur) {
        res.status(400).json({ error: 'annee et indicateur sont obligatoires pour un indicateur PAP/RAP.' });
        return;
      }
      const cible = parseNumericTnd(body.cible_pap);
      const real = parseNumericTnd(body.realisation_rap);
      const taux =
        cible && real !== null && cible > 0
          ? Math.round((real / cible) * 10000) / 100
          : parseNumericTnd(body.taux_realisation);

      const ind: PapRapIndicator = {
        id: `pap-${crypto.createHash('sha1').update(`${annee}|${indicateur}|${body.programme || ''}`).digest('hex').slice(0, 10)}`,
        annee,
        programme: classifyGboProgram(String(body.programme || '')),
        sous_programme: body.sous_programme ? String(body.sous_programme).trim() : undefined,
        indicateur,
        unite: String(body.unite || '%').trim(),
        cible_pap: cible,
        realisation_rap: real,
        taux_realisation: taux,
        source_url: String(body.source_url).trim(),
        source_page_or_section: String(body.source_page_or_section || 'Saisie vérifiée PAP/RAP').trim(),
        verification_status: 'manual_verified',
        notes: body.notes ? String(body.notes).trim() : undefined,
        updated_at: new Date().toISOString(),
      };
      const state = await openBudgetRepo.upsertPapRapIndicators([ind]);
      const ratiosByYear = buildRatiosByYear(state);
      res.json({ indicator: ind, state, ratiosByYear });
      return;
    }

    const annee = Number(body.annee);
    const programmeRaw = String(body.programme || '').trim();
    const subProg = String(body.sous_programme_ou_activite || '').trim();
    if (!Number.isFinite(annee) || !programmeRaw || !subProg) {
      res.status(400).json({
        error: 'annee, programme et sous_programme_ou_activite sont obligatoires.',
      });
      return;
    }

    const vote = parseNumericTnd(body.montant_vote_tnd);
    const engage = parseNumericTnd(body.montant_engage_tnd);
    const paye = parseNumericTnd(body.montant_paye_tnd);
    const geo = classifyGeoZone(`${subProg} ${body.gouvernorat || ''}`);

    const rec: OpenBudgetRecord = {
      id: `obm-${crypto.createHash('sha1').update(`${annee}|${programmeRaw}|${subProg}|${Date.now()}`).digest('hex').slice(0, 10)}`,
      annee,
      source_url: String(body.source_url).trim(),
      source_dataset: 'manual_verified',
      source_page_or_section: String(body.source_page_or_section || 'Fascicule budgétaire / PAP').trim(),
      mission: String(body.mission || 'Affaires Culturelles').trim(),
      mission_code: String(body.mission_code || '21').trim(),
      programme: classifyGboProgram(programmeRaw),
      programme_gbo_canonique: classifyGboProgram(programmeRaw),
      programme_raw: programmeRaw,
      sous_programme_ou_activite: subProg,
      unite_operationnelle: body.unite_operationnelle ? String(body.unite_operationnelle).trim() : undefined,
      type_depense: body.type_depense || classifyExpenseType(`${programmeRaw} ${subProg}`),
      zone_geographique: body.zone_geographique || geo.zone,
      gouvernorat: body.gouvernorat || geo.gouvernorat,
      montant_vote_tnd: vote,
      montant_engage_tnd: engage,
      montant_paye_tnd: paye,
      taux_execution: computeExecutionRate(vote, paye),
      verification_status: 'manual_verified',
      ingested_at: new Date().toISOString(),
    };

    const state = await openBudgetRepo.upsertRecords([rec]);
    const ratiosByYear = buildRatiosByYear(state);
    res.json({ record: rec, state, ratiosByYear });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur création enregistrement Open Budget',
    });
  }
});

openBudgetRouter.post('/propagate-to-pillars', async (req: Request, res: Response) => {
  try {
    const year = req.body?.annee ? Number(req.body.annee) : undefined;
    const state = await openBudgetRepo.getState();
    const summary = await propagateOpenBudgetToPillars(state, year);
    res.json(summary);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur propagation inter-socles Open Budget',
    });
  }
});

openBudgetRouter.delete('/records/:id', async (req: Request, res: Response) => {
  const deleted = await openBudgetRepo.deleteRecord(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: 'Enregistrement introuvable' });
    return;
  }
  const state = await openBudgetRepo.getState();
  res.json({ deleted: true, state, ratiosByYear: buildRatiosByYear(state) });
});

openBudgetRouter.delete('/indicators/:id', async (req: Request, res: Response) => {
  const deleted = await openBudgetRepo.deleteIndicator(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: 'Indicateur PAP/RAP introuvable' });
    return;
  }
  const state = await openBudgetRepo.getState();
  res.json({ deleted: true, state, ratiosByYear: buildRatiosByYear(state) });
});
