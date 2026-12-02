import * as XLSX from 'xlsx';
import { ICCActor } from '../models/types';

export function exportActorsToCSV(actors: ICCActor[], filename = 'icc_acteurs_tunisie.csv') {
  const headers = [
    'ID',
    'Nom Officiel',
    'Nom Alternatif',
    'Matricule Fiscal / RNE',
    'Type Organisation',
    'Statut Juridique',
    'Secteur Principal',
    'Sous-secteur',
    'Gouvernorat',
    'Délégation',
    'Localité',
    'Adresse',
    'Précision Géo',
    'Latitude',
    'Longitude',
    'Email Public',
    'Téléphone',
    'Site Web',
    'Modèle Économique',
    'Activités',
    'Provenance Donnée',
    'Référence Source',
    'URL Source',
    'Niveau de Confiance',
    'Statut Validation',
    'Date Collecte',
    'Dernière Vérification',
    'Donnée Démo',
  ];

  const rows = actors.map((a) => [
    a.id,
    `"${(a.officialName || '').replace(/"/g, '""')}"`,
    `"${(a.alternativeName || '').replace(/"/g, '""')}"`,
    `"${(a.taxRegistrationNumber || '').replace(/"/g, '""')}"`,
    `"${a.organizationType || ''}"`,
    `"${a.legalStatus || ''}"`,
    `"${a.mainSector || ''}"`,
    `"${(a.subsector || '').replace(/"/g, '""')}"`,
    `"${a.governorate || ''}"`,
    `"${(a.delegation || '').replace(/"/g, '""')}"`,
    `"${(a.locality || '').replace(/"/g, '""')}"`,
    `"${(a.address || '').replace(/"/g, '""')}"`,
    `"${a.geoPrecision || ''}"`,
    a.latitude ?? '',
    a.longitude ?? '',
    `"${a.publicEmail || ''}"`,
    `"${a.publicPhone || ''}"`,
    `"${a.website || ''}"`,
    `"${a.businessModel || ''}"`,
    `"${(a.activities || []).join('; ')}"`,
    `"${a.dataProvenance || ''}"`,
    `"${(a.sourceReference || '').replace(/"/g, '""')}"`,
    `"${(a.sourceUrl || '').replace(/"/g, '""')}"`,
    `"${a.confidenceLevel || ''}"`,
    `"${a.validationStatus || ''}"`,
    a.collectionDate || '',
    a.lastVerificationDate || '',
    a.isDemoData ? 'Oui' : 'Non',
  ]);

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportActorsToExcel(actors: ICCActor[], filename = 'icc_acteurs_tunisie.xlsx') {
  const data = actors.map((a) => ({
    'Identifiant ID': a.id,
    'Nom Officiel': a.officialName,
    'Nom Alternatif': a.alternativeName || '',
    'Matricule Fiscal / RNE': a.taxRegistrationNumber || '',
    'Type Organisation': a.organizationType,
    'Statut Juridique': a.legalStatus,
    'Secteur ICC Principal': a.mainSector,
    'Sous-secteur Spécialité': a.subsector || '',
    'Secteurs Secondaires': (a.secondarySectors || []).join(', '),
    'Activités Clés': (a.activities || []).join(', '),
    'Gouvernorat': a.governorate,
    'Délégation': a.delegation || '',
    'Localité': a.locality || '',
    'Adresse Physique': a.address || '',
    'Précision Géographique': a.geoPrecision || '',
    'Latitude': a.latitude ?? '',
    'Longitude': a.longitude ?? '',
    'Email Public': a.publicEmail || '',
    'Téléphone Public': a.publicPhone || '',
    'Site Web Officiel': a.website || '',
    'Modèle Économique': a.businessModel || '',
    'Provenance Donnée': a.dataProvenance || '',
    'Référence Documentaire': a.sourceReference || '',
    'URL Source': a.sourceUrl || '',
    'Niveau de Confiance': a.confidenceLevel,
    'Statut Validation': a.validationStatus,
    'Date de Collecte': a.collectionDate ? a.collectionDate.substring(0, 10) : '',
    'Dernière Vérification': a.lastVerificationDate ? a.lastVerificationDate.substring(0, 10) : '',
    'Donnée Démo': a.isDemoData ? 'Oui' : 'Non',
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Acteurs ICC Tunisie');
  XLSX.writeFile(workbook, filename);
}

export function downloadJsonFile(content: string, filename: string) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Exporte la vue d'ensemble économique au format CSV en respectant scrupuleusement le seuil de confidentialité k=5.
 * Les montants masqués apparaissent sous la mention "[CONFIDENTIEL_K5]" (jamais 0) et les effectifs d'acteurs restent exacts.
 */
export function exportEconomicOverviewToCSV(overview: any, filename = 'bilan_economique_icc.csv') {
  const headers = [
    'Dimension d\'analyse',
    'Entité / Secteur / Territoire',
    'Bénéficiaires Distincts (Nombre Exact)',
    'Conventions (Nombre Exact)',
    'Montant Accordé (TND)',
    'Montant Contracté (TND)',
    'Montant Décaissé Net (TND)',
    'Taux d\'Exécution (%)',
    'Emplois ETP Déclarés',
    'Statut Confidentialité (k=5)',
  ];

  const rows: (string | number)[][] = [];

  // Totaux consolidés
  const t = overview.totals;
  rows.push([
    'TOTAL NATIONAL CONSOLIDÉ',
    'Ensemble des Filières ICC',
    t.distinctBeneficiariesCount,
    t.allocationsCount,
    t.isMasked ? '[CONFIDENTIEL_K5]' : (t.awardedAmountTnd ?? 'N/A'),
    t.isMasked ? '[CONFIDENTIEL_K5]' : (t.contractedAmountTnd ?? 'N/A'),
    t.isMasked ? '[CONFIDENTIEL_K5]' : (t.netDisbursedTnd ?? 'N/A'),
    t.isMasked ? '[CONFIDENTIEL_K5]' : t.globalExecutionRatePct !== null ? `${t.globalExecutionRatePct}%` : 'N/A',
    t.isMasked ? '[CONFIDENTIEL_K5]' : (t.totalDeclaredFte ?? 'N/A'),
    t.isMasked ? 'SECRET_STATISTIQUE_K5' : 'PUBLIC',
  ]);

  // Décomposition par filière
  for (const s of overview.bySector || []) {
    rows.push([
      'FILIÈRE ICC',
      `"${(s.sector || '').replace(/"/g, '""')}"`,
      s.distinctBeneficiariesCount,
      s.allocationsCount,
      s.isMasked ? '[CONFIDENTIEL_K5]' : (s.awardedAmountTnd ?? 'N/A'),
      s.isMasked ? '[CONFIDENTIEL_K5]' : (s.contractedAmountTnd ?? 'N/A'),
      s.isMasked ? '[CONFIDENTIEL_K5]' : (s.netDisbursedTnd ?? 'N/A'),
      s.isMasked ? '[CONFIDENTIEL_K5]' : s.executionRatePct !== null ? `${s.executionRatePct}%` : 'N/A',
      s.isMasked ? '[CONFIDENTIEL_K5]' : (s.declaredFte ?? 'N/A'),
      s.isMasked ? (s.maskingReason || 'SECRET_STATISTIQUE_K5') : 'PUBLIC',
    ]);
  }

  // Décomposition par gouvernorat
  for (const ter of overview.byTerritory || []) {
    rows.push([
      'GOUVERNORAT',
      `"${(ter.governorate || '').replace(/"/g, '""')}"`,
      ter.distinctBeneficiariesCount,
      ter.allocationsCount,
      ter.isMasked ? '[CONFIDENTIEL_K5]' : (ter.awardedAmountTnd ?? 'N/A'),
      ter.isMasked ? '[CONFIDENTIEL_K5]' : (ter.contractedAmountTnd ?? 'N/A'),
      ter.isMasked ? '[CONFIDENTIEL_K5]' : (ter.netDisbursedTnd ?? 'N/A'),
      ter.isMasked ? '[CONFIDENTIEL_K5]' : ter.executionRatePct !== null ? `${ter.executionRatePct}%` : 'N/A',
      'N/A',
      ter.isMasked ? (ter.maskingReason || 'SECRET_STATISTIQUE_K5') : 'PUBLIC',
    ]);
  }

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exporte la vue d'ensemble économique au format Excel multi-onglets avec secret statistique k=5.
 */
export function exportEconomicOverviewToExcel(overview: any, filename = 'bilan_economique_icc.xlsx') {
  const workbook = XLSX.utils.book_new();

  // Onglet 1 : Filières ICC
  const sectorData = (overview.bySector || []).map((s: any) => ({
    'Filière Culturelle & Créative': s.sector,
    'Bénéficiaires Distincts': s.distinctBeneficiariesCount,
    'Conventions Rattachées': s.allocationsCount,
    'Montant Accordé (TND)': s.isMasked ? '[CONFIDENTIEL_K5]' : s.awardedAmountTnd,
    'Montant Contracté (TND)': s.isMasked ? '[CONFIDENTIEL_K5]' : s.contractedAmountTnd,
    'Montant Décaissé Net (TND)': s.isMasked ? '[CONFIDENTIEL_K5]' : s.netDisbursedTnd,
    'Taux d\'Exécution (%)': s.isMasked ? '[CONFIDENTIEL_K5]' : s.executionRatePct !== null ? `${s.executionRatePct}%` : 'N/A',
    'Emplois ETP Déclarés': s.isMasked ? '[CONFIDENTIEL_K5]' : (s.declaredFte ?? 'N/A'),
    'Statut Confidentialité': s.isMasked ? (s.maskingReason || 'SECRET_STATISTIQUE_K5') : 'PUBLIC',
  }));
  const wsSectors = XLSX.utils.json_to_sheet(sectorData);
  XLSX.utils.book_append_sheet(workbook, wsSectors, 'Filières ICC');

  // Onglet 2 : Gouvernorats
  const territoryData = (overview.byTerritory || []).map((t: any) => ({
    'Gouvernorat': t.governorate,
    'Bénéficiaires Distincts': t.distinctBeneficiariesCount,
    'Conventions': t.allocationsCount,
    'Montant Accordé (TND)': t.isMasked ? '[CONFIDENTIEL_K5]' : t.awardedAmountTnd,
    'Montant Contracté (TND)': t.isMasked ? '[CONFIDENTIEL_K5]' : t.contractedAmountTnd,
    'Montant Décaissé Net (TND)': t.isMasked ? '[CONFIDENTIEL_K5]' : t.netDisbursedTnd,
    'Taux d\'Exécution (%)': t.isMasked ? '[CONFIDENTIEL_K5]' : t.executionRatePct !== null ? `${t.executionRatePct}%` : 'N/A',
    'Statut Confidentialité': t.isMasked ? (t.maskingReason || 'SECRET_STATISTIQUE_K5') : 'PUBLIC',
  }));
  const wsTerritories = XLSX.utils.json_to_sheet(territoryData);
  XLSX.utils.book_append_sheet(workbook, wsTerritories, 'Territoires');

  // Onglet 3 : Mécanismes
  const mechanismData = (overview.byMechanism || []).map((m: any) => ({
    'Mécanisme / Programme': m.mechanismName,
    'Bénéficiaires Distincts': m.distinctBeneficiariesCount ?? 'N/A',
    'Conventions': m.allocationsCount,
    'Montant Accordé (TND)': m.isMasked ? '[CONFIDENTIEL_K5]' : m.awardedAmountTnd,
    'Montant Contracté (TND)': m.isMasked ? '[CONFIDENTIEL_K5]' : m.contractedAmountTnd,
    'Montant Décaissé Net (TND)': m.isMasked ? '[CONFIDENTIEL_K5]' : m.netDisbursedTnd,
    'Taux d\'Exécution (%)': m.isMasked ? '[CONFIDENTIEL_K5]' : m.executionRatePct !== null ? `${m.executionRatePct}%` : 'N/A',
    'Statut Confidentialité': m.isMasked ? (m.maskingReason || 'SECRET_STATISTIQUE_K5') : 'PUBLIC',
  }));
  const wsMechanisms = XLSX.utils.json_to_sheet(mechanismData);
  XLSX.utils.book_append_sheet(workbook, wsMechanisms, 'Mécanismes');

  XLSX.writeFile(workbook, filename);
}
