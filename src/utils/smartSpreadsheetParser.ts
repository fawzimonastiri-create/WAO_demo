import * as XLSX from 'xlsx';
import {
  BusinessModel,
  Governorate,
  ICCActor,
  ICCSector,
  ImportPreviewItem,
  LegalStatus,
  OrganizationType,
} from '../models/types';
import {
  BUSINESS_MODELS,
  GOVERNORATES,
  ICC_SECTORS,
  LEGAL_STATUSES,
  ORGANIZATION_TYPES,
} from '../models/constants';
import {
  isValidTunisianPostalCode,
  normalizeCanonicalLegalStatus,
  normalizeCanonicalOrganizationType,
} from '../models/actorCanonical';

export type TargetActorField =
  | keyof ICCActor
  | 'social_facebook'
  | 'social_instagram'
  | 'social_linkedin'
  | 'social_youtube'
  | 'ignore';

export interface SpreadsheetAnomaly {
  rowIndex: number; // 1-based data row index
  column?: string;
  code:
    | 'header_offset'
    | 'empty_or_total_row_removed'
    | 'swapped_lat_lng'
    | 'out_of_tunisia_coords'
    | 'decimal_comma_fixed'
    | 'url_scheme_added'
    | 'email_invalid'
    | 'governorate_normalized'
    | 'sector_mapped_tfanen'
    | 'sector_inferred_keywords'
    | 'excluded_artisanat_tfanen'
    | 'duplicate_in_file'
    | 'duplicate_in_db'
    | 'missing_required'
    | 'column_shifted_email_url';
  severity: 'error' | 'warning' | 'fixed' | 'info';
  message: string;
}

export interface ParsedSheetStructure {
  sheetName: string;
  allSheetNames: string[];
  detectedHeaderRowIndex: number; // 0-based index in raw matrix
  removedEmptyOrSummaryRows: number;
  headers: string[];
  rows: any[][];
  structuralNotes: string[];
  inferredColumnHints: Record<string, { suggestedField: TargetActorField; confidence: number; reason: string }>;
}

export interface EnrichedImportPreviewItem extends ImportPreviewItem {
  rowNumber: number;
  anomalies: SpreadsheetAnomaly[];
  autoFixes: string[];
  tfanenContext?: {
    officialSectorName: string;
    natCodes: string[];
    isExcludedDomain?: boolean;
  };
  webEnrichment?: {
    matchedWebSourceName?: string;
    liveHttpChecked?: boolean;
    liveHttpOk?: boolean;
    fetchedTitle?: string;
    error?: string;
  };
}

const KNOWN_HEADER_KEYWORDS = [
  'nom',
  'name',
  'organisme',
  'acteur',
  'structure',
  'raison sociale',
  'secteur',
  'filiere',
  'filière',
  'gouvernorat',
  'region',
  'région',
  'ville',
  'email',
  'mail',
  'telephone',
  'téléphone',
  'tel',
  'site',
  'web',
  'url',
  'adresse',
  'matricule',
  'rne',
  'lat',
  'lng',
  'lon',
  'statut',
  'type',
];

