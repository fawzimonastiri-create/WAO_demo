import React, { useState, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from '../context/AppContext';
import { ICCActor, ImportReport } from '../models/types';
import { exportActorsToExcel } from '../utils/exportUtils';
import { geocodeAddress, GeocodeResponse } from '../services/geocodingService';
import { isWithinTunisiaBoundingBox } from '../utils/qualityScore';
import {
  EnrichedImportPreviewItem,
  parseAndReorganizeSpreadsheet,
  ParsedSheetStructure,
  reorganizeAndAuditRows,
  TargetActorField,
} from '../utils/smartSpreadsheetParser';
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Globe,
  Loader2,
  Radio,
  Sparkles,
  Upload,
  Wand2,
  XCircle,
} from 'lucide-react';

const TARGET_FIELDS: { key: TargetActorField; label: string; required?: boolean }[] = [
  { key: 'officialName', label: "Nom Officiel (nom)", required: true },
  { key: 'alternativeName', label: 'Sigle / Acronyme (sigle_acronyme)' },
  { key: 'taxRegistrationNumber', label: 'Matricule Fiscal / RNE' },
  { key: 'description', label: 'Description' },
  { key: 'mainSector', label: 'Filière ICC Principale', required: true },
  { key: 'secondarySectors', label: 'Filières Secondaires' },
  { key: 'subsector', label: 'Sous-secteur / Spécialisation' },
  { key: 'governorate', label: 'Gouvernorat', required: true },
  { key: 'delegation', label: 'Délégation' },
  { key: 'locality', label: 'Localité / Ville' },
  { key: 'postalCode', label: 'Code Postal (4 chiffres)' },
  { key: 'address', label: 'Adresse physique' },
  { key: 'geoPrecision', label: 'Précision Géographique' },
  { key: 'latitude', label: 'Latitude (GPS)' },
  { key: 'longitude', label: 'Longitude (GPS)' },
  { key: 'publicEmail', label: 'Email Public (email)' },
  { key: 'publicPhone', label: 'Téléphone Public (telephone)' },
  { key: 'website', label: 'Site Web (site_web)' },
  { key: 'social_facebook', label: 'Réseau : Facebook' },
  { key: 'social_instagram', label: 'Réseau : Instagram' },
  { key: 'social_linkedin', label: 'Réseau : LinkedIn' },
  { key: 'social_youtube', label: 'Réseau : YouTube' },
  { key: 'organizationType', label: "Typologie d'organisation" },
  { key: 'legalStatus', label: 'Statut Juridique' },
  { key: 'businessModel', label: 'Modèle Économique' },
  { key: 'sourceReference', label: 'Référence Source' },
  { key: 'sourceUrl', label: 'URL Source' },
  { key: 'ignore', label: '— Ignorer cette colonne —' },
];

