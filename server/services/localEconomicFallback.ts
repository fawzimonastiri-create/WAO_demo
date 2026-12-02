import { EconomicFilterParams, EconomicOverview } from '../../src/models/types';
import { openBudgetRepo } from '../repositories/openBudgetRepository';
import { strategyRepo } from '../repositories/strategyRepository';
import { OpenBudgetRecord } from '../../src/models/openBudgetTypes';

function mapProgramToIccSector(r: OpenBudgetRecord): string {
  const hay = `${r.programme_gbo_canonique} ${r.programme_raw} ${r.sous_programme_ou_activite} ${r.unite_operationnelle || ''}`.toLowerCase();
  if (/cinéma|cinema|cnci|audiovisuel|السمعية|السينما/.test(hay)) {
    return 'Cinéma, Audiovisuel & Animation';
  }
  if (/livre|lecture|édition|edition|الكتاب|المطالعة|dar el kotob|دار الكتب/.test(hay)) {
    return 'Édition, Presse & Littérature';
  }
  if (/patrimoine|التراث|amvppc|inp|musée|musee|archéolog/.test(hay)) {
    return 'Patrimoine culturel & Musées';
  }
  if (/arts?\s*plast|arts?\s*visuel|الفنون\s*التشكيلية|expositions|galerie/.test(hay)) {
    return 'Arts visuels & Plastiques';
  }
  if (/musique|théâtre|theatre|spectacle|festival|مهرجان|مسرح|موسيقى|maison de la culture|action culturelle|العمل الثقافي/.test(hay)) {
    return 'Musique, Spectacle vivant & Théâtre';
  }
  return 'Patrimoine culturel & Musées';
}

function normalizeGovernorate(r: OpenBudgetRecord): string {
  if (r.gouvernorat) {
    // Normalize common casing / accents
    const g = r.gouvernorat.trim();
    if (/^kef$/i.test(g) || /الكاف/.test(g)) return 'Le Kef';
    if (/^manouba$/i.test(g) || /منوبة/.test(g)) return 'La Manouba';
    if (/beja/i.test(g) || /باجة/.test(g)) return 'Béja';
    if (/gabes/i.test(g) || /قابس/.test(g)) return 'Gabès';
    if (/medenine/i.test(g) || /مدنين/.test(g)) return 'Médenine';
    if (/kebili/i.test(g) || /قبلي/.test(g)) return 'Kébili';
    if (/تونس/.test(g)) return 'Tunis';
    if (/أريانة/.test(g)) return 'Ariana';
    if (/بن عروس/.test(g)) return 'Ben Arous';
    if (/سليانة/.test(g)) return 'Siliana';
    if (/جندوبة/.test(g)) return 'Jendouba';
    if (/بنزرت/.test(g)) return 'Bizerte';
    if (/نابل/.test(g)) return 'Nabeul';
    if (/زغوان/.test(g)) return 'Zaghouan';
    if (/سوسة/.test(g)) return 'Sousse';
    if (/المنستير/.test(g)) return 'Monastir';
    if (/المهدية/.test(g)) return 'Mahdia';
    if (/صفاقس/.test(g)) return 'Sfax';
    if (/القيروان/.test(g)) return 'Kairouan';
    if (/القصرين/.test(g)) return 'Kasserine';
    if (/سيدي بوزيد/.test(g)) return 'Sidi Bouzid';
    if (/تطاوين/.test(g)) return 'Tataouine';
    if (/قفصة/.test(g)) return 'Gafsa';
    if (/توزر/.test(g)) return 'Tozeur';
    return g;
  }
  if (r.zone_geographique === 'Central / National') return 'Tunis (Administration centrale)';
  return 'National / Non ventilé';
}

/**
 * Computes a complete local `EconomicOverview` with strict k=5 anonymity
 * from verified Open Budget Tunisia (Mission 21) and National Strategic Study (Tfanen/MAC) data
 * whenever PostgreSQL / Supabase is not configured or unreachable.
 */