export function stripAccentsAndNormalize(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function detectCsvSeparator(sampleText: string): string {
  const firstLines = sampleText.split(/\r?\n/).slice(0, 5).join('\n');
  const counts = [
    { sep: ';', count: (firstLines.match(/;/g) || []).length },
    { sep: ',', count: (firstLines.match(/,/g) || []).length },
    { sep: '\t', count: (firstLines.match(/\t/g) || []).length },
    { sep: '|', count: (firstLines.match(/\|/g) || []).length },
  ].sort((a, b) => b.count - a.count);
  return counts[0].count > 0 ? counts[0].sep : ',';
}

function decodeSpreadsheetBuffer(buffer: ArrayBuffer, fileName: string): XLSX.WorkBook {
  const isCsv = fileName.toLowerCase().endsWith('.csv') || fileName.toLowerCase().endsWith('.txt');
  if (!isCsv) {
    return XLSX.read(buffer, { type: 'array', cellDates: true });
  }

  // Try UTF-8 first; fallback to Windows-1252 (frequent in French/Tunisian Excel CSV exports)
  let text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  if (text.includes('\uFFFD')) {
    try {
      text = new TextDecoder('windows-1252', { fatal: false }).decode(buffer);
    } catch {
      // keep utf-8 decoded text
    }
  }
  const cleanText = text.replace(/^\uFEFF/, '');
  const sep = detectCsvSeparator(cleanText);
  return XLSX.read(cleanText, { type: 'string', FS: sep, raw: false });
}

function applyMergedCellValues(ws: XLSX.WorkSheet, matrix: any[][]): number {
  const merges = ws['!merges'] || [];
  let filled = 0;
  for (const m of merges) {
    const topVal = matrix[m.s.r]?.[m.s.c];
    if (topVal === undefined || topVal === null || String(topVal).trim() === '') continue;
    for (let r = m.s.r; r <= m.e.r; r++) {
      if (!matrix[r]) continue;
      for (let c = m.s.c; c <= m.e.c; c++) {
        if (r === m.s.r && c === m.s.c) continue;
        const curr = matrix[r][c];
        if (curr === undefined || curr === null || String(curr).trim() === '') {
          matrix[r][c] = topVal;
          filled++;
        }
      }
    }
  }
  return filled;
}

function isSummaryOrNoiseRow(row: any[]): boolean {
  const nonEmpty = row.map((c) => String(c ?? '').trim()).filter(Boolean);
  if (nonEmpty.length === 0) return true;
  const first = stripAccentsAndNormalize(nonEmpty[0]);
  if (
    first === 'total' ||
    first.startsWith('total ') ||
    first.startsWith('sous-total') ||
    first.startsWith('source :') ||
    first.startsWith('note :')
  ) {
    return true;
  }
  // Single-cell banner row when there are >= 3 columns later
  if (nonEmpty.length === 1 && row.length >= 4 && first.length > 30) {
    return true;
  }
  return false;
}

function scoreRowAsHeader(row: any[]): number {
  const cells = row.map((c) => stripAccentsAndNormalize(String(c ?? '')));
  const nonEmpty = cells.filter(Boolean);
  if (nonEmpty.length < 2) return -1;

  let score = nonEmpty.length;
  for (const cell of nonEmpty) {
    if (KNOWN_HEADER_KEYWORDS.some((kw) => cell.includes(stripAccentsAndNormalize(kw)))) {
      score += 5;
    }
    if (/^\d+$/.test(cell) || cell.includes('@') || cell.startsWith('http')) {
      score -= 4;
    }
  }
  return score;
}

function inferColumnMappingByHeaderAndSamples(
  header: string,
  sampleValues: any[]
): { suggestedField: TargetActorField; confidence: number; reason: string } {
  const lower = stripAccentsAndNormalize(header);

  const byHeader: Array<[RegExp, TargetActorField, string]> = [
    [/(typologie_organisation|type.?d.?organisation|type.?org)/, 'organizationType', 'Intitulé typologie organisation'],
    [/^(nom|name|acteur|organisme|structure|raison|denomination|etablissement|organisation)$/, 'officialName', 'Clé canonique nom / Dénomination'],
    [/^(nom|name|acteur|organisme|structure|raison|denomination|etablissement)/, 'officialName', 'Intitulé nom/organisme'],
    [/(nom officiel|official|raison sociale|entite|^organisation$)/, 'officialName', 'Intitulé nom officiel'],
    [/(sigle_acronyme|sigle|alternat|acronyme|abreviation)/, 'alternativeName', 'Intitulé sigle/alternatif'],
    [/(matricule_fiscal|matricule|rne|fiscal|identifiant unique|\bmf\b|tax)/, 'taxRegistrationNumber', 'Identifiant légal/RNE'],
    [/(desc|presentation|resume|mission|objet)/, 'description', 'Intitulé description'],
    [/(filieres_secondaires|secteurs_secondaires|secteur.*second)/, 'secondarySectors', 'Intitulé filières secondaires'],
    [/(sous.?secteur|specialit|branche secondaire)/, 'subsector', 'Intitulé sous-secteur'],
    [/(filiere_icc_principale|filiere|secteur|domaine|icc|categorie)/, 'mainSector', 'Intitulé filière/secteur'],
    [/(gouvernorat|region|wilaya|governorate|ville)/, 'governorate', 'Intitulé gouvernorat/région'],
    [/(delegation)/, 'delegation', 'Intitulé délégation'],
    [/(localite|quartier)/, 'locality', 'Intitulé localité'],
    [/(code_postal|postal|cp\b)/, 'postalCode', 'Intitulé code postal'],
    [/(adresse_physique|adresse|address|rue|avenue)/, 'address', 'Intitulé adresse'],
    [/(geocoding_precision|precision|geo_precision)/, 'geoPrecision', 'Intitulé précision GPS'],
    [/(^lat|latitude)/, 'latitude', 'Intitulé latitude'],
    [/(^lon|^lng|longitude)/, 'longitude', 'Intitulé longitude'],
    [/(^email$|mail|courriel|e-mail)/, 'publicEmail', 'Intitulé email'],
    [/(^telephone$|tel|phone|gsm|mobile|fax)/, 'publicPhone', 'Intitulé téléphone'],
    [/(^site_web$|site|web|homepage|lien)/, 'website', 'Intitulé site web'],
    [/(facebook|\bfb\b)/, 'social_facebook', 'Réseau social Facebook'],
    [/(instagram|\big\b)/, 'social_instagram', 'Réseau social Instagram'],
    [/(linkedin)/, 'social_linkedin', 'Réseau social LinkedIn'],
    [/(youtube|\byt\b)/, 'social_youtube', 'Réseau social YouTube'],
    [/(reseaux_sociaux)/, 'socialLinks', 'Réseaux sociaux (JSON)'],
    [/(source.?url|url.?source|lien.?source)/, 'sourceUrl', 'Intitulé URL source'],
    [/(ref|document|decret|jort|registre)/, 'sourceReference', 'Intitulé référence source'],
    [/(typologie_organisation|type|forme)/, 'organizationType', 'Intitulé typologie organisation'],
    [/(statut_juridique|statut jurid|forme jurid|legal)/, 'legalStatus', 'Intitulé statut juridique'],
    [/(modele|business)/, 'businessModel', 'Intitulé modèle économique'],
  ];

  for (const [regex, field, reason] of byHeader) {
    if (regex.test(lower)) {
      return { suggestedField: field, confidence: 0.92, reason };
    }
  }

  // Content-based inference (especially useful for reorganized / unnamed columns!)
  const strs = sampleValues.map((v) => String(v ?? '').trim()).filter(Boolean);
  if (strs.length === 0) return { suggestedField: 'ignore', confidence: 0, reason: 'Colonne vide' };

  const emailHits = strs.filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)).length;
  if (emailHits / strs.length >= 0.5) {
    return { suggestedField: 'publicEmail', confidence: 0.88, reason: 'Contenu détecté : adresses email' };
  }

  const urlHits = strs.filter((s) => /^(https?:\/\/|www\.)/i.test(s)).length;
  if (urlHits / strs.length >= 0.5) {
    return { suggestedField: 'website', confidence: 0.85, reason: 'Contenu détecté : URLs web' };
  }

  const govNames = new Set(GOVERNORATES.map((g) => stripAccentsAndNormalize(g.name)));
  const govHits = strs.filter((s) => govNames.has(stripAccentsAndNormalize(s))).length;
  if (govHits / strs.length >= 0.4) {
    return { suggestedField: 'governorate', confidence: 0.86, reason: 'Contenu détecté : gouvernorats tunisiens' };
  }

  const phoneHits = strs.filter((s) => /^(\+?216)?[\s.-]*\d{2}[\s.-]*\d{3}[\s.-]*\d{3}$/.test(s)).length;
  if (phoneHits / strs.length >= 0.4) {
    return { suggestedField: 'publicPhone', confidence: 0.82, reason: 'Contenu détecté : numéros tunisiens' };
  }

  const numVals = strs.map((s) => parseFloat(s.replace(',', '.'))).filter((n) => !Number.isNaN(n));
  if (numVals.length / strs.length >= 0.6) {
    const latRange = numVals.filter((n) => n >= 30 && n <= 38).length;
    const lngRange = numVals.filter((n) => n >= 7 && n <= 12.5).length;
    if (latRange > lngRange && latRange / numVals.length >= 0.6) {
      return { suggestedField: 'latitude', confidence: 0.78, reason: 'Contenu détecté : latitudes Tunisie (30–38°)' };
    }
    if (lngRange / numVals.length >= 0.6) {
      return { suggestedField: 'longitude', confidence: 0.78, reason: 'Contenu détecté : longitudes Tunisie (7–12°)' };
    }
  }

  return { suggestedField: 'ignore', confidence: 0.1, reason: 'Non reconnu automatiquement' };
}

