import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import {
  OpenBudgetBgeYear,
  OpenBudgetExpenseType,
  OpenBudgetFetchAttempt,
  OpenBudgetGboProgram,
  OpenBudgetGeoZone,
  OpenBudgetIngestionRun,
  OpenBudgetOfficialDocument,
  OpenBudgetProgramBreakdown,
  OpenBudgetRatios,
  OpenBudgetRecord,
  OpenBudgetSourceDataset,
  OpenBudgetStoreState,
  PapRapIndicator,
} from '../../src/models/openBudgetTypes';
import { FinancialFlowRow } from '../../src/models/valueChainTypes';
import { openBudgetRepo } from '../repositories/openBudgetRepository';
import { webWatchRepo } from '../repositories/webWatchRepository';
import { valueChainRepo } from '../repositories/valueChainRepository';
import { validatePublicHttpUrl } from './webScraperService';
import { applyAgentPatchToDossier } from './valueChainDossierEngine';

const OPEN_BUDGET_BASE = 'https://openbudget.finances.gov.tn';
const FINANCES_BASE = 'https://www.finances.gov.tn';

const DASHBOARD_PAGES: Array<{
  url: string;
  dataset: OpenBudgetSourceDataset;
  label: string;
}> = [
  {
    url: `${OPEN_BUDGET_BASE}/fr/where-does-the-money-go-lf-program/`,
    dataset: 'openbudget_lf_program',
    label: 'Open Budget — Loi des Finances & Exécution par Programme',
  },
  {
    url: `${OPEN_BUDGET_BASE}/fr/where-does-the-money-go-program/`,
    dataset: 'openbudget_program',
    label: 'Open Budget — Programme, Unité Opérationnelle & Activité',
  },
  {
    url: `${OPEN_BUDGET_BASE}/fr/ordinary-intervention-expenditures/`,
    dataset: 'openbudget_intervention',
    label: 'Open Budget — Dépenses d’intervention ordinaires',
  },
  {
    url: `${OPEN_BUDGET_BASE}/fr/development-related-expenditures/`,
    dataset: 'openbudget_development',
    label: 'Open Budget — Dépenses de développement & investissement',
  },
];

const GRAND_TUNIS_GOVS = ['tunis', 'ariana', 'ben arous', 'manouba', 'تونس', 'أريانة', 'بن عروس', 'منوبة'];
const INTERIOR_GOVS = [
  'siliana', 'kef', 'jendouba', 'béja', 'beja', 'bizerte', 'nabeul', 'zaghouan',
  'sousse', 'monastir', 'mahdia', 'sfax', 'kairouan', 'kasserine', 'sidi bouzid',
  'gabès', 'gabes', 'médenine', 'medenine', 'tataouine', 'gafsa', 'tozeur', 'kébili', 'kebili',
  'سليانة', 'الكاف', 'جندوبة', 'باجة', 'بنزرت', 'نابل', 'زغوان', 'سوسة', 'المنستير',
  'المهدية', 'صفاقس', 'القيروان', 'القصرين', 'سيدي بوزيد', 'قابس', 'مدنين', 'تطاوين', 'قفصة', 'توزر', 'قبلي',
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithExponentialBackoff(
  url: string,
  options: {
    maxRetries?: number;
    baseDelayMs?: number;
    timeoutMs?: number;
    responseType?: 'text' | 'buffer';
  } = {}
): Promise<{
  ok: boolean;
  status: number | null;
  text?: string;
  buffer?: Buffer;
  attempts: number;
  duration_ms: number;
  error?: string;
}> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 600;
  const timeoutMs = options.timeoutMs ?? 15000;
  const started = Date.now();

  const urlCheck = await validatePublicHttpUrl(url);
  if (!urlCheck.valid) {
    return {
      ok: false,
      status: null,
      attempts: 0,
      duration_ms: Date.now() - started,
      error: urlCheck.reason || 'URL non autorisée',
    };
  }

  let lastStatus: number | null = null;
  let lastError: string | undefined;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(urlCheck.parsed!.toString(), {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ICC-Observatory-Tunisie/1.0)',
          'Accept': 'text/html,application/json,application/csv,text/csv,*/*;q=0.8',
          'Accept-Language': 'fr-TN,fr;q=0.9,ar;q=0.8',
        },
      });
      clearTimeout(timer);
      lastStatus = res.status;

      if (res.ok) {
        if (options.responseType === 'buffer') {
          const ab = await res.arrayBuffer();
          return {
            ok: true,
            status: res.status,
            buffer: Buffer.from(ab),
            attempts: attempt,
            duration_ms: Date.now() - started,
          };
        }
        const text = await res.text();
        return {
          ok: true,
          status: res.status,
          text,
          attempts: attempt,
          duration_ms: Date.now() - started,
        };
      }

      lastError = `HTTP ${res.status}`;
      // Retry on 429 or 5xx, break immediately on permanent 404/403
      if (res.status !== 429 && res.status < 500) {
        break;
      }
    } catch (err) {
      clearTimeout(timer);
      lastError = err instanceof Error ? err.message : String(err);
    }

    if (attempt < maxRetries) {
      const delay = baseDelayMs * Math.pow(2, attempt - 1);
      await sleep(delay);
    }
  }

  return {
    ok: false,
    status: lastStatus,
    attempts: maxRetries,
    duration_ms: Date.now() - started,
    error: lastError || 'Échec réseau après retries',
  };
}

export function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const lines: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  // Detect delimiter from first line when outside quotes
  const firstLine = cleaned.split(/\r?\n/)[0] || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((c) => c !== '')) lines.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        if (currentRow.some((c) => c !== '')) lines.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((c) => c !== '')) lines.push(currentRow);
  }

  if (lines.length < 2) return [];
  const headers = lines[0].map((h) => h.trim());
  const out: Array<Record<string, string>> = [];
  for (let r = 1; r < lines.length; r++) {
    const rowArr = lines[r];
    if (rowArr.length === 1 && rowArr[0] === '') continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = (rowArr[c] ?? '').trim();
    }
    out.push(obj);
  }
  return out;
}