export const DataImportPage: React.FC = () => {
  const { actors, createActor, refreshData, setActiveTab } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [fileName, setFileName] = useState('');
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [parsedSheet, setParsedSheet] = useState<ParsedSheetStructure | null>(null);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [verifyWithInternet, setVerifyWithInternet] = useState(true);
  const [previewItems, setPreviewItems] = useState<EnrichedImportPreviewItem[]>([]);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'anomalies' | 'fixed' | 'enriched'>('all');
  const [crossStats, setCrossStats] = useState<{
    matchedTfanenCount: number;
    matchedWatchCount: number;
    liveWebCheckedCount: number;
    newWebSourcesRegistered: number;
  } | null>(null);

  const [processing, setProcessing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importReport, setImportReport] = useState<ImportReport | null>(null);
  const [propagationStats, setPropagationStats] = useState<{ dossiersUpdated: number; webSourcesAdded: number }>({
    dossiersUpdated: 0,
    webSourcesAdded: 0,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const applyParsedSheet = (structure: ParsedSheetStructure) => {
    setParsedSheet(structure);
    const initialMapping: Record<string, string> = {};
    structure.headers.forEach((h) => {
      initialMapping[h] = structure.inferredColumnHints[h]?.suggestedField || 'ignore';
    });
    setColumnMapping(initialMapping);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result as ArrayBuffer;
        setFileBuffer(buffer);
        const structure = parseAndReorganizeSpreadsheet(buffer, file.name);
        if (structure.rows.length === 0) {
          setErrorMsg('Aucune ligne exploitable détectée après nettoyage des en-têtes et lignes vides.');
          return;
        }
        applyParsedSheet(structure);
        setStep(2);
      } catch (err: any) {
        setErrorMsg(err?.message || 'Erreur lors de la lecture du fichier Excel/CSV.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleChangeSheet = (sheetName: string) => {
    if (!fileBuffer || !fileName) return;
    try {
      const structure = parseAndReorganizeSpreadsheet(fileBuffer, fileName, sheetName);
      applyParsedSheet(structure);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors du changement de feuille.');
    }
  };

  const enrichMissingGeolocation = async (
    items: EnrichedImportPreviewItem[]
  ): Promise<EnrichedImportPreviewItem[]> => {
    const cache = new Map<string, GeocodeResponse>();
    const results: EnrichedImportPreviewItem[] = [];
    for (const item of items) {
      const m = item.mappedActor;
      if (isWithinTunisiaBoundingBox(m.latitude, m.longitude)) {
        results.push(item);
        continue;
      }
      const key = `${m.address || ''}|${m.locality || ''}|${m.delegation || ''}|${m.governorate || ''}`.toLowerCase();
      try {
        let geo = cache.get(key);
        if (!geo) {
          geo = await geocodeAddress({
            address: m.address,
            locality: m.locality,
            delegation: m.delegation,
            governorate: m.governorate,
          });
          cache.set(key, geo);
        }
        const isGovCentroid = geo.geocodingPrecision === 'governorate_centroid';
        const geocodingPrecision =
          geo.geocodingPrecision === 'exact_address'
            ? 'exact_address'
            : 'city_centroid';
        results.push({
          ...item,
          mappedActor: {
            ...m,
            latitude: isGovCentroid ? undefined : geo.latitude,
            longitude: isGovCentroid ? undefined : geo.longitude,
            approximateLatitude: isGovCentroid ? geo.latitude : m.approximateLatitude,
            approximateLongitude: isGovCentroid ? geo.longitude : m.approximateLongitude,
            geoPrecision: geo.geoPrecision,
            geocodingPrecision,
          },
          autoFixes: [
            ...item.autoFixes,
            `GPS structuré (${geocodingPrecision})`,
          ],
        });
      } catch {
        results.push(item);
      }
    }
    return results;
  };

  const handleProceedToAuditAndCrossEnrich = async () => {
    if (!parsedSheet) return;
    setProcessing(true);
    setErrorMsg(null);
    try {
      const localAudited = reorganizeAndAuditRows({
        headers: parsedSheet.headers,
        rows: parsedSheet.rows,
        columnMapping,
        existingActors: actors,
      });

      let enrichedItems = localAudited;
      const res = await fetch('/api/v1/import/cross-enrich', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: localAudited,
          verifyWithInternet,
        }),
      });

      if (res.ok) {
        const payload = await res.json();
        enrichedItems = payload.data || localAudited;
        setCrossStats(payload.stats || null);
      } else {
        setCrossStats(null);
      }

      const geoEnriched = await enrichMissingGeolocation(enrichedItems);
      setPreviewItems(geoEnriched);
      setStep(3);
    } catch {
      const localAudited = reorganizeAndAuditRows({
        headers: parsedSheet.headers,
        rows: parsedSheet.rows,
        columnMapping,
        existingActors: actors,
      });
      const geoEnriched = await enrichMissingGeolocation(localAudited);
      setPreviewItems(geoEnriched);
      setStep(3);
    } finally {
      setProcessing(false);
    }
  };

  const handleExecuteImport = async () => {
    setImporting(true);
    setErrorMsg(null);
    try {
      const selectedItems = previewItems.filter((i) => i.selected && i.isValid);
      const createdPayloads: Partial<ICCActor>[] = [];

      for (const item of selectedItems) {
        const actorDraft: Partial<ICCActor> = {
          ...item.mappedActor,
          validationStatus: 'En attente',
          canonicalStatus: 'needs_review',
          isDemoData: false,
          dataProvenance: 'contributed',
          acquisitionMethod: 'file_import',
          sourceAcquisition: 'csv_import',
          sourceReference: item.mappedActor.sourceReference || `Fichier importé: ${fileName}`,
        };
        await createActor(actorDraft, `Importation Intelligente (${fileName})`);
        createdPayloads.push(actorDraft);
      }

      let dossiersUpdated = 0;
      try {
        const propRes = await fetch('/api/v1/import/propagate-to-dossiers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actors: createdPayloads, filename: fileName }),
        });
        if (propRes.ok) {
          const pj = await propRes.json();
          dossiersUpdated = pj.dossiersUpdated || 0;
        }
      } catch {
        // non-blocking
      }

      setPropagationStats({
        dossiersUpdated,
        webSourcesAdded: crossStats?.newWebSourcesRegistered || 0,
      });

      const report: ImportReport = {
        timestamp: new Date().toISOString(),
        filename: fileName,
        totalRows: parsedSheet?.rows.length || previewItems.length,
        validRows: previewItems.filter((i) => i.isValid).length,
        warningRows: previewItems.filter((i) => i.warnings.length > 0).length,
        errorRows: previewItems.filter((i) => !i.isValid).length,
        duplicateCount: previewItems.filter((i) => i.duplicateMatches.length > 0).length,
        importedCount: selectedItems.length,
      };

      setImportReport(report);
      setStep(4);
      await refreshData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la sauvegarde des fiches importées.');
    } finally {
      setImporting(false);
    }
  };

  const handleExportReorganizedExcel = () => {
    const cleanActors: ICCActor[] = previewItems
      .filter((i) => i.isValid)
      .map((i, idx) => ({
        id: `reorg-${idx + 1}`,
        officialName: i.mappedActor.officialName || '',
        alternativeName: i.mappedActor.alternativeName,
        taxRegistrationNumber: i.mappedActor.taxRegistrationNumber,
        description: i.mappedActor.description || '',
        website: i.mappedActor.website,
        publicEmail: i.mappedActor.publicEmail,
        publicPhone: i.mappedActor.publicPhone,
        organizationType: i.mappedActor.organizationType || 'Entreprise privée (SARL, SUARL, SA)',
        legalStatus: i.mappedActor.legalStatus || 'Autre',
        mainSector: i.mappedActor.mainSector || 'Arts visuels & Plastiques',
        subsector: i.mappedActor.subsector,
        activities: i.mappedActor.activities || [],
        businessModel: i.mappedActor.businessModel,
        governorate: i.mappedActor.governorate || 'Tunis',
        delegation: i.mappedActor.delegation,
        locality: i.mappedActor.locality,
        address: i.mappedActor.address,
        latitude: i.mappedActor.latitude,
        longitude: i.mappedActor.longitude,
        geoPrecision: i.mappedActor.geoPrecision || 'unknown',
        sourceUrl: i.mappedActor.sourceUrl,
        sourceReference: i.mappedActor.sourceReference,
        isSourceVerified: Boolean(i.mappedActor.isSourceVerified),
        collectionDate: new Date().toISOString(),
        lastVerificationDate: new Date().toISOString(),
        acquisitionMethod: 'file_import',
        confidenceLevel: i.mappedActor.isSourceVerified ? 'Élevé' : 'Moyen',
        validationStatus: 'En attente',
        dataProvenance: 'contributed',
        isDemoData: false,
        tags: i.mappedActor.tags,
        history: [],
      }));
    const baseName = (fileName || 'import_icc').replace(/\.(xlsx|xls|csv)$/i, '');
    exportActorsToExcel(cleanActors, `${baseName}_reorganise_nettoye.xlsx`);
  };

  const handleDownloadSample = (format: 'csv' | 'xlsx') => {
    const sample = [
      {
        'Nom Officiel': 'Atelier Numérique de la Médina',
        'Nom Alternatif': 'ANM Tunis',
        'Matricule Fiscal': '1823901/A',
        Description: 'Laboratoire de numérisation patrimoniale et fabrication culturelle.',
        Secteur: 'Tiers-lieux & Fablabs culturels',
        'Sous-secteur': 'Fablab culturel',
        Gouvernorat: 'Tunis',
        Délégation: 'Médina',
        'Code Postal': '1006',
        Adresse: '12 Rue de la Kasbah, 1006 Tunis',
        Précision: 'exact_address',
        Latitude: 36.799,
        Longitude: 10.171,
        Email: 'contact@anm.tn',
        Téléphone: '+216 71 234 567',
        'Site Web': 'https://anm-tunis.tn',
        Type: "Collectif d'artistes / Tiers-lieu indépendant",
        Statut: 'Organisation non gouvernementale / Association',
        'Référence Source': 'JORT N°45/2018 - Agrément culturel',
        Source: 'https://culture.gov.tn',
      },
    ];
    const worksheet = XLSX.utils.json_to_sheet(sample);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Modele_Import_ICC');
    XLSX.writeFile(workbook, format === 'xlsx' ? 'modele_import_icc_tunisie.xlsx' : 'modele_import_icc_tunisie.csv');
  };

  const summaryCounts = useMemo(() => {
    const total = previewItems.length;
    const autoFixed = previewItems.filter((i) => i.autoFixes.length > 0).length;
    const withWarningsOrErrors = previewItems.filter((i) => !i.isValid || i.warnings.length > 0).length;
    const tfanenMatched = previewItems.filter((i) => Boolean(i.tfanenContext)).length;
    const webMatched = previewItems.filter(
      (i) => Boolean(i.webEnrichment?.matchedWebSourceName || i.webEnrichment?.liveHttpOk)
    ).length;
    return { total, autoFixed, withWarningsOrErrors, tfanenMatched, webMatched };
  }, [previewItems]);

  const filteredPreview = useMemo(() => {
    if (previewFilter === 'anomalies') return previewItems.filter((i) => !i.isValid || i.warnings.length > 0);
    if (previewFilter === 'fixed') return previewItems.filter((i) => i.autoFixes.length > 0);
    if (previewFilter === 'enriched') {
      return previewItems.filter((i) => i.tfanenContext || i.webEnrichment?.matchedWebSourceName || i.webEnrichment?.liveHttpOk);
    }
    return previewItems;
  }, [previewItems, previewFilter]);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-cyan-400" />
            Importation Intelligente Excel &amp; CSV — Réorganisation Cross-Socles
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Détection multi-feuilles et multi-encodages, réparation des colonnes/lignes décalées, audit des anomalies et croisement automatique avec l’Assise Stratégique (Tfanen/NAT), Sources Web et Internet.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleDownloadSample('xlsx')}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-teal-400" />
            Modèle Excel
          </button>
          <button
            onClick={() => handleDownloadSample('csv')}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            Modèle CSV
          </button>
        </div>
      </div>

      {/* Stepper */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center justify-between gap-2 overflow-x-auto text-xs">
        {[
          { num: 1, label: '1. Chargement & Nettoyage Structurel' },
          { num: 2, label: '2. Réorganisation des Colonnes' },
          { num: 3, label: '3. Anomalies & Croisement Cross-Socles' },
          { num: 4, label: '4. Propagation & Export' },
        ].map((st, idx) => (
          <React.Fragment key={st.num}>
            <div className={`flex items-center gap-2 font-bold shrink-0 ${step === st.num ? 'text-teal-400' : 'text-slate-400'}`}>
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                  step === st.num ? 'bg-teal-500 text-slate-950' : 'bg-slate-700 text-white'
                }`}
              >
                {st.num}
              </span>
              {st.label}
            </div>
            {idx < 3 && <ArrowRight className="w-4 h-4 text-slate-600 shrink-0" />}
          </React.Fragment>
        ))}
      </div>

      {errorMsg && (
        <div className="bg-rose-950/60 border border-rose-500/40 text-rose-200 px-4 py-3 rounded-xl text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-400" />
            {errorMsg}
          </span>
          <button onClick={() => setErrorMsg(null)} className="text-rose-300">✕</button>
        </div>
      )}

      {/* STEP 1 */}
      {step === 1 && (
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-8 text-center space-y-5">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-600 hover:border-teal-500/80 rounded-2xl p-12 bg-slate-900/50 hover:bg-slate-900 cursor-pointer transition-all group space-y-4"
          >
            <div className="w-16 h-16 rounded-2xl bg-teal-500/10 text-teal-400 flex items-center justify-center mx-auto group-hover:scale-105 transition-transform">
              <Upload className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Déposez un fichier Excel (.xlsx, .xls) ou CSV</h3>
              <p className="text-xs text-slate-400 mt-1">
                Supporte UTF-8, Windows-1252, séparateurs `;` / `,` / tab, onglets multiples, cellules fusionnées et lignes de titre décalées.
              </p>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.txt"
            onChange={handleFileUpload}
            className="hidden"
          />
        </div>
      )}

      {/* STEP 2: Structural reorganization & Column mapping */}
      {step === 2 && parsedSheet && (
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-700 pb-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-teal-400" />
                Réorganisation structurelle &amp; Mapping par contenu
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Fichier : <span className="text-teal-400 font-mono">{fileName}</span> — {parsedSheet.rows.length} ligne(s) utile(s) · {parsedSheet.headers.length} colonne(s)
              </p>
            </div>

            {parsedSheet.allSheetNames.length > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Feuille Excel :</span>
                <select
                  value={parsedSheet.sheetName}
                  onChange={(e) => handleChangeSheet(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
                >
                  {parsedSheet.allSheetNames.map((sn) => (
                    <option key={sn} value={sn}>{sn}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {parsedSheet.structuralNotes.length > 0 && (
            <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3 text-xs text-emerald-200 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Nettoyage structurel automatique appliqué :
              </div>
              <ul className="list-disc list-inside text-[11px] text-emerald-300">
                {parsedSheet.structuralNotes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {parsedSheet.headers.map((header, hIdx) => {
              const hint = parsedSheet.inferredColumnHints[header];
              return (
                <div key={header} className="p-3 bg-slate-900 rounded-xl border border-slate-700 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-white truncate">{header}</span>
                    <span className="text-[10px] text-slate-400 font-mono truncate max-w-[180px]">
                      Ex: {String(parsedSheet.rows[0]?.[hIdx] || '—')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={columnMapping[header] || 'ignore'}
                      onChange={(e) => setColumnMapping({ ...columnMapping, [header]: e.target.value })}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-teal-300 font-medium"
                    >
                      {TARGET_FIELDS.map((tf) => (
                        <option key={tf.key} value={tf.key}>
                          {tf.label} {tf.required ? '*' : ''}
                        </option>
                      ))}
                    </select>
                    {hint && hint.confidence >= 0.7 && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-teal-500/10 text-teal-300 border border-teal-500/20 shrink-0">
                        {Math.round(hint.confidence * 100)}% · {hint.reason.split(':')[0]}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={verifyWithInternet}
                onChange={(e) => setVerifyWithInternet(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-teal-500"
              />
              <span>
                Croiser en direct avec <strong>Internet (HTTP/HTML)</strong>, <strong>Sources Web</strong> et l’<strong>Assise Stratégique Tfanen/NAT</strong> (0 token LLM)
              </span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-700">
            <button onClick={() => setStep(1)} className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold">
              Retour
            </button>
            <button
              onClick={handleProceedToAuditAndCrossEnrich}
              disabled={processing}
              className="px-6 py-2.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow"
            >
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Réorganiser, Auditer &amp; Croiser les Socles
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Anomalies & Cross-pillar audit */}
      {step === 3 && (
        <div className="space-y-4">
          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-400 font-bold">Lignes analysées</div>
              <div className="text-xl font-black text-white mt-0.5">{summaryCounts.total}</div>
            </div>
            <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-3">
              <div className="text-[10px] uppercase text-emerald-400 font-bold">Auto-réorganisées</div>
              <div className="text-xl font-black text-emerald-300 mt-0.5">{summaryCounts.autoFixed}</div>
            </div>
            <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-3">
              <div className="text-[10px] uppercase text-amber-400 font-bold">Anomalies / Doublons</div>
              <div className="text-xl font-black text-amber-300 mt-0.5">{summaryCounts.withWarningsOrErrors}</div>
            </div>
            <div className="bg-slate-900 border border-cyan-500/30 rounded-xl p-3">
              <div className="text-[10px] uppercase text-cyan-400 font-bold">Assise Tfanen / NAT</div>
              <div className="text-xl font-black text-cyan-300 mt-0.5">{summaryCounts.tfanenMatched}</div>
            </div>
            <div className="bg-slate-900 border border-violet-500/30 rounded-xl p-3">
              <div className="text-[10px] uppercase text-violet-400 font-bold">Vérifiées Web / Sources</div>
              <div className="text-xl font-black text-violet-300 mt-0.5">{summaryCounts.webMatched}</div>
            </div>
          </div>

          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 pb-3 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: `Toutes (${previewItems.length})` },
                  { id: 'fixed', label: `Auto-corrigées (${summaryCounts.autoFixed})` },
                  { id: 'anomalies', label: `Anomalies (${summaryCounts.withWarningsOrErrors})` },
                  { id: 'enriched', label: `Croisées Tfanen/Web (${summaryCounts.tfanenMatched})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setPreviewFilter(f.id as any)}
                    className={`px-3 py-1 rounded-lg font-bold ${
                      previewFilter === f.id ? 'bg-teal-600 text-white' : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportReorganizedExcel}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-700 border border-slate-700 text-emerald-300 rounded-lg font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exporter Excel réorganisé (.xlsx)
                </button>
                <button
                  onClick={() => setPreviewItems(previewItems.map((i) => ({ ...i, selected: i.isValid })))}
                  className="px-2.5 py-1.5 bg-slate-900 text-slate-300 rounded-lg"
                >
                  Tout cocher
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[470px] overflow-y-auto border border-slate-700 rounded-xl">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-900 sticky top-0 text-[11px] font-bold text-slate-400 uppercase border-b border-slate-700 z-10">
                  <tr>
                    <th className="py-2.5 px-3 w-8">Sel</th>
                    <th className="py-2.5 px-3">Acteur &amp; Contact</th>
                    <th className="py-2.5 px-3">Gouvernorat &amp; GPS</th>
                    <th className="py-2.5 px-3">Filière ICC &amp; Tfanen / NAT</th>
                    <th className="py-2.5 px-3">Réorganisation &amp; Anomalies</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                  {filteredPreview.map((item) => {
                    const origIdx = previewItems.indexOf(item);
                    return (
                      <tr key={item.rowNumber} className="align-top hover:bg-slate-800/60">
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            disabled={!item.isValid}
                            onChange={(e) => {
                              const copy = [...previewItems];
                              copy[origIdx] = { ...copy[origIdx], selected: e.target.checked };
                              setPreviewItems(copy);
                            }}
                          />
                        </td>
                        <td className="py-2.5 px-3 space-y-0.5">
                          <div className="font-bold text-white">
                            #{item.rowNumber} {item.mappedActor.officialName || <span className="text-rose-400">Sans nom</span>}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {item.mappedActor.publicEmail || '—'} · {item.mappedActor.website || '—'}
                          </div>
                          {item.webEnrichment?.matchedWebSourceName && (
                            <div className="text-[10px] text-violet-300 flex items-center gap-1">
                              <Radio className="w-3 h-3" /> Source Web : {item.webEnrichment.matchedWebSourceName}
                            </div>
                          )}
                          {item.webEnrichment?.liveHttpOk && (
                            <div className="text-[10px] text-emerald-300 flex items-center gap-1">
                              <Globe className="w-3 h-3" /> Vérifié en ligne ({item.webEnrichment.fetchedTitle?.slice(0, 30)})
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 space-y-0.5">
                          <div className="text-white">{item.mappedActor.governorate}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {typeof item.mappedActor.latitude === 'number'
                              ? `${item.mappedActor.latitude}, ${item.mappedActor.longitude}`
                              : 'GPS absent'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 space-y-1">
                          <div className="text-teal-300 font-semibold">{item.mappedActor.mainSector}</div>
                          {item.tfanenContext && (
                            <div className="text-[10px] text-cyan-300 flex items-center gap-1">
                              <BookMarked className="w-3 h-3" />
                              {item.tfanenContext.officialSectorName}{' '}
                              {item.tfanenContext.natCodes.length > 0 && `(${item.tfanenContext.natCodes.join(', ')})`}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 space-y-1">
                          {item.autoFixes.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {item.autoFixes.map((fix, i) => (
                                <span
                                  key={i}
                                  className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] border border-emerald-500/30"
                                >
                                  ✓ {fix}
                                </span>
                              ))}
                            </div>
                          )}
                          {item.anomalies
                            .filter((a) => a.severity === 'error' || a.severity === 'warning')
                            .map((a, i) => (
                              <div
                                key={i}
                                className={`text-[10px] flex items-start gap-1 ${
                                  a.severity === 'error' ? 'text-rose-400 font-bold' : 'text-amber-300'
                                }`}
                              >
                                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                                <span>{a.message}</span>
                              </div>
                            ))}
                          {item.autoFixes.length === 0 && item.anomalies.filter((a) => a.severity === 'error' || a.severity === 'warning').length === 0 && (
                            <span className="text-[10px] text-emerald-400">Aucune anomalie</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-700">
              <button onClick={() => setStep(2)} className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold">
                Modifier le mapping
              </button>
              <button
                onClick={handleExecuteImport}
                disabled={importing || previewItems.filter((i) => i.selected && i.isValid).length === 0}
                className="px-6 py-2.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow"
              >
                {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                Importer {previewItems.filter((i) => i.selected && i.isValid).length} fiche(s) &amp; Alimenter les Socles
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Final Report */}
      {step === 4 && importReport && (
        <div className="bg-slate-800/80 border border-emerald-500/40 rounded-2xl p-6 space-y-5 text-xs">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-white">Importation et propagation cross-socles terminées</h3>
              <p className="text-slate-400">Fichier : {importReport.filename}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-3">
              <div className="text-slate-400">Fiches importées</div>
              <div className="text-xl font-black text-emerald-400">{importReport.importedCount}</div>
            </div>
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-3">
              <div className="text-slate-400">Anomalies / Doublons</div>
              <div className="text-xl font-black text-amber-300">{importReport.duplicateCount}</div>
            </div>
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-3">
              <div className="text-slate-400">Sources Web ajoutées</div>
              <div className="text-xl font-black text-cyan-300">{propagationStats.webSourcesAdded}</div>
            </div>
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-3">
              <div className="text-slate-400">Dossiers Chaîne enrichis</div>
              <div className="text-xl font-black text-violet-300">{propagationStats.dossiersUpdated}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleExportReorganizedExcel}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-700 border border-slate-700 text-emerald-300 rounded-lg font-bold flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Télécharger Excel réorganisé (.xlsx)
            </button>
            <button
              onClick={() => setActiveTab('actors')}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold"
            >
              Voir Acteurs ICC
            </button>
            <button
              onClick={() => setActiveTab('ai-assistant')}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg font-bold"
            >
              Voir Chaîne de Valeur
            </button>
            <button
              onClick={() => {
                setStep(1);
                setPreviewItems([]);
                setParsedSheet(null);
              }}
              className="px-4 py-2 bg-slate-900 text-slate-300 rounded-lg font-semibold"
            >
              Nouvel import
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