/**
 * Parse un fichier Excel (.xlsx, .xls) ou CSV depuis un ArrayBuffer,
 * détecte la vraie ligne d'en-tête, nettoie les lignes vides/totaux et réorganise les colonnes.
 */
export function parseAndReorganizeSpreadsheet(
  buffer: ArrayBuffer,
  fileName: string,
  targetSheetName?: string
): ParsedSheetStructure {
  const workbook = decodeSpreadsheetBuffer(buffer, fileName);
  const allSheetNames = workbook.SheetNames || [];
  if (allSheetNames.length === 0) {
    throw new Error('Le classeur ne contient aucune feuille exploitable.');
  }

  const sheetName =
    targetSheetName && allSheetNames.includes(targetSheetName)
      ? targetSheetName
      : allSheetNames[0];
  const ws = workbook.Sheets[sheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });

  const structuralNotes: string[] = [];
  const mergedCount = applyMergedCellValues(ws, rawMatrix);
  if (mergedCount > 0) {
    structuralNotes.push(`${mergedCount} cellule(s) fusionnée(s) dépliée(s) automatiquement.`);
  }

  // Détecte la meilleure ligne d'en-tête dans les 15 premières lignes
  let bestHeaderIdx = 0;
  let bestScore = -999;
  const limit = Math.min(15, rawMatrix.length);
  for (let i = 0; i < limit; i++) {
    const sc = scoreRowAsHeader(rawMatrix[i] || []);
    if (sc > bestScore) {
      bestScore = sc;
      bestHeaderIdx = i;
    }
  }
  if (bestHeaderIdx > 0) {
    structuralNotes.push(
      `Ligne d'en-tête détectée automatiquement à la ligne ${bestHeaderIdx + 1} (${bestHeaderIdx} ligne(s) de titre ignorée(s)).`
    );
  }

  const rawHeaderRow = rawMatrix[bestHeaderIdx] || [];
  const dataMatrix = rawMatrix.slice(bestHeaderIdx + 1);

  // Determine non-empty columns
  const maxCols = Math.max(
    rawHeaderRow.length,
    ...dataMatrix.slice(0, 50).map((r) => (r ? r.length : 0)),
    0
  );

  const activeColIndices: number[] = [];
  for (let c = 0; c < maxCols; c++) {
    const hasHeader = String(rawHeaderRow[c] ?? '').trim() !== '';
    const hasData = dataMatrix.some((r) => String(r?.[c] ?? '').trim() !== '');
    if (hasHeader || hasData) activeColIndices.push(c);
  }

  const seenHeaders = new Set<string>();
  const headers: string[] = activeColIndices.map((c, idx) => {
    let base = String(rawHeaderRow[c] ?? '').trim();
    if (!base) base = `Colonne_${idx + 1}`;
    let unique = base;
    let suffix = 2;
    while (seenHeaders.has(unique.toLowerCase())) {
      unique = `${base}_${suffix++}`;
    }
    seenHeaders.add(unique.toLowerCase());
    return unique;
  });

  if (activeColIndices.length < maxCols) {
    structuralNotes.push(`${maxCols - activeColIndices.length} colonne(s) entièrement vide(s) supprimée(s).`);
  }

  let removedRows = 0;
  const cleanedRows: any[][] = [];
  for (const r of dataMatrix) {
    const projected = activeColIndices.map((c) => r?.[c] ?? '');
    if (isSummaryOrNoiseRow(projected)) {
      removedRows++;
      continue;
    }
    cleanedRows.push(projected);
  }
  if (removedRows > 0) {
    structuralNotes.push(`${removedRows} ligne(s) vide(s) ou de sous-total écartée(s).`);
  }

  const inferredColumnHints: ParsedSheetStructure['inferredColumnHints'] = {};
  headers.forEach((h, idx) => {
    const samples = cleanedRows.slice(0, 25).map((r) => r[idx]);
    inferredColumnHints[h] = inferColumnMappingByHeaderAndSamples(h, samples);
  });

  return {
    sheetName,
    allSheetNames,
    detectedHeaderRowIndex: bestHeaderIdx,
    removedEmptyOrSummaryRows: removedRows,
    headers,
    rows: cleanedRows,
    structuralNotes,
    inferredColumnHints,
  };
}