export async function computeLocalEconomicOverview(
  filters: EconomicFilterParams = {},
  isAdmin = false
): Promise<EconomicOverview> {
  const obState = await openBudgetRepo.getState();
  const studies = await strategyRepo.listStudies();

  // Select non-overlapping authoritative dataset per year:
  // prefer `openbudget_program` (UO + Activité) when present for granular sector/territory detail,
  // otherwise fallback to `openbudget_lf_program`, plus any user/manual rows.
  const yearsWithProgram = new Set(
    obState.records.filter((r) => r.source_dataset === 'openbudget_program').map((r) => r.annee)
  );
  const lfTotalsByYear = new Map<number, { vote: number; ordonnance: number; paye: number }>();
  for (const r of obState.records) {
    if (r.source_dataset !== 'openbudget_lf_program') continue;
    const prev = lfTotalsByYear.get(r.annee) || { vote: 0, ordonnance: 0, paye: 0 };
    prev.vote += r.montant_vote_tnd ?? 0;
    prev.ordonnance += r.montant_engage_tnd ?? r.montant_vote_tnd ?? 0;
    prev.paye += r.montant_paye_tnd ?? 0;
    lfTotalsByYear.set(r.annee, prev);
  }

  let workingRows = obState.records.filter((r) => {
    if (r.source_dataset === 'openbudget_program') return true;
    if (r.source_dataset === 'openbudget_lf_program') return !yearsWithProgram.has(r.annee);
    return (
      r.source_dataset === 'uploaded_file' ||
      r.source_dataset === 'manual_verified' ||
      r.source_dataset === 'finances_pdf_fascicule'
    );
  });

  if (filters.year) {
    workingRows = workingRows.filter((r) => r.annee === filters.year);
  }

  const enrichedRows = workingRows
    .map((r) => ({
      raw: r,
      sector: mapProgramToIccSector(r),
      governorate: normalizeGovernorate(r),
      entityKey: (r.unite_operationnelle || r.sous_programme_ou_activite || r.programme_raw).trim().toLowerCase(),
      awarded: r.montant_vote_tnd ?? 0,
      contracted: r.montant_engage_tnd ?? r.montant_vote_tnd ?? 0,
      disbursed: r.montant_paye_tnd ?? 0,
    }))
    .filter((item) => {
      if (filters.sector && filters.sector !== 'all' && item.sector !== filters.sector) return false;
      if (filters.governorate && filters.governorate !== 'all' && item.governorate !== filters.governorate) {
        return false;
      }
      return true;
    });

  const tfanenStudy = studies.find((s) => s.id === 'tfanen-mac-icc-roadmap-2019') || studies[0];
  const tfanenYear = tfanenStudy?.empiricalSurvey?.year || 2019;
  const tfanenSectors = (tfanenStudy?.officialSectors || [])
    .filter((sec) => sec.publicFunding2019MillionTnd !== null && sec.publicFunding2019MillionTnd > 0)
    .map((sec) => ({
      secteur: sec.mappedObservatorySectors[0] || sec.officialName,
      montantTnd: Math.round((sec.publicFunding2019MillionTnd || 0) * 1_000_000),
      label: sec.officialName,
    }));

  const includeTfanen =
    Boolean(tfanenStudy) &&
    tfanenSectors.length > 0 &&
    (!filters.year || filters.year === tfanenYear) &&
    (!filters.governorate || filters.governorate === 'all');

  let announcedAmountTnd = 0;
  let awardedAmountTnd = 0;
  let contractedAmountTnd = 0;
  let netDisbursedTnd = 0;
  const distinctBeneficiaries = new Set<string>();
  const distinctProjects = new Set<string>();
  const distinctFunders = new Set<string>();

  for (const item of enrichedRows) {
    announcedAmountTnd += item.awarded;
    awardedAmountTnd += item.awarded;
    contractedAmountTnd += item.contracted;
    netDisbursedTnd += item.disbursed;
    distinctBeneficiaries.add(item.entityKey);
    distinctProjects.add(item.raw.sous_programme_ou_activite);
    distinctFunders.add('État Tunisien — Mission 21 Affaires Culturelles');
  }

  // Merge verified Tfanen / MAC study allocations if applicable
  let tfanenAllocCount = 0;
  const filteredTfanenSectors = tfanenSectors.filter(
    (s) => !filters.sector || filters.sector === 'all' || s.secteur === filters.sector
  );
  if (includeTfanen) {
    for (const secRow of filteredTfanenSectors) {
      tfanenAllocCount++;
      announcedAmountTnd += secRow.montantTnd;
      awardedAmountTnd += secRow.montantTnd;
      contractedAmountTnd += secRow.montantTnd;
      netDisbursedTnd += secRow.montantTnd;
      distinctBeneficiaries.add(`tfanen-${secRow.secteur.toLowerCase()}`);
      distinctProjects.add(`Subvention MAC/Tfanen (${secRow.label})`);
      distinctFunders.add('Ministère des Affaires Culturelles / Tfanen (UE)');
    }
  }

  // If unfiltered for sector/governorate, prefer exact LF Mission 21 annual totals where available
  // (because openbudget_program CSV occasionally excludes central personnel title adjustments)
  if (
    (!filters.sector || filters.sector === 'all') &&
    (!filters.governorate || filters.governorate === 'all')
  ) {
    let lfVote = 0;
    let lfOrd = 0;
    let lfPaye = 0;
    let hasLf = false;
    for (const [y, t] of lfTotalsByYear.entries()) {
      if (filters.year && y !== filters.year) continue;
      if (yearsWithProgram.has(y)) {
        lfVote += t.vote;
        lfOrd += t.ordonnance;
        lfPaye += t.paye;
        hasLf = true;
      }
    }
    if (hasLf) {
      // Subtract the openbudget_program sums for those LF years and replace with authoritative LF totals
      const progOnly = enrichedRows.filter((i) => i.raw.source_dataset === 'openbudget_program');
      const progVote = progOnly.reduce((s, i) => s + i.awarded, 0);
      const progOrd = progOnly.reduce((s, i) => s + i.contracted, 0);
      const progPaye = progOnly.reduce((s, i) => s + i.disbursed, 0);
      announcedAmountTnd = announcedAmountTnd - progVote + lfVote;
      awardedAmountTnd = awardedAmountTnd - progVote + lfVote;
      contractedAmountTnd = contractedAmountTnd - progOrd + lfOrd;
      netDisbursedTnd = netDisbursedTnd - progPaye + lfPaye;
    }
  }

  const totalCountForMask = distinctBeneficiaries.size;
  const isTotalsMasked = totalCountForMask < 5 && !isAdmin;
  const globalExecutionRatePct =
    contractedAmountTnd > 0 ? Math.round((netDisbursedTnd / contractedAmountTnd) * 1000) / 10 : null;

  // Sector grouping
  const sectorMap = new Map<
    string,
    { sector: string; allocationsCount: number; beneficiaries: Set<string>; awarded: number; contracted: number; disbursed: number }
  >();
  for (const item of enrichedRows) {
    const e = sectorMap.get(item.sector) || {
      sector: item.sector,
      allocationsCount: 0,
      beneficiaries: new Set<string>(),
      awarded: 0,
      contracted: 0,
      disbursed: 0,
    };
    e.allocationsCount++;
    e.beneficiaries.add(item.entityKey);
    e.awarded += item.awarded;
    e.contracted += item.contracted;
    e.disbursed += item.disbursed;
    sectorMap.set(item.sector, e);
  }
  if (includeTfanen) {
    for (const sRow of filteredTfanenSectors) {
      const e = sectorMap.get(sRow.secteur) || {
        sector: sRow.secteur,
        allocationsCount: 0,
        beneficiaries: new Set<string>(),
        awarded: 0,
        contracted: 0,
        disbursed: 0,
      };
      e.allocationsCount++;
      e.beneficiaries.add(`tfanen-${sRow.secteur.toLowerCase()}`);
      e.awarded += sRow.montantTnd;
      e.contracted += sRow.montantTnd;
      e.disbursed += sRow.montantTnd;
      sectorMap.set(sRow.secteur, e);
    }
  }

  const bySector = Array.from(sectorMap.values())
    .map((s) => {
      const cnt = s.beneficiaries.size;
      const isMasked = cnt < 5 && !isAdmin;
      const execRate = s.contracted > 0 ? Math.round((s.disbursed / s.contracted) * 1000) / 10 : null;
      return {
        sector: s.sector,
        allocationsCount: s.allocationsCount,
        distinctBeneficiariesCount: cnt,
        awardedAmountTnd: isMasked ? null : Math.round(s.awarded),
        contractedAmountTnd: isMasked ? null : Math.round(s.contracted),
        netDisbursedTnd: isMasked ? null : Math.round(s.disbursed),
        executionRatePct: isMasked ? null : execRate,
        declaredFte: null,
        isMasked,
        maskingReason: isMasked ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
      };
    })
    .sort((a, b) => (b.contractedAmountTnd || 0) - (a.contractedAmountTnd || 0));

  // Territory grouping
  const terrMap = new Map<
    string,
    { governorate: string; allocationsCount: number; beneficiaries: Set<string>; awarded: number; contracted: number; disbursed: number }
  >();
  for (const item of enrichedRows) {
    const e = terrMap.get(item.governorate) || {
      governorate: item.governorate,
      allocationsCount: 0,
      beneficiaries: new Set<string>(),
      awarded: 0,
      contracted: 0,
      disbursed: 0,
    };
    e.allocationsCount++;
    e.beneficiaries.add(item.entityKey);
    e.awarded += item.awarded;
    e.contracted += item.contracted;
    e.disbursed += item.disbursed;
    terrMap.set(item.governorate, e);
  }
  const byTerritory = Array.from(terrMap.values())
    .map((t) => {
      const cnt = t.beneficiaries.size;
      const isMasked = cnt < 5 && !isAdmin;
      const execRate = t.contracted > 0 ? Math.round((t.disbursed / t.contracted) * 1000) / 10 : null;
      return {
        governorate: t.governorate,
        allocationsCount: t.allocationsCount,
        distinctBeneficiariesCount: cnt,
        awardedAmountTnd: isMasked ? null : Math.round(t.awarded),
        contractedAmountTnd: isMasked ? null : Math.round(t.contracted),
        netDisbursedTnd: isMasked ? null : Math.round(t.disbursed),
        executionRatePct: isMasked ? null : execRate,
        isMasked,
        maskingReason: isMasked ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
      };
    })
    .sort((a, b) => (b.contractedAmountTnd || 0) - (a.contractedAmountTnd || 0));

  // By mechanism
  const byMechanism: EconomicOverview['byMechanism'] = [];
  if (enrichedRows.length > 0) {
    const obBeneficiaries = new Set(enrichedRows.map((i) => i.entityKey));
    const obMask = obBeneficiaries.size < 5 && !isAdmin;
    const obVote = enrichedRows.reduce((s, i) => s + i.awarded, 0);
    const obCont = enrichedRows.reduce((s, i) => s + i.contracted, 0);
    const obPaye = enrichedRows.reduce((s, i) => s + i.disbursed, 0);
    byMechanism.push({
      mechanismId: 'openbudget-mission-21',
      mechanismName: 'Budget de l’État — Mission 21 Affaires Culturelles (Open Budget)',
      allocationsCount: enrichedRows.length,
      distinctBeneficiariesCount: obBeneficiaries.size,
      awardedAmountTnd: obMask ? null : Math.round(obVote),
      contractedAmountTnd: obMask ? null : Math.round(obCont),
      netDisbursedTnd: obMask ? null : Math.round(obPaye),
      executionRatePct: obMask || obCont <= 0 ? null : Math.round((obPaye / obCont) * 1000) / 10,
      isMasked: obMask,
      maskingReason: obMask ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
    });
  }
  if (includeTfanen && tfanenStudy && tfanenAllocCount > 0) {
    const tfMask = tfanenAllocCount < 5 && !isAdmin;
    const tfTotal = filteredTfanenSectors.reduce((sum, s) => sum + s.montantTnd, 0);
    byMechanism.push({
      mechanismId: tfanenStudy.id,
      mechanismName: 'Subventions MAC / Tfanen Tunisie (Assise Stratégique)',
      allocationsCount: tfanenAllocCount,
      distinctBeneficiariesCount: tfanenAllocCount,
      awardedAmountTnd: tfMask ? null : Math.round(tfTotal),
      contractedAmountTnd: tfMask ? null : Math.round(tfTotal),
      netDisbursedTnd: tfMask ? null : Math.round(tfTotal),
      executionRatePct: tfMask ? null : 100,
      isMasked: tfMask,
      maskingReason: tfMask ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
    });
  }

  // Annual timeline
  const timelineMap = new Map<
    number,
    { year: number; beneficiaries: Set<string>; awarded: number; contracted: number; disbursed: number; count: number }
  >();
  for (const item of enrichedRows) {
    const y = item.raw.annee;
    const e = timelineMap.get(y) || {
      year: y,
      beneficiaries: new Set<string>(),
      awarded: 0,
      contracted: 0,
      disbursed: 0,
      count: 0,
    };
    e.beneficiaries.add(item.entityKey);
    e.count++;
    e.awarded += item.awarded;
    e.contracted += item.contracted;
    e.disbursed += item.disbursed;
    timelineMap.set(y, e);
  }
  if ((!filters.sector || filters.sector === 'all') && (!filters.governorate || filters.governorate === 'all')) {
    for (const [y, t] of lfTotalsByYear.entries()) {
      if (filters.year && y !== filters.year) continue;
      const e = timelineMap.get(y) || {
        year: y,
        beneficiaries: new Set<string>(),
        awarded: 0,
        contracted: 0,
        disbursed: 0,
        count: 0,
      };
      e.awarded = t.vote;
      e.contracted = t.ordonnance;
      e.disbursed = t.paye;
      timelineMap.set(y, e);
    }
  }
  const annualTimeline: EconomicOverview['annualTimeline'] = Array.from(timelineMap.values())
    .sort((a, b) => a.year - b.year)
    .map((yRow) => {
      const cnt = yRow.beneficiaries.size;
      const isFundingMasked = cnt < 5 && !isAdmin;
      return {
        year: yRow.year,
        distinctBeneficiariesCount: cnt,
        isFundingMasked,
        maskingReason: isFundingMasked ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
        awardedAmountTnd: isFundingMasked ? null : Math.round(yRow.awarded),
        contractedAmountTnd: isFundingMasked ? null : Math.round(yRow.contracted),
        netDisbursedTnd: isFundingMasked ? null : Math.round(yRow.disbursed),
        cumulativeRevenueTnd: null,
        observedActorsWithRevenueCount: 0,
        isRevenueMasked: true,
        allocationsCount: yRow.count,
      };
    });

  const hasData = enrichedRows.length > 0 || tfanenAllocCount > 0;

  return {
    kAnonymityThreshold: 5,
    filtersApplied: {
      year: filters.year || null,
      sector: filters.sector || null,
      governorate: filters.governorate || null,
      mechanismId: filters.mechanismId || null,
    },
    totals: {
      requestedAmountTnd: null,
      announcedAmountTnd: isTotalsMasked ? null : Math.round(announcedAmountTnd),
      awardedAmountTnd: isTotalsMasked ? null : Math.round(awardedAmountTnd),
      contractedAmountTnd: isTotalsMasked ? null : Math.round(contractedAmountTnd),
      netDisbursedTnd: isTotalsMasked ? null : Math.round(netDisbursedTnd),
      globalExecutionRatePct: isTotalsMasked ? null : globalExecutionRatePct,
      allocationsCount: enrichedRows.length + tfanenAllocCount,
      distinctBeneficiariesCount: totalCountForMask,
      distinctProjectsCount: distinctProjects.size,
      distinctFundersCount: distinctFunders.size,
      totalDeclaredFte: null,
      totalPermanentEmployees: null,
      totalTemporaryEmployees: null,
      femaleEmployees: null,
      maleEmployees: null,
      isMasked: isTotalsMasked && hasData,
      maskingReason: isTotalsMasked && hasData ? 'SEUIL_CONFIDENTIALITE_K5' : undefined,
    },
    bySector,
    byTerritory,
    byMechanism,
    annualTimeline,
    metadata: {
      calculatedAt: new Date().toISOString(),
      confidentialityBypassed: Boolean(isAdmin),
      localFallback: true,
      localNotice: hasData
        ? 'Mode local autonome actif (Supabase non configuré) : agrégats calculés à partir d’Open Budget Tunisie (Mission 21) et de l’Assise Stratégique (Tfanen/MAC), avec seuil de confidentialité k=5.'
        : 'Mode local autonome actif (Supabase non configuré) : exécutez « Collecter Open Budget Live » ou importez un fichier pour alimenter ces indicateurs.',
      indicatorFormulas: {
        awardedAmountTnd: 'Crédits votés / ouverts Open Budget (Mission 21) + engagements Tfanen/MAC.',
        contractedAmountTnd: 'Crédits ordonnancés (ou ouverts) enregistrés sur les lignes officielles.',
        netDisbursedTnd: 'Crédits effectivement payés / décaissés nets.',
        executionRatePct: '(Crédits payés / Crédits ordonnancés ou ouverts) × 100.',
        kAnonymity: 'Seuil k=5 : masquage automatique des ventilations regroupant moins de 5 unités ou entités distinctes.',
      },
    },
  };
}