export function parseNumericTnd(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const s = String(raw).trim();
  if (!s || s === '-' || s === 'N/A' || s === 'null') return null;
  // Normalize space-separated thousands and French decimals if no dot is present
  let normalized = s.replace(/\s+/g, '').replace(/\u00a0/g, '');
  if (normalized.includes(',') && !normalized.includes('.')) {
    normalized = normalized.replace(',', '.');
  } else {
    normalized = normalized.replace(/,/g, '');
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

export function classifyGboProgram(rawText: string): OpenBudgetGboProgram {
  const lower = rawText.toLowerCase();
  if (/patrimoine|التراث|amvppc|inp|musée|musee|monument|archéolog/i.test(lower)) {
    return 'Patrimoine';
  }
  if (
    /\barts?\b|الفنون|livre|lecture|الكتاب|المطالعة|cinéma|cinema|cnci|musique|théâtre|theatre|créat|lettres|audiovisuel|edition|édition|السمعية|المسرح|السينما/i.test(
      lower
    )
  ) {
    return 'Arts, Lettres et Industries Créatives';
  }
  if (/action culturelle|العمل الثقافي|régional|regional|maison de la culture|délégation|commissariat|المندوبية الجهوية|festival.*région/i.test(lower)) {
    return 'Action culturelle régionale';
  }
  if (/pilotage|القيادة|المساندة|soutien|appui|administrat|gouvernance/i.test(lower)) {
    return 'Pilotage et soutien administratif';
  }
  return 'Autre / Non classé';
}

export function classifyExpenseType(
  rawText: string,
  dataset?: OpenBudgetSourceDataset
): OpenBudgetExpenseType {
  const lower = rawText.toLowerCase();
  if (dataset === 'openbudget_intervention') {
    return 'Intervention / Subvention';
  }
  if (
    /intervention|تدخلات|subvention|aide aux|bourse|fonds de soutien|cnci|soutien aux|منح|دعم|جمعيات/i.test(
      lower
    )
  ) {
    return 'Intervention / Subvention';
  }
  if (
    dataset === 'openbudget_development' ||
    /titre\s*ii\b|titre\s*2\b|investissement|إستثمار|développement|تنمية|équipement|aménagement|numérisation|réhabilitation|تأهيل|construction/i.test(
      lower
    )
  ) {
    return 'Titre II';
  }
  return 'Titre I';
}

export function classifyGeoZone(rawText: string): {
  zone: OpenBudgetGeoZone;
  gouvernorat?: string;
} {
  const lower = rawText.toLowerCase();
  for (const gov of GRAND_TUNIS_GOVS) {
    if (lower.includes(gov)) {
      return {
        zone: 'Grand Tunis',
        gouvernorat: gov.length > 2 ? gov.charAt(0).toUpperCase() + gov.slice(1) : gov,
      };
    }
  }
  for (const gov of INTERIOR_GOVS) {
    if (lower.includes(gov)) {
      return {
        zone: 'Régions Intérieures',
        gouvernorat: gov.charAt(0).toUpperCase() + gov.slice(1),
      };
    }
  }
  if (/central|المركزي|ministère|direction générale|الإدارة العامة|cabinet/i.test(lower)) {
    return { zone: 'Central / National' };
  }
  return { zone: 'Non spécifié' };
}

export function isAffairesCulturellesRow(row: Record<string, string>): boolean {
  const joinedMission = `${row.mission_fr || ''} ${row.mission_ar || ''} ${row.mission || ''}`.toLowerCase();
  const missionCode = String(row.mission_code || '').trim();
  if (missionCode === '21') return true;
  return (
    joinedMission.includes('affaires culturelles') ||
    joinedMission.includes('الشؤون الثقافية')
  );
}

export function computeExecutionRate(
  vote: number | null,
  paye: number | null
): number | null {
  if (vote === null || paye === null || vote <= 0) return null;
  return Math.round((paye / vote) * 10000) / 100;
}

function stableRecordId(parts: Array<string | number>): string {
  const hash = crypto
    .createHash('sha1')
    .update(parts.map((p) => String(p)).join('|'))
    .digest('hex')
    .slice(0, 12);
  return `ob-${hash}`;
}

export function mapOpenBudgetCsvRow(
  row: Record<string, string>,
  dataset: OpenBudgetSourceDataset,
  sourceUrl: string,
  defaultYear?: number
): OpenBudgetRecord | null {
  const annee = Number(row.year || row.annee || defaultYear);
  if (!Number.isFinite(annee) || annee < 2000 || annee > 2100) return null;

  const programRaw =
    row.nat_program_fr ||
    row.program_fr ||
    row.programme ||
    row.nat_program_ar ||
    row.program_ar ||
    'Non spécifié';

  const subProgramOrAct = [
    row.sprogram_fr || row.sprogram_ar || '',
    row.activite_fr || row.article_fr || row.activite_ar || row.article_ar || '',
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' — ') || programRaw;

  const uo = (row.unite_op_fr || row.unite_op_ar || '').trim() || undefined;

  const montantVote =
    parseNumericTnd(row['Loi des finances (Dépenses)']) ??
    parseNumericTnd(row['Crédits ouverts']) ??
    parseNumericTnd(row.montant_vote_tnd);
  const montantEngage =
    parseNumericTnd(row['Crédits ordonnancés']) ??
    parseNumericTnd(row['Crédits engagés']) ??
    parseNumericTnd(row.montant_engage_tnd);
  const montantPaye =
    parseNumericTnd(row['Crédits payés']) ??
    parseNumericTnd(row.montant_paye_tnd);

  const combinedText = `${programRaw} ${subProgramOrAct} ${uo || ''} ${row.partie_fr || ''} ${row.type_depense || ''}`;
  const geo = classifyGeoZone(`${subProgramOrAct} ${uo || ''}`);

  const codePath = [row.program_code, row.sprogram_code, row.uo_code, row.activite_code, row.article_code]
    .filter(Boolean)
    .join('.');

  return {
    id: stableRecordId([
      annee,
      dataset,
      codePath || programRaw,
      subProgramOrAct,
      uo || '',
    ]),
    annee,
    source_url: sourceUrl,
    source_dataset: dataset,
    source_page_or_section: `Open Budget CSV (${dataset}${codePath ? ` • code ${codePath}` : ''})`,
    mission: row.mission_fr || 'Affaires Culturelles',
    mission_code: row.mission_code || '21',
    programme: classifyGboProgram(combinedText),
    programme_gbo_canonique: classifyGboProgram(combinedText),
    programme_raw: programRaw,
    sous_programme_ou_activite: subProgramOrAct,
    unite_operationnelle: uo,
    type_depense: classifyExpenseType(combinedText, dataset),
    type_depense_detail: row.partie_fr || row.article_fr || undefined,
    zone_geographique: geo.zone,
    gouvernorat: geo.gouvernorat,
    montant_vote_tnd: montantVote,
    montant_engage_tnd: montantEngage,
    montant_paye_tnd: montantPaye,
    taux_execution: computeExecutionRate(montantVote, montantPaye),
    verification_status: 'official_open_data',
    ingested_at: new Date().toISOString(),
  };
}

interface DataConfigEntry {
  year?: number | string;
  dashboard_id?: string;
  data?: Array<{ id?: string; slug?: string; name?: string }>;
}

export function extractDataConfigFromHtml(html: string): DataConfigEntry[] {
  const match = html.match(/const\s+dataConfig\s*=\s*(\[[\s\S]*?\]);/);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[1]);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function extractPdfDocumentsFromHtml(
  html: string,
  portalUrl: string,
  portal: OpenBudgetOfficialDocument['portal'],
  defaultType: OpenBudgetOfficialDocument['type']
): OpenBudgetOfficialDocument[] {
  const docs: OpenBudgetOfficialDocument[] = [];
  const anchors = html.matchAll(/<a[^>]+href=["']([^"']+\.pdf[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi);
  for (const m of anchors) {
    const rawHref = m[1];
    let decoded = rawHref;
    try {
      decoded = decodeURIComponent(rawHref);
    } catch {
      // keep raw
    }
    const anchorText = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const combined = `${decoded} ${anchorText}`;
    if (!/ثقاف|\bculture|\bculturel|\bculturelles|(?<![0-9])21[-_]/i.test(combined)) continue;
    if (/\bagriculture\b/i.test(combined)) continue;

    let absUrl = rawHref;
    try {
      absUrl = new URL(rawHref, portalUrl).toString();
    } catch {
      continue;
    }

    const yearMatch = combined.match(/\b(201[89]|202[0-9])\b/);
    const filename = decoded.split('/').pop() || 'document.pdf';
    const isRap = /rap\b|تقرير.*الأداء|rapport annuel/i.test(combined);
    const isPap = /pap\b|المشروع السنوي|projet annuel/i.test(combined);

    docs.push({
      id: stableRecordId([absUrl]),
      titre: filename.replace(/\.pdf$/i, ''),
      type: isRap ? 'rap' : isPap ? 'pap' : defaultType,
      annee: yearMatch ? Number(yearMatch[1]) : null,
      url: absUrl,
      portal,
      discovered_at: new Date().toISOString(),
      mission_match: 'Mission 21 — Affaires Culturelles',
    });
  }
  return docs;
}

export async function crawlOfficialOpenBudgetPortal(options: {
  years?: number[];
  maxRetries?: number;
} = {}): Promise<{
  state: OpenBudgetStoreState;
  run: OpenBudgetIngestionRun;
}> {
  const startedAt = new Date().toISOString();
  const targetYears = new Set(options.years?.length ? options.years : [2022, 2023, 2024, 2025, 2026]);
  const attempts: OpenBudgetFetchAttempt[] = [];
  const allNewRecords: OpenBudgetRecord[] = [];
  const replacedKeys: Array<{ annee: number; source_dataset: string }> = [];
  const bgeUpdates: OpenBudgetBgeYear[] = [];
  const documents: OpenBudgetOfficialDocument[] = [];
  const coveredYears = new Set<number>();
  let anyOpenBudgetSuccess = false;

  // 1. Crawl Open Budget programmatic CSV datasets
  for (const page of DASHBOARD_PAGES) {
    const pageFetch = await fetchWithExponentialBackoff(page.url, {
      maxRetries: options.maxRetries ?? 3,
    });
    attempts.push({
      url: page.url,
      source_label: page.label,
      attempts: pageFetch.attempts,
      status: pageFetch.status,
      ok: pageFetch.ok,
      duration_ms: pageFetch.duration_ms,
      error: pageFetch.error,
      records_extracted: 0,
    });

    if (!pageFetch.ok || !pageFetch.text) continue;
    const configs = extractDataConfigFromHtml(pageFetch.text);

    for (const cfg of configs) {
      const y = Number(cfg.year);
      if (!Number.isFinite(y) || !targetYears.has(y)) continue;
      if (!cfg.dashboard_id || !Array.isArray(cfg.data) || cfg.data.length === 0) continue;

      // Take primary dataset entry per year/dashboard (skip monthly duplicates if annual exists)
      const primary = cfg.data[0];
      if (!primary?.id) continue;

      // Gentle pacing + endpoint metadata warm-up (Open Budget UI calls get_filename_query before download)
      await sleep(160);
      await fetchWithExponentialBackoff(
        `${OPEN_BUDGET_BASE}/get_filename_query/${cfg.dashboard_id}/csv/${primary.id}/`,
        { maxRetries: 1, timeoutMs: 8000 }
      );

      const csvUrl = `${OPEN_BUDGET_BASE}/download_query_file/${cfg.dashboard_id}/csv/${primary.id}/`;
      const csvFetch = await fetchWithExponentialBackoff(csvUrl, {
        maxRetries: options.maxRetries ?? 3,
        timeoutMs: 25000,
      });

      let rows: Array<Record<string, string>> = [];
      let usedUrl = csvUrl;
      let usedFallback: string | undefined;
      let usedStatus = csvFetch.status;
      let usedOk = csvFetch.ok && Boolean(csvFetch.text);
      let usedAttempts = csvFetch.attempts;
      let usedDuration = csvFetch.duration_ms;
      let usedError = csvFetch.error;

      if (csvFetch.ok && csvFetch.text) {
        rows = parseCsvRows(csvFetch.text);
      } else {
        // Format fallback to XLSX if CSV endpoint returns 500 or times out
        const xlsxUrl = `${OPEN_BUDGET_BASE}/download_query_file/${cfg.dashboard_id}/xlsx/${primary.id}/`;
        await fetchWithExponentialBackoff(
          `${OPEN_BUDGET_BASE}/get_filename_query/${cfg.dashboard_id}/xlsx/${primary.id}/`,
          { maxRetries: 1, timeoutMs: 8000 }
        );
        const xlsxFetch = await fetchWithExponentialBackoff(xlsxUrl, {
          maxRetries: 2,
          timeoutMs: 25000,
          responseType: 'buffer',
        });
        usedDuration += xlsxFetch.duration_ms;
        usedAttempts += xlsxFetch.attempts;
        if (xlsxFetch.ok && xlsxFetch.buffer) {
          const wb = XLSX.read(xlsxFetch.buffer, { type: 'buffer' });
          const sheet = wb.Sheets[wb.SheetNames[0]];
          if (sheet) {
            const rawObjs = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
            rows = rawObjs.map((o) => {
              const strRow: Record<string, string> = {};
              for (const [k, v] of Object.entries(o)) strRow[k] = String(v ?? '').trim();
              return strRow;
            });
            usedUrl = xlsxUrl;
            usedFallback = 'Fallback XLSX';
            usedStatus = xlsxFetch.status;
            usedOk = true;
            usedError = undefined;
          }
        }
      }

      const attemptEntry: OpenBudgetFetchAttempt = {
        url: usedUrl,
        source_label: `${page.label} (${y})`,
        attempts: usedAttempts,
        status: usedStatus,
        ok: usedOk,
        fallback_used: usedFallback,
        duration_ms: usedDuration,
        error: usedError,
        records_extracted: 0,
      };
      attempts.push(attemptEntry);

      if (!usedOk) continue;

      anyOpenBudgetSuccess = true;
      replacedKeys.push({ annee: y, source_dataset: page.dataset });
      coveredYears.add(y);

      // Extract BGE totals from lf-program across ALL missions
      if (page.dataset === 'openbudget_lf_program') {
        let totalBgeVote = 0;
        let totalBgePaye = 0;
        let hasVote = false;
        let hasPaye = false;
        for (const r of rows) {
          const v =
            parseNumericTnd(r['Loi des finances (Dépenses)']) ??
            parseNumericTnd(r['Crédits ouverts']);
          const p = parseNumericTnd(r['Crédits payés']);
          if (v !== null) {
            totalBgeVote += v;
            hasVote = true;
          }
          if (p !== null) {
            totalBgePaye += p;
            hasPaye = true;
          }
        }
        if (hasVote || hasPaye) {
          bgeUpdates.push({
            annee: y,
            bge_vote_tnd: hasVote ? totalBgeVote : null,
            bge_paye_tnd: hasPaye ? totalBgePaye : null,
            source_url: usedUrl,
            source_label: `Open Budget LFI/CP ${y} (somme toutes missions)`,
            updated_at: new Date().toISOString(),
          });
        }
      }

      let extractedCount = 0;
      for (const row of rows) {
        if (!isAffairesCulturellesRow(row)) continue;
        const rec = mapOpenBudgetCsvRow(row, page.dataset, usedUrl, y);
        if (rec) {
          allNewRecords.push(rec);
          extractedCount++;
        }
      }
      attemptEntry.records_extracted = extractedCount;
      documents.push({
        id: stableRecordId([usedUrl]),
        titre: primary.name || `Dataset ${page.dataset} ${y}`,
        type: 'open_data_csv',
        annee: y,
        url: usedUrl,
        portal: 'openbudget.finances.gov.tn',
        discovered_at: new Date().toISOString(),
        mission_match: 'Mission 21 — Affaires Culturelles',
      });
    }
  }

  // 2. Fallback / documentary discovery on finances.gov.tn (budgets_ministeres & pap_rap)
  const docPortals: Array<{
    baseUrl: string;
    portal: OpenBudgetOfficialDocument['portal'];
    type: OpenBudgetOfficialDocument['type'];
    label: string;
  }> = [
    {
      baseUrl: `${FINANCES_BASE}/fr/budgets_ministeres`,
      portal: 'finances.gov.tn/budgets_ministeres',
      type: 'fascicule_budget',
      label: 'Ministère des Finances — Fascicules budgétaires',
    },
    {
      baseUrl: `${FINANCES_BASE}/fr/pap_rap`,
      portal: 'finances.gov.tn/pap_rap',
      type: 'pap',
      label: 'Ministère des Finances — PAP / RAP',
    },
  ];

  for (const dp of docPortals) {
    for (let pageNum = 0; pageNum <= 2; pageNum++) {
      const targetUrl = pageNum === 0 ? dp.baseUrl : `${dp.baseUrl}?page=${pageNum}`;
      const res = await fetchWithExponentialBackoff(targetUrl, {
        maxRetries: options.maxRetries ?? 2,
      });
      const extractedDocs =
        res.ok && res.text
          ? extractPdfDocumentsFromHtml(res.text, targetUrl, dp.portal, dp.type)
          : [];
      for (const doc of extractedDocs) documents.push(doc);

      attempts.push({
        url: targetUrl,
        source_label: `${dp.label} (page ${pageNum + 1})`,
        attempts: res.attempts,
        status: res.status,
        ok: res.ok,
        fallback_used: !anyOpenBudgetSuccess && extractedDocs.length > 0 ? 'PDF Fascicules' : undefined,
        duration_ms: res.duration_ms,
        error: res.error,
        records_extracted: extractedDocs.length,
      });
    }
  }

  const completedAt = new Date().toISOString();
  const status: OpenBudgetIngestionRun['status'] =
    allNewRecords.length > 0
      ? attempts.some((a) => !a.ok)
        ? 'partial'
        : 'success'
      : documents.length > 0
      ? 'fallback_pdf_only'
      : 'failed';

  const run: OpenBudgetIngestionRun = {
    id: `obrun-${Date.now()}`,
    started_at: startedAt,
    completed_at: completedAt,
    mode: 'official_live_crawl',
    status,
    years_covered: Array.from(coveredYears).sort((a, b) => b - a),
    total_records_ingested: allNewRecords.length,
    total_documents_discovered: documents.length,
    attempts,
    summary:
      allNewRecords.length > 0
        ? `Collecte officielle Open Budget réussie : ${allNewRecords.length} lignes Mission Affaires Culturelles (${Array.from(coveredYears).sort().join(', ')}) + ${bgeUpdates.length} agrégats BGE + ${documents.length} documents officiels indexés.`
        : documents.length > 0
        ? `Fallback activé : flux Open Budget indisponible, ${documents.length} fascicules PDF officiels (finances.gov.tn) indexés.`
        : `Échec de collecte réseau sur Open Budget et finances.gov.tn.`,
  };

  const state = await openBudgetRepo.upsertOfficialBatch({
    replacedKeys,
    newRecords: allNewRecords,
    bgeUpdates,
    documents,
    run,
  });

  // Automatically sync discovered official URLs to Sources Web & Value Chain
  await propagateOpenBudgetToPillars(state);

  return { state: await openBudgetRepo.getState(), run };
}

export async function ingestUploadedBudgetBuffer(params: {
  fileName: string;
  buffer: Buffer;
  sourceUrl?: string;
  fallbackYear?: number;
}): Promise<{
  recordsAdded: number;
  indicatorsAdded: number;
  state: OpenBudgetStoreState;
  run: OpenBudgetIngestionRun;
}> {
  const startedAt = new Date().toISOString();
  const lower = params.fileName.toLowerCase();
  const sourceUrl = params.sourceUrl?.trim() || `file://${params.fileName}`;
  let rows: Array<Record<string, unknown>> = [];

  if (lower.endsWith('.json')) {
    const parsed = JSON.parse(params.buffer.toString('utf-8'));
    rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.records) ? parsed.records : [parsed];
  } else if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    rows = parseCsvRows(params.buffer.toString('utf-8'));
  } else {
    const wb = XLSX.read(params.buffer, { type: 'buffer' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (sheet) {
      rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    }
  }

  const records: OpenBudgetRecord[] = [];
  const indicators: PapRapIndicator[] = [];
  const years = new Set<number>();

  const pick = (row: Record<string, unknown>, candidates: string[]): string => {
    for (const c of candidates) {
      for (const [k, v] of Object.entries(row)) {
        if (k.trim().toLowerCase() === c.toLowerCase() && String(v ?? '').trim() !== '') {
          return String(v).trim();
        }
      }
    }
    return '';
  };

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const indicateurName = pick(r, ['indicateur', 'indicator', 'objectif_indicateur', 'intitule_indicateur']);
    if (indicateurName) {
      const annee = Number(pick(r, ['annee', 'year', 'exercice']) || params.fallbackYear || new Date().getFullYear());
      const cible = parseNumericTnd(pick(r, ['cible_pap', 'cible', 'prevision_pap', 'target']));
      const real = parseNumericTnd(pick(r, ['realisation_rap', 'realisation', 'realise', 'actual']));
      const taux =
        cible && real !== null && cible > 0
          ? Math.round((real / cible) * 10000) / 100
          : parseNumericTnd(pick(r, ['taux_realisation', 'taux']));
      const prog = pick(r, ['programme', 'program_fr', 'programme_gbo']) || 'Arts, Lettres et Industries Créatives';
      if (Number.isFinite(annee)) years.add(annee);
      indicators.push({
        id: stableRecordId(['pap', annee, indicateurName, prog]),
        annee,
        programme: classifyGboProgram(prog),
        sous_programme: pick(r, ['sous_programme', 'sprogram_fr']) || undefined,
        indicateur: indicateurName,
        unite: pick(r, ['unite', 'unit']) || '%',
        cible_pap: cible,
        realisation_rap: real,
        taux_realisation: taux,
        source_url: pick(r, ['source_url']) || sourceUrl,
        source_page_or_section:
          pick(r, ['source_page_or_section', 'page', 'section']) || `${params.fileName} (ligne ${i + 2})`,
        verification_status: 'user_uploaded',
        notes: pick(r, ['notes', 'commentaire']) || undefined,
        updated_at: new Date().toISOString(),
      });
      continue;
    }

    const missionRaw = pick(r, ['mission', 'mission_fr', 'mission_ar']);
    // If file explicitly has multiple missions, filter to Affaires Culturelles; if no mission col, assume user uploaded Mission 21 extract
    if (
      missionRaw &&
      !/culturel|الشؤون الثقافية|21/i.test(`${missionRaw} ${pick(r, ['mission_code'])}`)
    ) {
      continue;
    }

    const annee = Number(pick(r, ['annee', 'year', 'exercice']) || params.fallbackYear || new Date().getFullYear());
    if (!Number.isFinite(annee)) continue;
    years.add(annee);

    const progRaw =
      pick(r, ['programme', 'program_fr', 'nat_program_fr', 'programme_raw']) ||
      'Non spécifié';
    const subProg =
      pick(r, ['sous_programme_ou_activite', 'sous_programme', 'activite', 'activite_fr', 'article_fr']) ||
      progRaw;
    const typeRaw = pick(r, ['type_depense', 'nature_economique', 'partie_fr', 'titre']);
    const vote = parseNumericTnd(
      pick(r, ['montant_vote_tnd', 'credits_votes', 'Loi des finances (Dépenses)', 'Crédits ouverts', 'vote'])
    );
    const engage = parseNumericTnd(
      pick(r, ['montant_engage_tnd', 'credits_engages', 'Crédits ordonnancés', 'engage'])
    );
    const paye = parseNumericTnd(
      pick(r, ['montant_paye_tnd', 'credits_payes', 'Crédits payés', 'paye'])
    );

    if (vote === null && engage === null && paye === null) continue;

    const combined = `${progRaw} ${subProg} ${typeRaw}`;
    const geo = classifyGeoZone(combined);
    records.push({
      id: stableRecordId([annee, 'upload', params.fileName, i, progRaw, subProg]),
      annee,
      source_url: pick(r, ['source_url']) || sourceUrl,
      source_dataset: 'uploaded_file',
      source_page_or_section:
        pick(r, ['source_page_or_section', 'page', 'section']) || `${params.fileName} (ligne ${i + 2})`,
      mission: missionRaw || 'Affaires Culturelles',
      mission_code: pick(r, ['mission_code']) || '21',
      programme: classifyGboProgram(combined),
      programme_gbo_canonique: classifyGboProgram(combined),
      programme_raw: progRaw,
      sous_programme_ou_activite: subProg,
      unite_operationnelle: pick(r, ['unite_operationnelle', 'unite_op_fr']) || undefined,
      type_depense: classifyExpenseType(typeRaw || combined),
      type_depense_detail: typeRaw || undefined,
      zone_geographique: geo.zone,
      gouvernorat: geo.gouvernorat,
      montant_vote_tnd: vote,
      montant_engage_tnd: engage,
      montant_paye_tnd: paye,
      taux_execution: computeExecutionRate(vote, paye),
      verification_status: 'user_uploaded',
      ingested_at: new Date().toISOString(),
    });
  }

  const run: OpenBudgetIngestionRun = {
    id: `obupload-${Date.now()}`,
    started_at: startedAt,
    completed_at: new Date().toISOString(),
    mode: 'file_upload',
    status: records.length + indicators.length > 0 ? 'success' : 'failed',
    years_covered: Array.from(years).sort((a, b) => b - a),
    total_records_ingested: records.length + indicators.length,
    total_documents_discovered: 0,
    attempts: [],
    summary: `Import fichier "${params.fileName}" : ${records.length} ligne(s) budgétaire(s) et ${indicators.length} indicateur(s) PAP/RAP intégrés.`,
  };

  let nextState = await openBudgetRepo.upsertRecords(records, run);
  if (indicators.length > 0) {
    nextState = await openBudgetRepo.upsertPapRapIndicators(indicators);
  }

  return {
    recordsAdded: records.length,
    indicatorsAdded: indicators.length,
    state: nextState,
    run,
  };
}

/**
 * Computes Observatory ratios for a given year WITHOUT double-counting overlapping views:
 * - Authoritative totals & GBO programs come from `openbudget_lf_program` (or user/manual/program fallback when absent)
 * - Economic nature (`Titre II` & `Intervention`) uses `openbudget_development` + `openbudget_intervention`,
 *   with `Titre I` derived transparently as LF Total - (Titre II + Intervention) if explicit `Titre I` records aren't loaded
 * - Regional disparities use `openbudget_program` (UO + Activité)
 */
export function computeOpenBudgetRatios(
  state: OpenBudgetStoreState,
  annee: number
): OpenBudgetRatios {
  const yearRecords = state.records.filter((r) => r.annee === annee);
  const lfRows = yearRecords.filter((r) => r.source_dataset === 'openbudget_lf_program');
  const progRows = yearRecords.filter((r) => r.source_dataset === 'openbudget_program');
  const devRows = yearRecords.filter((r) => r.source_dataset === 'openbudget_development');
  const intRows = yearRecords.filter((r) => r.source_dataset === 'openbudget_intervention');
  const customRows = yearRecords.filter(
    (r) => r.source_dataset === 'uploaded_file' || r.source_dataset === 'manual_verified' || r.source_dataset === 'finances_pdf_fascicule'
  );

  // Authoritative base rows for global Mission 21 total & GBO programs
  const authoritativeRows =
    lfRows.length > 0
      ? [...lfRows, ...customRows]
      : progRows.length > 0
      ? [...progRows, ...customRows]
      : customRows;

  let cultureVote = 0;
  let cultureEngage: number | null = null;
  let culturePaye = 0;

  const gboMap = new Map<OpenBudgetGboProgram, OpenBudgetProgramBreakdown>();
  const rawProgMap = new Map<string, OpenBudgetProgramBreakdown>();

  for (const r of authoritativeRows) {
    const v = r.montant_vote_tnd ?? 0;
    const p = r.montant_paye_tnd ?? 0;
    cultureVote += v;
    culturePaye += p;
    if (r.montant_engage_tnd !== null) {
      cultureEngage = (cultureEngage ?? 0) + r.montant_engage_tnd;
    }

    const gboEntry = gboMap.get(r.programme_gbo_canonique) || {
      programme: r.programme_gbo_canonique,
      vote_tnd: 0,
      engage_tnd: null,
      paye_tnd: 0,
      taux_execution: null,
      part_budget_pct: null,
      nb_lignes: 0,
    };
    gboEntry.vote_tnd += v;
    gboEntry.paye_tnd += p;
    if (r.montant_engage_tnd !== null) {
      gboEntry.engage_tnd = (gboEntry.engage_tnd ?? 0) + r.montant_engage_tnd;
    }
    gboEntry.nb_lignes += 1;
    gboMap.set(r.programme_gbo_canonique, gboEntry);

    const rawKey = r.programme_raw || r.programme;
    const rawEntry = rawProgMap.get(rawKey) || {
      programme: rawKey,
      vote_tnd: 0,
      engage_tnd: null,
      paye_tnd: 0,
      taux_execution: null,
      part_budget_pct: null,
      nb_lignes: 0,
    };
    rawEntry.vote_tnd += v;
    rawEntry.paye_tnd += p;
    if (r.montant_engage_tnd !== null) {
      rawEntry.engage_tnd = (rawEntry.engage_tnd ?? 0) + r.montant_engage_tnd;
    }
    rawEntry.nb_lignes += 1;
    rawProgMap.set(rawKey, rawEntry);
  }

  const finalizeBreakdown = (items: OpenBudgetProgramBreakdown[]) =>
    items
      .map((item) => ({
        ...item,
        taux_execution: computeExecutionRate(item.vote_tnd, item.paye_tnd),
        part_budget_pct:
          cultureVote > 0 ? Math.round((item.vote_tnd / cultureVote) * 10000) / 100 : null,
      }))
      .sort((a, b) => b.vote_tnd - a.vote_tnd);

  // Economic structure breakdown
  let titre2Vote = 0;
  let titre2Paye = 0;
  let interVote = 0;
  let interPaye = 0;
  let titre1Vote = 0;
  let titre1Paye = 0;

  if (devRows.length > 0 || intRows.length > 0) {
    for (const d of devRows) {
      if (d.type_depense === 'Titre II') {
        titre2Vote += d.montant_vote_tnd ?? 0;
        titre2Paye += d.montant_paye_tnd ?? 0;
      } else if (d.type_depense === 'Intervention / Subvention') {
        interVote += d.montant_vote_tnd ?? 0;
        interPaye += d.montant_paye_tnd ?? 0;
      }
    }
    for (const iRow of intRows) {
      interVote += iRow.montant_vote_tnd ?? 0;
      interPaye += iRow.montant_paye_tnd ?? 0;
    }
    for (const c of customRows) {
      if (c.type_depense === 'Titre I') {
        titre1Vote += c.montant_vote_tnd ?? 0;
        titre1Paye += c.montant_paye_tnd ?? 0;
      } else if (c.type_depense === 'Titre II') {
        titre2Vote += c.montant_vote_tnd ?? 0;
        titre2Paye += c.montant_paye_tnd ?? 0;
      } else {
        interVote += c.montant_vote_tnd ?? 0;
        interPaye += c.montant_paye_tnd ?? 0;
      }
    }
    // Derive residual Titre I (Rémunérations & Fonctionnement) when LF global is known and no explicit Titre I rows exist
    if (titre1Vote === 0 && cultureVote > titre2Vote + interVote) {
      titre1Vote = Math.max(0, cultureVote - (titre2Vote + interVote));
    }
    if (titre1Paye === 0 && culturePaye > titre2Paye + interPaye) {
      titre1Paye = Math.max(0, culturePaye - (titre2Paye + interPaye));
    }
  } else {
    for (const r of authoritativeRows) {
      if (r.type_depense === 'Titre I') {
        titre1Vote += r.montant_vote_tnd ?? 0;
        titre1Paye += r.montant_paye_tnd ?? 0;
      } else if (r.type_depense === 'Titre II') {
        titre2Vote += r.montant_vote_tnd ?? 0;
        titre2Paye += r.montant_paye_tnd ?? 0;
      } else {
        interVote += r.montant_vote_tnd ?? 0;
        interPaye += r.montant_paye_tnd ?? 0;
      }
    }
  }

  const pctOfCulture = (val: number) =>
    cultureVote > 0 ? Math.round((val / cultureVote) * 10000) / 100 : null;

  const artsIcBreakdown = gboMap.get('Arts, Lettres et Industries Créatives');
  const artsIcVote = artsIcBreakdown?.vote_tnd ?? 0;
  const artsIcPaye = artsIcBreakdown?.paye_tnd ?? 0;
  const ratioInvFonc =
    titre1Vote > 0
      ? Math.round(((titre2Vote + interVote) / titre1Vote) * 10000) / 100
      : null;
  const tauxAideCreation =
    interVote > 0
      ? computeExecutionRate(interVote, interPaye)
      : computeExecutionRate(artsIcVote, artsIcPaye);

  // Regional disparities from UO/Activité dataset (or custom fallback)
  const geoRows = progRows.length > 0 ? [...progRows, ...customRows] : authoritativeRows;
  let gtVote = 0;
  let gtPaye = 0;
  let regVote = 0;
  let regPaye = 0;
  let cenVote = 0;
  let cenPaye = 0;
  for (const r of geoRows) {
    if (r.zone_geographique === 'Grand Tunis') {
      gtVote += r.montant_vote_tnd ?? 0;
      gtPaye += r.montant_paye_tnd ?? 0;
    } else if (r.zone_geographique === 'Régions Intérieures') {
      regVote += r.montant_vote_tnd ?? 0;
      regPaye += r.montant_paye_tnd ?? 0;
    } else {
      cenVote += r.montant_vote_tnd ?? 0;
      cenPaye += r.montant_paye_tnd ?? 0;
    }
  }
  const territorialTotal = gtVote + regVote;

  // BGE weight
  const bge = state.bge_by_year[String(annee)];
  const bgeVote = bge?.bge_vote_tnd ?? null;
  const bgePaye = bge?.bge_paye_tnd ?? null;

  // PAP / RAP indicators
  const yearInds = state.pap_rap_indicators.filter((i) => i.annee === annee);
  const validRates = yearInds
    .map((i) => i.taux_realisation)
    .filter((t): t is number => t !== null && Number.isFinite(t));

  return {
    annee,
    bge_total_vote_tnd: bgeVote,
    bge_total_paye_tnd: bgePaye,
    culture_total_vote_tnd: cultureVote,
    culture_total_engage_tnd: cultureEngage,
    culture_total_paye_tnd: culturePaye,
    taux_execution_global: computeExecutionRate(cultureVote, culturePaye),
    poids_culture_bge_vote_pct:
      bgeVote && bgeVote > 0 ? Math.round((cultureVote / bgeVote) * 10000) / 100 : null,
    poids_culture_bge_paye_pct:
      bgePaye && bgePaye > 0 ? Math.round((culturePaye / bgePaye) * 10000) / 100 : null,
    structure: {
      titre_1_vote_tnd: titre1Vote,
      titre_1_paye_tnd: titre1Paye,
      titre_1_pct: pctOfCulture(titre1Vote),
      titre_2_vote_tnd: titre2Vote,
      titre_2_paye_tnd: titre2Paye,
      titre_2_pct: pctOfCulture(titre2Vote),
      intervention_vote_tnd: interVote,
      intervention_paye_tnd: interPaye,
      intervention_pct: pctOfCulture(interVote),
      arts_ic_vote_tnd: artsIcVote,
      arts_ic_pct: pctOfCulture(artsIcVote),
      ratio_investissement_fonctionnement_pct: ratioInvFonc,
      taux_execution_aide_creation_pct: tauxAideCreation,
    },
    disparites_regionales: {
      grand_tunis_vote_tnd: gtVote,
      grand_tunis_paye_tnd: gtPaye,
      regions_interieures_vote_tnd: regVote,
      regions_interieures_paye_tnd: regPaye,
      central_national_vote_tnd: cenVote,
      central_national_paye_tnd: cenPaye,
      grand_tunis_pct_territorial:
        territorialTotal > 0 ? Math.round((gtVote / territorialTotal) * 10000) / 100 : null,
      regions_interieures_pct_territorial:
        territorialTotal > 0 ? Math.round((regVote / territorialTotal) * 10000) / 100 : null,
      ratio_concentration_grand_tunis_vs_regions:
        regVote > 0 ? Math.round((gtVote / regVote) * 100) / 100 : null,
    },
    par_programme_gbo: finalizeBreakdown(Array.from(gboMap.values())),
    par_programme_officiel: finalizeBreakdown(Array.from(rawProgMap.values())),
    pap_rap_nb_indicateurs: yearInds.length,
    pap_rap_taux_realisation_moyen:
      validRates.length > 0
        ? Math.round((validRates.reduce((s, v) => s + v, 0) / validRates.length) * 100) / 100
        : null,
    note_methodologique:
      lfRows.length > 0
        ? 'Totaux basés sur Open Budget LFI/CP par programme ; investissement et interventions extraits des jeux dédiés ; Titre I (rémunérations/gestion) calculé par solde budgétaire hors double comptage ; répartition territoriale issue des Unités Opérationnelles.'
        : 'Totaux calculés à partir des lignes importées ou saisies pour cet exercice.',
  };
}

export async function propagateOpenBudgetToPillars(
  state: OpenBudgetStoreState,
  targetYear?: number
): Promise<{
  webWatchSourcesSynced: number;
  valueChainDossiersUpdated: number;
  yearsSynced: number[];
}> {
  let webWatchSourcesSynced = 0;
  let valueChainDossiersUpdated = 0;

  // 1. Register the 3 official Tunisian public-finance portals in Sources Web
  try {
    const wwState = await webWatchRepo.getState();
    const existingUrls = new Set(wwState.sources.map((s) => s.url));
    const officialWebSources = [
      {
        id: 'src-openbudget-tunisie',
        name: 'Open Budget Tunisie — Ministère des Finances (Mission 21 Culture)',
        url: 'https://openbudget.finances.gov.tn/fr/where-does-the-money-go-lf-program/',
        sourceType: 'Portail institutionnel' as const,
        sectors: [
          'Patrimoine culturel & Musées' as const,
          'Cinéma, Audiovisuel & Animation' as const,
          'Édition, Presse & Littérature' as const,
          'Musique, Spectacle vivant & Théâtre' as const,
        ],
        frequency: 'Hebdomadaire' as const,
        status: 'Actif' as const,
        extractedCount: state.records.length,
        notes:
          'Portail national GBO (LOB 2019-15) : crédits votés, ouverts, ordonnancés et payés de la Mission Affaires Culturelles.',
        keywords: ['open budget', 'gbo', 'mission 21', 'finances publiques'],
        discoveredFrom: 'manual' as const,
      },
      {
        id: 'src-finances-fascicules-mac',
        name: 'Ministère des Finances — Fascicules budgétaires Ministères',
        url: 'https://www.finances.gov.tn/fr/budgets_ministeres',
        sourceType: 'Portail institutionnel' as const,
        sectors: ['Patrimoine culturel & Musées' as const, 'Musique, Spectacle vivant & Théâtre' as const],
        frequency: 'Mensuel' as const,
        status: 'Actif' as const,
        extractedCount: state.discovered_documents.filter((d) => d.type === 'fascicule_budget').length,
        notes:
          'Dépôt officiel des fascicules budgétaires PDF détaillés par mission (Mission 21 Affaires Culturelles).',
        keywords: ['fascicule budgétaire', 'loi de finances', 'affaires culturelles'],
        discoveredFrom: 'manual' as const,
      },
      {
        id: 'src-finances-pap-rap-mac',
        name: 'Ministère des Finances — Projets & Rapports Annuels de Performances (PAP/RAP)',
        url: 'https://www.finances.gov.tn/fr/pap_rap',
        sourceType: 'Portail institutionnel' as const,
        sectors: [
          'Cinéma, Audiovisuel & Animation' as const,
          'Édition, Presse & Littérature' as const,
          'Musique, Spectacle vivant & Théâtre' as const,
        ],
        frequency: 'Mensuel' as const,
        status: 'Actif' as const,
        extractedCount: state.pap_rap_indicators.length,
        notes:
          'Indicateurs de performance PAP/RAP pour les filières Arts, Livre, Patrimoine et Action Culturelle.',
        keywords: ['pap', 'rap', 'indicateurs performance', 'mac'],
        discoveredFrom: 'manual' as const,
      },
    ];

    let changed = false;
    for (const src of officialWebSources) {
      if (!existingUrls.has(src.url)) {
        wwState.sources.unshift(src);
        existingUrls.add(src.url);
        webWatchSourcesSynced++;
        changed = true;
      }
    }
    if (changed) {
      wwState.updatedAt = new Date().toISOString();
      await webWatchRepo.saveState(wwState);
    }
  } catch {
    // Non-blocking
  }

  // 2. Propagate verified Open Budget records into the macro Value Chain dossier (strictly non-mixed)
  const years = Array.from(new Set(state.records.map((r) => r.annee))).sort((a, b) => b - a);
  const yearsToSync = targetYear ? years.filter((y) => y === targetYear) : years.slice(0, 2);

  if (yearsToSync.length > 0) {
    try {
      const dossiers = await valueChainRepo.listDossiers();
      const targetDossiers = dossiers.filter(
        (d) =>
          d.id === 'vc-tfanen-icc-tunisie-macro' ||
          /toutes filières|macro|tunisie/i.test(d.partie1.identification.filiereEtudiee)
      );

      for (const dossier of targetDossiers) {
        const flowPatches: FinancialFlowRow[] = [];
        for (const y of yearsToSync) {
          const ratios = computeOpenBudgetRatios(state, y);
          for (const prog of ratios.par_programme_gbo) {
            const sampleDoc =
              state.records.find(
                (r) => r.annee === y && r.programme_gbo_canonique === prog.programme
              )?.source_url || 'https://openbudget.finances.gov.tn/fr/where-does-the-money-go-lf-program/';

            if (prog.vote_tnd > 0) {
              flowPatches.push({
                id: stableRecordId(['vc-vote', y, prog.programme]),
                financeurOuPayeur: 'État Tunisien — Mission 21 (Affaires Culturelles)',
                beneficiaire: `Programme GBO : ${prog.programme}`,
                categorieFlux: 'budget_previsionnel',
                natureFlux: `Crédits votés LFI (${prog.programme})`,
                montant: Math.round(prog.vote_tnd),
                uniteMonetaire: 'TND',
                periode: String(y),
                statut: 'accordé',
                isObservedVsEstimate: 'donnee_observee',
                evidenceStatus: 'Fait documenté',
                source: sampleDoc,
                note: `Part Mission Culture : ${prog.part_budget_pct ?? 'N/D'}%${ratios.poids_culture_bge_vote_pct !== null ? ` • Poids Culture dans BGE ${y} : ${ratios.poids_culture_bge_vote_pct}%` : ''}`,
              });
            }
            if (prog.paye_tnd > 0) {
              flowPatches.push({
                id: stableRecordId(['vc-paye', y, prog.programme]),
                financeurOuPayeur: 'Trésor Public Tunisien — Exécution Mission 21',
                beneficiaire: `Programme GBO : ${prog.programme}`,
                categorieFlux: 'depense_realisee',
                natureFlux: `Crédits payés exécutés (${prog.programme})`,
                montant: Math.round(prog.paye_tnd),
                uniteMonetaire: 'TND',
                periode: String(y),
                statut: 'décaissé',
                isObservedVsEstimate: 'donnee_observee',
                evidenceStatus: 'Fait documenté',
                source: sampleDoc,
                note: `Taux d'exécution réel : ${prog.taux_execution ?? 'N/D'}%`,
              });
            }
          }
        }

        if (flowPatches.length > 0) {
          const { dossier: updated } = applyAgentPatchToDossier(
            dossier,
            {
              matriceFluxFinanciers: flowPatches,
            },
            []
          );
          await valueChainRepo.saveDossier(updated);
          valueChainDossiersUpdated++;
        }
      }
    } catch {
      // Non-blocking
    }
  }

  return {
    webWatchSourcesSynced,
    valueChainDossiersUpdated,
    yearsSynced: yearsToSync,
  };
}