export function normalizeGovernorateName(raw?: string): {
  governorate: Governorate;
  normalized: boolean;
  found: boolean;
} {
  const clean = stripAccentsAndNormalize(raw || '');
  if (!clean) return { governorate: 'Tunis', normalized: false, found: false };

  const aliases: Record<string, Governorate> = {
    'el kef': 'Le Kef',
    kef: 'Le Kef',
    'sidi bou zid': 'Sidi Bouzid',
    'ben arous': 'Ben Arous',
    medenine: 'Médenine',
    kebili: 'Kébili',
    beja: 'Béja',
    gabes: 'Gabès',
    carthage: 'Tunis',
    marsa: 'Tunis',
    hammamet: 'Nabeul',
    djerba: 'Médenine',
    jerba: 'Médenine',
  };

  for (const g of GOVERNORATES) {
    if (stripAccentsAndNormalize(g.name) === clean) {
      return { governorate: g.name, normalized: g.name !== (raw || '').trim(), found: true };
    }
  }

  for (const [alias, gov] of Object.entries(aliases)) {
    if (clean.includes(alias)) {
      return { governorate: gov, normalized: true, found: true };
    }
  }

  for (const g of GOVERNORATES) {
    if (clean.includes(stripAccentsAndNormalize(g.name))) {
      return { governorate: g.name, normalized: true, found: true };
    }
  }

  return { governorate: 'Tunis', normalized: false, found: false };
}

export function normalizeSectorWithTfanenMapping(
  rawSector?: string,
  extraText = ''
): {
  sector: ICCSector;
  matchedBy: 'exact' | 'tfanen_nomenclature' | 'nat_code' | 'keywords' | 'fallback';
  tfanenOfficialName?: string;
  natCodes?: string[];
  isExcludedArtisanat?: boolean;
} {
  const raw = stripAccentsAndNormalize(rawSector || '');
  const fullText = stripAccentsAndNormalize(`${rawSector || ''} ${extraText}`);

  if (/\bartisanat\b/.test(raw) && !raw.includes('design') && !raw.includes('metiers')) {
    return {
      sector: 'Design, Mode & Métiers d\'art',
      matchedBy: 'tfanen_nomenclature',
      tfanenOfficialName: 'Artisanat (Exclu du périmètre ICC MAC)',
      isExcludedArtisanat: true,
    };
  }

  for (const sec of ICC_SECTORS) {
    if (stripAccentsAndNormalize(sec.name) === raw) {
      return { sector: sec.name, matchedBy: 'exact' };
    }
  }

  // NAT 2009 codes from Tfanen study
  if (/\b58\.?21\b/.test(fullText)) {
    return {
      sector: 'Jeux vidéo, e-Sport & XR',
      matchedBy: 'nat_code',
      tfanenOfficialName: 'Jeux vidéo et interactivité',
      natCodes: ['NAT 58.21'],
    };
  }
  if (/\b59\.?1\b/.test(fullText)) {
    return {
      sector: 'Cinéma, Audiovisuel & Animation',
      matchedBy: 'nat_code',
      tfanenOfficialName: 'Cinéma et vidéo',
      natCodes: ['NAT 59.1'],
    };
  }
  if (/\b58\.?1\b/.test(fullText)) {
    return {
      sector: 'Édition, Presse & Littérature',
      matchedBy: 'nat_code',
      tfanenOfficialName: 'Édition',
      natCodes: ['NAT 58.1'],
    };
  }
  if (/\b91\b/.test(raw)) {
    return {
      sector: 'Patrimoine culturel & Musées',
      matchedBy: 'nat_code',
      tfanenOfficialName: 'Patrimoine',
      natCodes: ['NAT 91'],
    };
  }

  // Tfanen 11 official sectors mapping
  const rules: Array<[RegExp, ICCSector, string, string[]]> = [
    [/(arts visuels|peinture|sculpture|photographie|galerie)/, 'Arts visuels & Plastiques', 'Arts visuels', ['NAT 90']],
    [/(patrimoine|musee|archeolog|monument|medina)/, 'Patrimoine culturel & Musées', 'Patrimoine', ['NAT 91']],
    [/(cinema|video|tournage|animation|audiovisuel|film)/, 'Cinéma, Audiovisuel & Animation', 'Cinéma et vidéo', ['NAT 59.1']],
    [/(arts de la scene|spectacle|theatre|danse|cirque|festival)/, 'Musique, Spectacle vivant & Théâtre', 'Arts de la scène / Festivals', ['NAT 90']],
    [/(musique|phonograph|concert|enregistrement)/, 'Musique, Spectacle vivant & Théâtre', 'Musique', ['NAT 90']],
    [/(jeux video|gaming|esport|interactivite|\bxr\b)/, 'Jeux vidéo, e-Sport & XR', 'Jeux vidéo et interactivité', ['NAT 58.21']],
    [/(design|mode|stylisme|metiers d'art|ceramique)/, 'Design, Mode & Métiers d\'art', 'Design et services créatifs', ['NAT 74.1']],
    [/(edition|livre|presse|litterature|librairie)/, 'Édition, Presse & Littérature', 'Édition', ['NAT 58.1']],
    [/(media|podcast|television|radio|streaming)/, 'Médias numériques & Podcast', 'Médias audiovisuels', ['NAT 60']],
    [/(architecture|urbanisme|maitrise d'oeuvre)/, 'Architecture & Urbanisme culturel', 'Architecture', ['NAT 71.11']],
    [/(tiers.?lieu|fablab|incubateur|maison de la culture|residence)/, 'Tiers-lieux & Fablabs culturels', 'Lieux & Écosystème transversal', []],
  ];

  for (const [re, sector, offName, codes] of rules) {
    if (re.test(raw)) {
      return { sector, matchedBy: 'tfanen_nomenclature', tfanenOfficialName: offName, natCodes: codes };
    }
  }

  for (const [re, sector, offName, codes] of rules) {
    if (re.test(fullText)) {
      return { sector, matchedBy: 'keywords', tfanenOfficialName: offName, natCodes: codes };
    }
  }

  return { sector: 'Arts visuels & Plastiques', matchedBy: 'fallback' };
}

function normalizeOrganizationType(raw?: string): OrganizationType {
  const clean = stripAccentsAndNormalize(raw || '');
  for (const ot of ORGANIZATION_TYPES) {
    if (stripAccentsAndNormalize(ot) === clean) return ot;
  }
  if (clean.includes('assoc') || clean.includes('ong')) return 'Association culturelle / ONG';
  if (clean.includes('public') || clean.includes('ministere') || clean.includes('epna')) {
    return 'Établissement public / Ministère / Centre';
  }
  if (clean.includes('start')) return 'Start-up ICC / Tech créative';
  if (clean.includes('tiers') || clean.includes('collectif')) return "Collectif d'artistes / Tiers-lieu";
  if (clean.includes('banque mondiale') || clean.includes('cooperation') || clean.includes('ifi') || clean.includes('bailleur') || clean.includes('etranger')) {
    return 'Institutions financières internationales et coopération';
  }
  if (clean.includes('unesco') || clean.includes('onud') || clean.includes('pnud') || clean.includes('onusien') || clean.includes('organisation internationale')) {
    return 'Agences onusiennes et organisations internationales';
  }
  if (clean.includes('capital') || clean.includes('risque') || clean.includes('impact')) {
    return 'Acteurs nationaux, capital-risque et impact';
  }
  if (clean.includes('participatif') || clean.includes('crowdfund')) {
    return 'Structure de financement participatif';
  }
  if (clean.includes('financement') || clean.includes('accompagnement') || clean.includes('incubat')) {
    return 'Structure de financement et accompagnement';
  }
  if (clean.includes('univ') || clean.includes('ecole') || clean.includes('institut')) {
    return 'Université / École / Recherche';
  }
  if (clean.includes('indep') || clean.includes('freelance') || clean.includes('artiste')) {
    return 'Indépendant / Freelance / Artisan';
  }
  return 'Entreprise privée (SARL, SUARL, SA)';
}

function normalizeLegalStatus(raw?: string): LegalStatus {
  const clean = stripAccentsAndNormalize(raw || '');
  for (const ls of LEGAL_STATUSES) {
    if (stripAccentsAndNormalize(ls) === clean) return ls;
  }
  if (clean.includes('sarl') || clean.includes('suarl')) return 'SARL / SUARL';
  if (clean.includes('sa')) return 'Société Anonyme (SA)';
  if (clean.includes('initiative')) return 'Initiative culturelle';
  if (clean.includes('assoc') || clean.includes('ong') || clean.includes('88')) {
    return 'Organisation non gouvernementale / Association';
  }
  if (clean.includes('epa') || clean.includes('epic') || clean.includes('public')) return 'Établissement public (EPA / EPIC)';
  if (clean.includes('coop')) return 'Société coopérative';
  if (clean.includes('physique') || clean.includes('patente')) return 'Personne physique / Patente';
  return 'Autre';
}

function normalizeBusinessModel(raw?: string): BusinessModel | undefined {
  const clean = stripAccentsAndNormalize(raw || '');
  if (!clean) return undefined;
  for (const bm of BUSINESS_MODELS) {
    if (stripAccentsAndNormalize(bm) === clean) return bm;
  }
  if (clean.includes('b2b') || clean.includes('service')) return 'Prestations de services créatifs (B2B)';
  if (clean.includes('billett') || clean.includes('evenement')) return 'Billetterie & Événementiel';
  if (clean.includes('subvent') || clean.includes('public')) return 'Subventions publiques & Coopération';
  if (clean.includes('mecenat') || clean.includes('sponsor')) return 'Mécénat privé & Sponsoring';
  if (clean.includes('vente') || clean.includes('direct')) return 'Vente directe de biens & créations';
  return 'Modèle hybride / Mixte';
}

/**
 * Réorganise et valide toutes les lignes mappées :
 * - Corrige les décalages Email <-> URL, virgules GPS, inversions Lat/Lng
 * - Normalise Gouvernorats, Filières Tfanen/NAT 2009, Statuts juridiques
 * - Détecte les doublons intra-fichier et contre la base existante
 */
export function reorganizeAndAuditRows(params: {
  headers: string[];
  rows: any[][];
  columnMapping: Record<string, string>;
  existingActors: ICCActor[];
}): EnrichedImportPreviewItem[] {
  const { headers, rows, columnMapping, existingActors } = params;
  const seenFileNames = new Map<string, number>();
  const items: EnrichedImportPreviewItem[] = [];

  rows.forEach((row, idx) => {
    const rowNumber = idx + 1;
    const rawObj: Record<string, any> = {};
    headers.forEach((h, cIdx) => {
      rawObj[h] = row[cIdx];
    });

    const anomalies: SpreadsheetAnomaly[] = [];
    const autoFixes: string[] = [];
    const mapped: Partial<ICCActor> = {};

    let rawLat: string | undefined;
    let rawLng: string | undefined;
    let rawSecondarySectors: string | undefined;
    const socialLinks: Record<string, string> = {};

    Object.entries(columnMapping).forEach(([col, target]) => {
      if (!target || target === 'ignore') return;
      const valStr = String(rawObj[col] ?? '').trim();
      if (!valStr) return;

      if (target === 'latitude') {
        rawLat = valStr;
      } else if (target === 'longitude') {
        rawLng = valStr;
      } else if (target === 'secondarySectors') {
        rawSecondarySectors = valStr;
      } else if (target === 'socialLinks') {
        try {
          const parsedJson = JSON.parse(valStr);
          if (parsedJson && typeof parsedJson === 'object') {
            Object.assign(socialLinks, parsedJson);
          }
        } catch {
          // ignore malformed social JSON
        }
      } else if (target === 'social_facebook') {
        socialLinks.facebook = valStr;
      } else if (target === 'social_instagram') {
        socialLinks.instagram = valStr;
      } else if (target === 'social_linkedin') {
        socialLinks.linkedin = valStr;
      } else if (target === 'social_youtube') {
        socialLinks.youtube = valStr;
      } else {
        (mapped as any)[target] = valStr;
      }
    });

    if (Object.keys(socialLinks).length > 0) {
      mapped.socialLinks = socialLinks;
    }

    if (rawSecondarySectors) {
      const tokens = rawSecondarySectors
        .split(/[;,|]/)
        .map((t) => normalizeSectorWithTfanenMapping(t).sector);
      mapped.secondarySectors = Array.from(new Set(tokens));
    }

    if (mapped.postalCode) {
      const cpDigits = String(mapped.postalCode).replace(/[^\d]/g, '').slice(0, 4);
      mapped.postalCode = isValidTunisianPostalCode(cpDigits) ? cpDigits : undefined;
    }

    // Fix shifted or swapped Email <-> Website
    const looksLikeEmail = (s?: string) => Boolean(s && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
    const looksLikeUrlOrDomain = (s?: string) =>
      Boolean(
        s &&
          !s.includes('@') &&
          (/^(https?:\/\/|www\.)/i.test(s) || /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s))
      );

    if (looksLikeUrlOrDomain(mapped.publicEmail) && looksLikeEmail(mapped.website)) {
      const tmp = mapped.publicEmail;
      mapped.publicEmail = mapped.website;
      mapped.website = tmp;
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Email / Site Web',
        code: 'column_shifted_email_url',
        severity: 'fixed',
        message: 'Colonnes Email et Site Web inversées sur cette ligne -> permutées automatiquement.',
      });
      autoFixes.push('Email ↔ Site Web permutés');
    } else if (looksLikeUrlOrDomain(mapped.publicEmail) && !mapped.website) {
      mapped.website = mapped.publicEmail;
      mapped.publicEmail = '';
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Email / Site Web',
        code: 'column_shifted_email_url',
        severity: 'fixed',
        message: 'URL détectée dans la colonne Email -> déplacée vers Site Web.',
      });
      autoFixes.push('URL déplacée vers Site Web');
    } else if (looksLikeEmail(mapped.website) && !mapped.publicEmail) {
      mapped.publicEmail = mapped.website;
      mapped.website = '';
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Site Web / Email',
        code: 'column_shifted_email_url',
        severity: 'fixed',
        message: 'Email détecté dans la colonne Site Web -> déplacé vers Email Public.',
      });
      autoFixes.push('Email déplacé vers Email Public');
    }

    // Add https:// scheme if website lacks protocol
    if (mapped.website && !/^https?:\/\//i.test(mapped.website)) {
      if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(mapped.website)) {
        mapped.website = `https://${mapped.website}`;
        anomalies.push({
          rowIndex: rowNumber,
          column: 'Site Web',
          code: 'url_scheme_added',
          severity: 'fixed',
          message: 'Protocole https:// ajouté automatiquement.',
        });
        autoFixes.push('Protocole https:// ajouté');
      }
    }

    // GPS parsing (comma decimal + Lat/Lng swap detection for Tunisia: Lat 30..38, Lng 7..12.5)
    const parseCoord = (s?: string): number | undefined => {
      if (!s) return undefined;
      const hadComma = s.includes(',');
      const num = parseFloat(s.replace(',', '.').replace(/\s+/g, ''));
      if (Number.isNaN(num)) return undefined;
      if (hadComma) {
        anomalies.push({
          rowIndex: rowNumber,
          column: 'GPS',
          code: 'decimal_comma_fixed',
          severity: 'fixed',
          message: `Virgule décimale convertie en point (${s} -> ${num}).`,
        });
        autoFixes.push('Virgule GPS convertie');
      }
      return num;
    };

    let lat = parseCoord(rawLat);
    let lng = parseCoord(rawLng);

    if (typeof lat === 'number' && typeof lng === 'number') {
      // Detect swapped coordinates for Tunisia
      if (lat >= 7 && lat <= 12.5 && lng >= 30 && lng <= 38) {
        const tmp = lat;
        lat = lng;
        lng = tmp;
        anomalies.push({
          rowIndex: rowNumber,
          column: 'Latitude / Longitude',
          code: 'swapped_lat_lng',
          severity: 'fixed',
          message: `Latitude et Longitude inversées détectées et réordonnées (${lat}, ${lng}).`,
        });
        autoFixes.push('Lat/Lng réordonnées');
      }

      if (lat >= 30 && lat <= 38 && lng >= 7 && lng <= 12.5) {
        mapped.latitude = lat;
        mapped.longitude = lng;
        if (!mapped.geoPrecision) mapped.geoPrecision = 'exact_address';
      } else {
        mapped.latitude = undefined;
        mapped.longitude = undefined;
        mapped.geoPrecision = 'unknown';
        anomalies.push({
          rowIndex: rowNumber,
          column: 'Latitude / Longitude',
          code: 'out_of_tunisia_coords',
          severity: 'warning',
          message: `Coordonnées hors Tunisie (${lat}, ${lng}) ignorées par sécurité.`,
        });
      }
    } else {
      mapped.latitude = undefined;
      mapped.longitude = undefined;
      if (!mapped.geoPrecision) mapped.geoPrecision = 'unknown';
    }

    // Governorate normalization (checking explicit field then address/delegation)
    const govCheck = normalizeGovernorateName(
      (mapped.governorate as string) || `${mapped.delegation || ''} ${mapped.address || ''}`
    );
    mapped.governorate = govCheck.governorate;
    if (govCheck.normalized) {
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Gouvernorat',
        code: 'governorate_normalized',
        severity: 'fixed',
        message: `Gouvernorat normalisé vers « ${govCheck.governorate} ».`,
      });
      autoFixes.push(`Gouvernorat → ${govCheck.governorate}`);
    }

    // Sector normalization & Tfanen mapping
    const rawSectorStr = mapped.mainSector as string | undefined;
    const extraText = `${mapped.officialName || ''} ${mapped.subsector || ''} ${mapped.description || ''}`;
    const secNorm = normalizeSectorWithTfanenMapping(rawSectorStr, extraText);
    mapped.mainSector = secNorm.sector;

    if (secNorm.isExcludedArtisanat) {
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Secteur',
        code: 'excluded_artisanat_tfanen',
        severity: 'warning',
        message:
          'Attention (Assise Tfanen) : L’Artisanat relève du Ministère du Tourisme et est exclu du périmètre ICC MAC (reclassé provisoirement Design & Métiers d’art).',
      });
    } else if (secNorm.matchedBy === 'tfanen_nomenclature' || secNorm.matchedBy === 'nat_code') {
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Secteur',
        code: 'sector_mapped_tfanen',
        severity: 'fixed',
        message: `Aligné sur la nomenclature Tfanen (${secNorm.tfanenOfficialName} ${secNorm.natCodes?.join(', ') || ''}) → ${secNorm.sector}.`,
      });
      autoFixes.push(`Secteur Tfanen → ${secNorm.sector.split(',')[0]}`);
    } else if (secNorm.matchedBy === 'keywords') {
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Secteur',
        code: 'sector_inferred_keywords',
        severity: 'info',
        message: `Secteur déduit par mots-clés → ${secNorm.sector}.`,
      });
    }

    // Organization Type / Legal Status / Business Model canonical normalization
    mapped.organizationType = normalizeCanonicalOrganizationType(mapped.organizationType as string);
    mapped.legalStatus = normalizeCanonicalLegalStatus(mapped.legalStatus as string);
    mapped.businessModel = normalizeBusinessModel(mapped.businessModel as string);

    if (typeof mapped.latitude === 'number' && typeof mapped.longitude === 'number') {
      mapped.geocodingPrecision =
        mapped.geocodingPrecision === 'manual_drag' ||
        mapped.geocodingPrecision === 'city_centroid'
          ? mapped.geocodingPrecision
          : 'exact_address';
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!mapped.officialName || !String(mapped.officialName).trim()) {
      errors.push('Nom officiel manquant');
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Nom Officiel',
        code: 'missing_required',
        severity: 'error',
        message: 'Nom officiel manquant (ligne non importable tant que non renseigné).',
      });
    }

    if (mapped.publicEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mapped.publicEmail)) {
      warnings.push(`Email non conforme : ${mapped.publicEmail}`);
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Email',
        code: 'email_invalid',
        severity: 'warning',
        message: `Format d'email invalide : ${mapped.publicEmail}`,
      });
    }

    // Duplicate detection (intra-file + existing DB)
    const duplicates: { actor: ICCActor; similarity: number; reason: string }[] = [];
    const normName = stripAccentsAndNormalize(mapped.officialName || '').replace(/[^a-z0-9]/g, '');

    if (normName) {
      const prevFileRow = seenFileNames.get(normName);
      if (prevFileRow !== undefined) {
        warnings.push(`Doublon interne dans le fichier (ligne ${prevFileRow})`);
        anomalies.push({
          rowIndex: rowNumber,
          column: 'Nom Officiel',
          code: 'duplicate_in_file',
          severity: 'warning',
          message: `Doublon interne détecté avec la ligne ${prevFileRow} du même fichier.`,
        });
      } else {
        seenFileNames.set(normName, rowNumber);
      }
    }

    existingActors.forEach((existing) => {
      const existNorm = stripAccentsAndNormalize(existing.officialName).replace(/[^a-z0-9]/g, '');
      if (normName && existNorm === normName) {
        duplicates.push({
          actor: existing,
          similarity: 1.0,
          reason: 'Dénomination identique en base',
        });
      } else if (
        mapped.publicEmail &&
        existing.publicEmail &&
        mapped.publicEmail.toLowerCase() === existing.publicEmail.toLowerCase()
      ) {
        duplicates.push({
          actor: existing,
          similarity: 0.9,
          reason: `Même email (${existing.publicEmail})`,
        });
      } else if (
        mapped.taxRegistrationNumber &&
        existing.taxRegistrationNumber &&
        mapped.taxRegistrationNumber.trim().toLowerCase() === existing.taxRegistrationNumber.trim().toLowerCase()
      ) {
        duplicates.push({
          actor: existing,
          similarity: 1.0,
          reason: `Même matricule fiscal (${existing.taxRegistrationNumber})`,
        });
      }
    });

    if (duplicates.length > 0) {
      anomalies.push({
        rowIndex: rowNumber,
        column: 'Nom Officiel',
        code: 'duplicate_in_db',
        severity: 'warning',
        message: `Conflit avec acteur existant : ${duplicates[0].actor.officialName} (${duplicates[0].reason}).`,
      });
    }

    mapped.dataProvenance = 'contributed';
    mapped.acquisitionMethod = 'file_import';
    mapped.sourceAcquisition = 'csv_import';
    mapped.canonicalStatus = 'needs_review';
    mapped.validationStatus = 'En attente';

    items.push({
      rowNumber,
      rawData: rawObj,
      mappedActor: mapped,
      isValid: errors.length === 0,
      errors,
      warnings: [...warnings, ...anomalies.filter((a) => a.severity === 'warning').map((a) => a.message)],
      anomalies,
      autoFixes,
      tfanenContext: secNorm.tfanenOfficialName
        ? {
            officialSectorName: secNorm.tfanenOfficialName,
            natCodes: secNorm.natCodes || [],
            isExcludedDomain: secNorm.isExcludedArtisanat,
          }
        : undefined,
      duplicateMatches: duplicates,
      selected: errors.length === 0 && duplicates.length === 0 && !anomalies.some((a) => a.code === 'duplicate_in_file'),
    });
  });

  return items;
}
