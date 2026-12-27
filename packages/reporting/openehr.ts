/**
 * Fetch/map openEHR FLAT compositions and Sync AppState → EHRbase.
 * Default Hub template: Imaging report EU 2 (see openehr-eu.ts).
 */
import seedDemo from './deploy/ehrbase/seed-demo.example.json';
import type { AppState, ReportSnapshot } from './hub';
import type { ReportMeasurement } from './seg-catalog';
import {
  clinicalIndicationFromMeta,
  genderFromPatientSex,
  heightCmFromPatientSize,
  pregnancyFromMeta,
  reportMetaFromContext,
  studyDateFromMeta,
  weightKgFromMeta,
} from './report-meta';
import {
  buildEuFlatFromAppState,
  copyEuEditorFields,
  EMPTY_EU_FIELDS,
  EU_TEMPLATE_ID,
  isEuTemplateId,
  mapEuFlatComposition,
  type OpenEhrEuFields,
  withEuDefaults,
} from './openehr-eu';
import { mapEuFlatToFhir } from './map-eu-flat-to-fhir';

export { EU_TEMPLATE_ID } from './openehr-eu';
export type { OpenEhrEuFields } from './openehr-eu';

export const FAKE_DICOMWEB_ROOT =
  'https://imaging-openehr.fly.dev/fake-dicomweb';

export const IDC_CT_SERIES_UID =
  '1.3.6.1.4.1.14519.5.2.1.1620.1226.202053791041220681475174200091';
export const IDC_SEG_SERIES_UID =
  '1.2.826.0.1.3680043.8.498.52542327624918514048237542526299160969';
export const IDC_CT_S3 =
  'https://idc-open-data.s3.amazonaws.com/7f0b1744-0c21-40fc-86f1-3bdf76e804fd/';
export const IDC_SEG_S3 =
  'https://idc-open-data.s3.amazonaws.com/2f87c9bf-9a69-475a-8125-24a0855ca73b/';

export const RICH_TEMPLATE_ID =
  'Imaging examination result report rich anomaly';

export const ANOMALY_ARCHETYPE_ID =
  'openEHR-EHR-CLUSTER.imaging_exam_anomaly.v0';

export type OpenEhrSeries = {
  seriesInstanceUid: string;
  seriesNumber?: string;
  seriesDescription?: string;
  modality?: string;
  numberOfInstances?: number;
  seriesEndPoint?: string;
};

export type OpenEhrIdcRef = {
  kind: string;
  idcId: string;
  label?: string;
  value?: string;
  units?: string;
  segmentLabel?: string;
  segmentNumber?: number | null;
  segmentationSop?: string;
  trackingIdentifier?: string;
  seriesInstanceUid?: string;
  idcS3Uri?: string;
  contentType?: string;
};

export type OpenEhrMediaFile = {
  contentName: string;
  content: string;
  description?: string;
  contentType?: string;
};

export type OpenEhrAnomaly = {
  id: string;
  label: string;
  type: string;
  bodySite: string;
  imagingFindings: string;
  comment: string;
  segmentNumber: number | null;
  segmentationSop: string;
};

export type OpenEhrReport = {
  compositionUid: string;
  ehrId: string;
  studyName: string;
  studyDate: string;
  modality: string;
  targetBodySite: string;
  clinicalIndication: string;
  findings: string;
  impression: string;
  comment: string;
  clinicalSummary: string;
  composer: string;
  studyUid: string;
  studyEndPoint: string;
  studyDescription: string;
  imageDetailUris: string[];
  series: OpenEhrSeries[];
  idcRefs: OpenEhrIdcRef[];
  mediaFiles: OpenEhrMediaFile[];
  anomalies: OpenEhrAnomaly[];
  templateId: string;
} & OpenEhrEuFields;

export type OpenEhrSeedDemo = {
  ehrbaseUrl: string;
  ehrId: string;
  compositionUid: string;
  templateId: string;
  dicomwebRoot?: string;
  ctS3Prefix?: string;
  segS3Prefix?: string;
  patientId?: string;
  studyUid?: string;
  ctSeriesUid?: string;
  segSeriesUid?: string;
};

export const DEFAULT_EHRBASE_URL = 'https://imaging-openehr.fly.dev/ehrbase';
export const DEFAULT_FHIR_URL = 'https://imaging-fhir.fly.dev/fhir';

export function buildFakeDicomwebUris(
  studyUid: string,
  seriesUid?: string,
  root: string = FAKE_DICOMWEB_ROOT
): { root: string; study: string; series?: string; instances?: string } {
  const base = root.replace(/\/$/, '');
  const study = `${base}/studies/${studyUid}`;
  if (!seriesUid) return { root: base, study };
  const series = `${study}/series/${seriesUid}`;
  return { root: base, study, series, instances: `${series}/instances` };
}

export function idcS3Prefix(
  crdc: string,
  bucket = 'idc-open-data'
): string {
  return `https://${bucket}.s3.amazonaws.com/${crdc}/`;
}

export function resolveEhrbaseUrl(
  location: Location = window.location
): string {
  try {
    const q = new URL(location.href).searchParams.get('ehrbaseUrl');
    if (q) return q.replace(/\/$/, '');
  } catch {
    /* ignore */
  }
  const fromSeed = String((seedDemo as OpenEhrSeedDemo).ehrbaseUrl || '').trim();
  return (fromSeed || DEFAULT_EHRBASE_URL).replace(/\/$/, '');
}

export function resolveFhirUrl(location: Location = window.location): string {
  try {
    const q = new URL(location.href).searchParams.get('fhirUrl');
    if (q) return q.replace(/\/$/, '');
  } catch {
    /* ignore */
  }
  return DEFAULT_FHIR_URL;
}

export type FhirJsonPayload = {
  objectUid: string;
  filename: string;
  text: string;
  htmlContext?: string;
};

async function fetchFhirJson(
  url: string,
  label: string
): Promise<string> {
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/fhir+json, application/json' },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `${label} ${res.status}: ${body.slice(0, 240) || res.statusText}`
    );
  }
  return res.text();
}

export function prettyFhirJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

export function saveFhirJsonFile(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/fhir+json' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

function previewObjectUid(state: AppState): string {
  return (
    compositionObjectUid(String(state.openehrReport?.compositionUid || '')) ||
    'draft'
  );
}

function previewPatientContext(state: AppState): {
  patientId: string;
  patientName: string;
} {
  const meta = reportMetaFromContext(state.lastImagingStudyOpenContext);
  return {
    patientId: String(
      meta?.patientId || state.openStudy?.sampleId || ''
    ).trim(),
    patientName: String(meta?.patientName || '').trim(),
  };
}

function previewMappedFhir(state: AppState) {
  const objectUid = previewObjectUid(state);
  const patient = previewPatientContext(state);
  return {
    objectUid,
    mapped: mapEuFlatToFhir(buildEuFlatFromAppState(state), objectUid, patient),
  };
}

/** Local EEHRx document Bundle preview from the current form. */
export function previewLocalEeHRxBundle(state: AppState): FhirJsonPayload {
  const { objectUid, mapped } = previewMappedFhir(state);
  return {
    objectUid,
    filename: `imaging-report-${objectUid}.json`,
    text: JSON.stringify(mapped.bundle),
  };
}

/** Local IHE IDR DiagnosticReport preview from the current form. */
export function previewLocalIheIdrReport(state: AppState): FhirJsonPayload {
  const { objectUid, mapped } = previewMappedFhir(state);
  return {
    objectUid,
    filename: `imaging-diagnostic-report-${objectUid}.json`,
    text: JSON.stringify(mapped.diagnosticReport),
    htmlContext: JSON.stringify(mapped.bundle),
  };
}

/** Fetch Composition/$document Bundle JSON. */
export async function fetchFhirDocumentBundle(
  compositionUid: string,
  location: Location = window.location
): Promise<FhirJsonPayload> {
  const objectUid = compositionObjectUid(compositionUid);
  if (!objectUid) throw new Error('No composition UID to download');
  const base = resolveFhirUrl(location);
  const url = `${base}/Composition/${encodeURIComponent(objectUid)}/$document`;
  const text = await fetchFhirJson(url, 'FHIR $document');
  return {
    objectUid,
    filename: `imaging-report-${objectUid}.json`,
    text,
  };
}

/** Fetch IHE IDR DiagnosticReport JSON. */
export async function fetchFhirDiagnosticReport(
  compositionUid: string,
  location: Location = window.location
): Promise<FhirJsonPayload> {
  const objectUid = compositionObjectUid(compositionUid);
  if (!objectUid) throw new Error('No composition UID to download');
  const base = resolveFhirUrl(location);
  const url = `${base}/DiagnosticReport/${encodeURIComponent(objectUid)}`;
  const text = await fetchFhirJson(url, 'FHIR DiagnosticReport');
  return {
    objectUid,
    filename: `imaging-diagnostic-report-${objectUid}.json`,
    text,
  };
}

/** Download Composition/$document Bundle as a JSON file. */
export async function downloadFhirDocumentBundle(
  compositionUid: string,
  location: Location = window.location
): Promise<string> {
  const payload = await fetchFhirDocumentBundle(compositionUid, location);
  saveFhirJsonFile(payload.filename, payload.text);
  return payload.objectUid;
}

/**
 * Deep-link only: ?ehrId=&compositionUid= (optional ?templateId=).
 * Does not fall back to seed-demo composition ids.
 */
export function resolveCompositionTarget(
  location: Location = window.location
): { ehrId: string; compositionUid: string; templateId: string } | null {
  let ehrId = '';
  let compositionUid = '';
  let templateId = '';
  try {
    const params = new URL(location.href).searchParams;
    ehrId = String(params.get('ehrId') || '').trim();
    compositionUid = String(params.get('compositionUid') || '').trim();
    templateId = String(params.get('templateId') || '').trim();
  } catch {
    /* ignore */
  }
  if (!templateId) {
    templateId =
      String((seedDemo as OpenEhrSeedDemo).templateId || '').trim() ||
      EU_TEMPLATE_ID;
  }
  if (!ehrId || !compositionUid) return null;
  return { ehrId, compositionUid, templateId };
}

export function compositionObjectUid(uid: string): string {
  return String(uid || '').split('::')[0];
}

function compositionVersionUid(
  data: Record<string, unknown>,
  fallback: string
): string {
  return flatGet(data, ['_uid', 'uid', 'uid|value']) || fallback;
}

function flatGet(
  data: Record<string, unknown>,
  suffixes: string[]
): string {
  for (const [k, v] of Object.entries(data)) {
    if (typeof v !== 'string' && typeof v !== 'number') continue;
    const tail = k.split('/').pop()?.toLowerCase() || '';
    if (k.toLowerCase().includes('/imaging_examination_of_')) continue;
    for (const s of suffixes) {
      const want = s.toLowerCase();
      if (tail === want || tail.startsWith(want + '|')) {
        if (tail.includes('|code') || tail.includes('|terminology')) continue;
        return String(v);
      }
    }
  }
  return '';
}

function flatGetAll(
  data: Record<string, unknown>,
  baseName: string
): string[] {
  const want = baseName.toLowerCase();
  const entries: { idx: number; value: string }[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (typeof v !== 'string' && typeof v !== 'number') continue;
    const tail = k.split('/').pop()?.toLowerCase() || '';
    if (tail === want) {
      entries.push({ idx: 0, value: String(v) });
      continue;
    }
    const m = tail.match(new RegExp(`^${want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+)$`));
    if (m) entries.push({ idx: Number(m[1]), value: String(v) });
  }
  entries.sort((a, b) => a.idx - b.idx);
  return entries.map((e) => e.value);
}

function parseJsonField<T>(raw: string, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const ANOMALY_PATH_RE =
  /\/any_event:(\d+)\/imaging_examination_of_a_body_structure:(\d+)\/imaging_examination_of_an_anomaly:(\d+)\/([^/]+)$/i;

const SEG_COMMENT_RE = /seg=(\d+)(?:;sop=([^;]*))?/i;

function anomalyId(
  segmentNumber: number | null,
  sop: string,
  index: number
): string {
  if (segmentNumber != null) {
    return `anomaly:${sop || 'seg'}:${segmentNumber}`;
  }
  return `anomaly:loaded:${index}`;
}

function parseAnomalyComment(comment: string): {
  segmentNumber: number | null;
  segmentationSop: string;
} {
  const m = comment.match(SEG_COMMENT_RE);
  if (!m) return { segmentNumber: null, segmentationSop: '' };
  const num = Number(m[1]);
  return {
    segmentNumber: Number.isFinite(num) ? num : null,
    segmentationSop: String(m[2] || '').trim(),
  };
}

export function formatAnomalyComment(
  segmentNumber: number | null,
  sop: string,
  extra = ''
): string {
  const parts = [
    segmentNumber != null ? `seg=${segmentNumber}` : '',
    sop ? `sop=${sop}` : '',
    extra,
  ].filter(Boolean);
  return parts.join(';');
}

function anomaliesFromFlat(data: Record<string, unknown>): OpenEhrAnomaly[] {
  const grouped = new Map<
    string,
    { event: number; exam: number; anomaly: number; fields: Record<string, string> }
  >();
  for (const [k, v] of Object.entries(data)) {
    if (typeof v !== 'string' && typeof v !== 'number') continue;
    const m = k.match(ANOMALY_PATH_RE);
    if (!m) continue;
    const event = Number(m[1]);
    if (event !== 0) continue;
    const exam = Number(m[2]);
    const anomaly = Number(m[3]);
    const field = m[4].toLowerCase();
    if (field.includes('|')) continue;
    const key = `${exam}:${anomaly}`;
    const row = grouped.get(key) || {
      event,
      exam,
      anomaly,
      fields: {},
    };
    row.fields[field] = String(v);
    grouped.set(key, row);
  }
  return [...grouped.values()]
    .sort((a, b) => a.exam - b.exam || a.anomaly - b.anomaly)
    .map((row, index) => {
      const comment = row.fields.comment || '';
      const parsed = parseAnomalyComment(comment);
      return {
        id: anomalyId(parsed.segmentNumber, parsed.segmentationSop, index),
        label: row.fields.label || '',
        type: row.fields.type || '',
        bodySite: row.fields.body_site || '',
        imagingFindings: row.fields.imaging_findings || '',
        comment,
        segmentNumber: parsed.segmentNumber,
        segmentationSop: parsed.segmentationSop,
      };
    })
    .filter(
      (a) => a.label || a.type || a.bodySite || a.imagingFindings || a.comment
    );
}

function seriesFromFlat(data: Record<string, unknown>): OpenEhrSeries[] {
  const fromJson = parseJsonField<OpenEhrSeries[]>(
    flatGet(data, ['technique_summary']),
    []
  );
  if (Array.isArray(fromJson) && fromJson.length) return fromJson;

  const procedures = flatGetAll(data, 'procedure');
  const techniques = flatGetAll(data, 'technique');
  const n = Math.max(procedures.length, techniques.length);
  const out: OpenEhrSeries[] = [];
  for (let i = 0; i < n; i++) {
    const tech = techniques[i] || '';
    const parts = tech.split('|');
    out.push({
      seriesInstanceUid: procedures[i] || '',
      modality: parts[0] || undefined,
      seriesDescription: parts[1] || undefined,
      numberOfInstances: parts[2] ? Number(parts[2]) : undefined,
      seriesEndPoint: parts[3] || undefined,
    });
  }
  return out;
}

export function mapFlatComposition(
  data: Record<string, unknown>,
  ehrId: string,
  compositionUid: string,
  templateId: string = EU_TEMPLATE_ID
): OpenEhrReport {
  if (
    isEuTemplateId(templateId) ||
    Object.keys(data).some((k) => k.startsWith('imaging_report/'))
  ) {
    return mapEuFlatComposition(
      data,
      ehrId,
      compositionVersionUid(data, compositionUid),
      templateId
    );
  }
  const media = parseJsonField<OpenEhrMediaFile[]>(
    flatGet(data, ['recommendation:0', 'recommendation']),
    []
  );
  return {
    ehrId,
    compositionUid: compositionVersionUid(data, compositionUid),
    studyName: flatGet(data, ['study_name']),
    studyDate: flatGet(data, ['study_date', 'time', 'start_time']),
    modality: flatGet(data, ['modality:0', 'modality']),
    targetBodySite: flatGet(data, ['target_body_site']),
    clinicalIndication: flatGet(data, ['clinical_indication']),
    findings: flatGet(data, ['imaging_findings']),
    impression: flatGet(data, ['overall_impression']),
    comment: flatGet(data, ['comment:0', 'comment']),
    clinicalSummary: flatGet(data, ['clinical_summary']),
    composer: flatGet(data, ['composer|name', 'composer']),
    studyUid: flatGet(data, ['study_instance_identifier']),
    studyEndPoint: flatGet(data, ['study_end_point']),
    studyDescription: flatGet(data, ['study_description']),
    imageDetailUris: flatGetAll(data, 'image_details'),
    series: seriesFromFlat(data),
    idcRefs: parseJsonField<OpenEhrIdcRef[]>(
      flatGet(data, ['procedure_summary']),
      []
    ),
    mediaFiles: Array.isArray(media) ? media : media ? [media] : [],
    anomalies: anomaliesFromFlat(data),
    templateId,
    ...EMPTY_EU_FIELDS,
  };
}

export async function fetchCompositionFlat(
  ehrId: string,
  compositionUid: string,
  ehrbaseUrl: string = resolveEhrbaseUrl(),
  templateId: string = EU_TEMPLATE_ID
): Promise<OpenEhrReport> {
  const base = ehrbaseUrl.replace(/\/$/, '');
  const uidEnc = encodeURIComponent(compositionObjectUid(compositionUid));
  const url = `${base}/rest/openehr/v1/ehr/${encodeURIComponent(ehrId)}/composition/${uidEnc}?format=FLAT`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `EHRbase composition ${res.status}: ${body.slice(0, 240) || res.statusText}`
    );
  }
  const data = (await res.json()) as Record<string, unknown>;
  return mapFlatComposition(data, ehrId, compositionUid, templateId);
}

/** Load a saved composition via ?ehrId=&compositionUid= deep-link. */
export async function loadDemoOpenehrReport(
  location: Location = window.location
): Promise<OpenEhrReport> {
  const target = resolveCompositionTarget(location);
  if (!target) {
    throw new Error(
      'No ehrId/compositionUid query params (pass ?ehrId=&compositionUid=)'
    );
  }
  return fetchCompositionFlat(
    target.ehrId,
    target.compositionUid,
    resolveEhrbaseUrl(location),
    target.templateId
  );
}

function seedDefaults(): OpenEhrSeedDemo {
  return seedDemo as OpenEhrSeedDemo;
}

function studyResourceFromContext(ctx: unknown): Record<string, unknown> | null {
  if (!Array.isArray(ctx)) return null;
  for (const item of ctx) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: Record<string, unknown> };
    if (String(row.key || '').toLowerCase() !== 'study') continue;
    if (row.resource && typeof row.resource === 'object') return row.resource;
  }
  return null;
}

function modalityFromCoding(modality: unknown): string {
  if (!Array.isArray(modality) || !modality.length) return '';
  for (const entry of modality) {
    if (!entry || typeof entry !== 'object') continue;
    const coding = (entry as { coding?: unknown }).coding;
    if (!Array.isArray(coding)) continue;
    for (const c of coding) {
      if (!c || typeof c !== 'object') continue;
      const code = String((c as { code?: unknown }).code || '').trim();
      if (code) return code.toUpperCase() === 'MRI' ? 'MR' : code.toUpperCase();
    }
  }
  return '';
}

function extractStudyDescription(ctx: unknown): string {
  if (!Array.isArray(ctx)) return '';
  for (const item of ctx) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: Record<string, unknown> };
    const key = String(row.key || '').toLowerCase();
    if (key !== 'study' && key !== 'scene') continue;
    const description = String(row.resource?.description ?? '').trim();
    if (description) return description;
  }
  return '';
}

function extractStudyModality(ctx: unknown): string {
  const study = studyResourceFromContext(ctx);
  if (!study) return '';
  return modalityFromCoding(study.modality);
}

function extractStudyStarted(ctx: unknown): string {
  const study = studyResourceFromContext(ctx);
  if (!study) return '';
  return String(study.started || '').trim();
}

/** Patient id from ImagingStudy.subject, or empty. */
export function extractSubjectFromContext(ctx: unknown): {
  subjectId: string;
  subjectNamespace: string;
} | null {
  const study = studyResourceFromContext(ctx);
  if (!study) return null;
  const subject = study.subject as
    | { reference?: unknown; identifier?: { value?: unknown; system?: unknown } }
    | undefined;
  if (!subject || typeof subject !== 'object') return null;
  const ref = String(subject.reference || '').trim();
  if (ref) {
    const m = ref.match(/Patient\/([^/?#]+)/i);
    if (m?.[1]) {
      return { subjectId: decodeURIComponent(m[1]), subjectNamespace: 'fhir-patient' };
    }
    const bare = ref.includes('/') ? ref.split('/').pop() || '' : ref;
    if (bare) return { subjectId: bare, subjectNamespace: 'fhir-patient' };
  }
  const idVal = String(subject.identifier?.value || '').trim();
  if (idVal) {
    const system = String(subject.identifier?.system || '').trim();
    return {
      subjectId: idVal,
      subjectNamespace: system || 'fhir-patient',
    };
  }
  return null;
}

function bodySiteFromSegCatalog(state: AppState): string {
  for (const inst of state.segCatalog?.segmentations || []) {
    for (const seg of inst.segments || []) {
      const meaning = String(seg.terminology?.region?.meaning || '').trim();
      if (meaning) return meaning;
    }
  }
  return '';
}

function seriesFromStudyContext(
  state: AppState,
  studyUid: string,
  root: string
): OpenEhrSeries[] {
  const out: OpenEhrSeries[] = [];
  const seen = new Set<string>();
  const push = (s: OpenEhrSeries) => {
    const uid = String(s.seriesInstanceUid || '').trim();
    if (!uid || seen.has(uid)) return;
    seen.add(uid);
    out.push(s);
  };

  const study = studyResourceFromContext(state.lastImagingStudyOpenContext);
  const fhirSeries = Array.isArray(study?.series) ? study!.series : [];
  fhirSeries.forEach((raw, i) => {
    if (!raw || typeof raw !== 'object') return;
    const s = raw as {
      uid?: unknown;
      number?: unknown;
      description?: unknown;
      modality?: unknown;
      numberOfInstances?: unknown;
    };
    const uid = String(s.uid || '').trim();
    if (!uid) return;
    const mod = modalityFromCoding(s.modality) || undefined;
    const ep = buildFakeDicomwebUris(studyUid, uid, root);
    push({
      seriesInstanceUid: uid,
      seriesNumber: s.number != null ? String(s.number) : String(i + 1),
      seriesDescription: String(s.description || '').trim() || undefined,
      modality: mod,
      numberOfInstances:
        typeof s.numberOfInstances === 'number' ? s.numberOfInstances : undefined,
      seriesEndPoint: ep.series,
    });
  });

  const openSeriesUid = String(state.openStudy?.seriesUid || '').trim();
  if (openSeriesUid) {
    const ep = buildFakeDicomwebUris(studyUid, openSeriesUid, root);
    push({
      seriesInstanceUid: openSeriesUid,
      seriesDescription: 'Primary series',
      modality: extractStudyModality(state.lastImagingStudyOpenContext) || undefined,
      seriesEndPoint: ep.series,
    });
  }

  for (const inst of state.segCatalog?.segmentations || []) {
    const uid = String(inst.seriesInstanceUID || '').trim();
    if (!uid) continue;
    const ep = buildFakeDicomwebUris(studyUid, uid, root);
    const nSeg = (inst.segments || []).length;
    push({
      seriesInstanceUid: uid,
      seriesDescription:
        nSeg === 1
          ? String(inst.segments[0]?.label || 'Segmentation')
          : `${nSeg || ''} segment(s)`.trim() || 'Segmentation',
      modality: String(inst.modality || 'SEG').trim() || 'SEG',
      numberOfInstances: 1,
      seriesEndPoint: ep.series,
    });
    const src = String(inst.sourceSeriesInstanceUID || '').trim();
    if (src) {
      const srcEp = buildFakeDicomwebUris(studyUid, src, root);
      push({
        seriesInstanceUid: src,
        seriesDescription: 'Source series',
        modality: extractStudyModality(state.lastImagingStudyOpenContext) || undefined,
        seriesEndPoint: srcEp.series,
      });
    }
  }

  return out;
}

function fallbackIdcSeries(state: AppState): OpenEhrSeries[] {
  const demo = seedDefaults();
  const studyUid =
    state.openStudy?.studyUid || demo.studyUid || '';
  const root =
    (state.openStudy?.dicomwebRoot || '').trim() ||
    demo.dicomwebRoot ||
    FAKE_DICOMWEB_ROOT;
  const ctUid = demo.ctSeriesUid || IDC_CT_SERIES_UID;
  const segUid =
    state.openStudy?.seriesUid || demo.segSeriesUid || IDC_SEG_SERIES_UID;
  const ct = buildFakeDicomwebUris(studyUid, ctUid, root);
  const seg = buildFakeDicomwebUris(studyUid, segUid, root);
  return [
    {
      seriesInstanceUid: ctUid,
      seriesNumber: '2',
      seriesDescription: 'Body_5_0',
      modality: 'CT',
      numberOfInstances: 33,
      seriesEndPoint: ct.series,
    },
    {
      seriesInstanceUid: segUid,
      seriesNumber: '1',
      seriesDescription: 'Pre-dose, LIVER - 1',
      modality: 'SEG',
      numberOfInstances: 1,
      seriesEndPoint: seg.series,
    },
  ];
}

function seriesForState(state: AppState): OpenEhrSeries[] {
  const studyUid = String(state.openStudy?.studyUid || '').trim();
  if (studyUid) {
    const root =
      (state.openStudy?.dicomwebRoot || '').trim() || FAKE_DICOMWEB_ROOT;
    const live = seriesFromStudyContext(state, studyUid, root);
    if (live.length) return live;
    const openSeriesUid = String(state.openStudy?.seriesUid || '').trim();
    if (openSeriesUid) {
      const ep = buildFakeDicomwebUris(studyUid, openSeriesUid, root);
      return [
        {
          seriesInstanceUid: openSeriesUid,
          seriesEndPoint: ep.series,
          modality:
            extractStudyModality(state.lastImagingStudyOpenContext) || undefined,
        },
      ];
    }
    return [];
  }
  return fallbackIdcSeries(state);
}

function findingsFromMeasurements(state: AppState): string {
  return state.measurements
    .map(
      (m) =>
        `${m.segmentLabel || 'segment'}: ${m.quantity}=${m.value} ${m.units}`
    )
    .join('; ');
}

/** In-memory draft from current study / SEG catalog (no EHRbase write). */
export function createDraftOpenehrReport(state: AppState): OpenEhrReport {
  const demo = seedDefaults();
  const ctx = state.lastImagingStudyOpenContext;
  const studyUid = String(state.openStudy?.studyUid || '').trim();
  const root =
    (state.openStudy?.dicomwebRoot || '').trim() ||
    (studyUid ? FAKE_DICOMWEB_ROOT : '') ||
    demo.dicomwebRoot ||
    '';
  const wado = studyUid
    ? buildFakeDicomwebUris(studyUid, undefined, root || FAKE_DICOMWEB_ROOT)
    : { root: root || '', study: '' };
  const meta = reportMetaFromContext(ctx);
  const description =
    extractStudyDescription(ctx) || String(meta?.studyDescription || '').trim();
  const sampleId = String(state.openStudy?.sampleId || '').trim();
  const modality =
    extractStudyModality(ctx) ||
    String(meta?.modality || '').trim() ||
    seriesForState(state).find((s) => s.modality && s.modality !== 'SEG')
      ?.modality ||
    '';
  const studyDate = studyDateFromMeta(meta, extractStudyStarted(ctx));
  const bodySite =
    String(meta?.bodyPartExamined || '').trim() || bodySiteFromSegCatalog(state);
  const series = seriesForState(state);
  const findings = findingsFromMeasurements(state);
  const studyName =
    description ||
    (sampleId ? sampleId : '') ||
    (studyUid ? `Study ${studyUid}` : 'Imaging examination');

  return withEuDefaults({
    compositionUid: '',
    ehrId: '',
    studyName,
    studyDate,
    modality,
    targetBodySite: bodySite,
    clinicalIndication: clinicalIndicationFromMeta(meta),
    findings,
    impression: '',
    comment: studyUid ? 'Draft — not saved to openEHR' : 'No study open — draft',
    clinicalSummary: '',
    composer: String(state.userName || '').trim(),
    studyUid,
    studyEndPoint: wado.study || wado.root || root,
    studyDescription: description,
    imageDetailUris: [],
    series,
    idcRefs: idcRefsFromState(state),
    mediaFiles: mediaFromSnapshots(state.snapshots),
    anomalies: (state.anomalies || []).map((a) => ({ ...a })),
    templateId: EU_TEMPLATE_ID,
    accession: String(meta?.accessionNumber || '').trim(),
    gender: genderFromPatientSex(meta?.patientSex),
    bodyWeightKg: weightKgFromMeta(meta?.patientWeightKg),
    heightCm: heightCmFromPatientSize(meta?.patientSizeM),
    contrastNote: String(meta?.contrastBolusAgent || '').trim(),
    pregnancyAssertion: pregnancyFromMeta(meta?.pregnancyStatus),
  });
}

/**
 * Refresh DICOM / study fields on an unsaved draft.
 * Same study after Sync: leave saved composition alone unless `force`.
 * Different study UID: always start a new unsaved draft.
 * Preserves narrative edits when staying on the same study draft.
 */
export function refreshDraftFromOpenStudy(
  state: AppState,
  opts?: { force?: boolean }
): boolean {
  if (state.reportFormat !== 'openehr') return false;
  const existing = state.openehrReport;
  const nextUid = String(state.openStudy?.studyUid || '').trim();
  const prevUid = String(existing?.studyUid || '').trim();
  const studyChanged = nextUid !== prevUid;
  if (existing?.compositionUid && !studyChanged && !opts?.force) {
    return false;
  }
  const draft = createDraftOpenehrReport(state);
  if (existing && !studyChanged && !existing.compositionUid) {
    copyEuEditorFields(existing, draft);
  }
  state.openehrReport = draft;
  return true;
}

export function resolveEhrSubject(state: AppState): {
  subjectId: string;
  subjectNamespace: string;
} {
  const fromCtx = extractSubjectFromContext(state.lastImagingStudyOpenContext);
  if (fromCtx?.subjectId) return fromCtx;
  const studyUid = String(state.openStudy?.studyUid || '').trim();
  if (studyUid) {
    return { subjectId: studyUid, subjectNamespace: 'dicom-study' };
  }
  const demoPatient = String(seedDefaults().patientId || '').trim();
  if (demoPatient) {
    return { subjectId: demoPatient, subjectNamespace: 'idc' };
  }
  throw new Error('No subject for EHR — open a study or pass patient context');
}

function parseEhrIdFromPayload(data: unknown, locationHeader?: string | null): string {
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const ehrId = obj.ehr_id as { value?: unknown } | string | undefined;
    if (typeof ehrId === 'string' && ehrId.trim()) return ehrId.trim();
    if (ehrId && typeof ehrId === 'object' && ehrId.value) {
      return String(ehrId.value).trim();
    }
    if (typeof obj.ehrId === 'string' && obj.ehrId.trim()) return obj.ehrId.trim();
  }
  const loc = String(locationHeader || '');
  const m = loc.match(/\/ehr\/([^/?#\s]+)/i);
  return m?.[1] ? decodeURIComponent(m[1]).trim() : '';
}

/** GET-or-create EHR for subject (mirrors seed-composition.sh). */
export async function ensureEhrForSubject(opts: {
  subjectId: string;
  subjectNamespace: string;
  ehrbaseUrl?: string;
}): Promise<string> {
  const base = (opts.ehrbaseUrl || resolveEhrbaseUrl()).replace(/\/$/, '');
  const subjectId = String(opts.subjectId || '').trim();
  const subjectNamespace = String(opts.subjectNamespace || '').trim() || 'dicom-study';
  if (!subjectId) throw new Error('ensureEhrForSubject: subjectId required');

  const q = new URLSearchParams({
    subject_id: subjectId,
    subject_namespace: subjectNamespace,
  });
  const getUrl = `${base}/rest/openehr/v1/ehr?${q.toString()}`;
  const getRes = await fetch(getUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (getRes.ok) {
    const data = await getRes.json().catch(() => null);
    const id = parseEhrIdFromPayload(data, getRes.headers.get('Location'));
    if (id) return id;
  }

  const createUrl = `${base}/rest/openehr/v1/ehr?${q.toString()}`;
  const body = {
    _type: 'EHR_STATUS',
    archetype_node_id: 'openEHR-EHR-EHR_STATUS.generic.v1',
    name: { _type: 'DV_TEXT', value: 'EHR Status' },
    subject: { _type: 'PARTY_SELF' },
    is_modifiable: true,
    is_queryable: true,
  };
  const createRes = await fetch(createUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(body),
  });
  if (!createRes.ok && createRes.status !== 409) {
    const text = await createRes.text().catch(() => '');
    throw new Error(
      `EHRbase EHR create ${createRes.status}: ${text.slice(0, 300) || createRes.statusText}`
    );
  }
  const created = await createRes.json().catch(() => null);
  let id = parseEhrIdFromPayload(created, createRes.headers.get('Location'));
  if (!id && (createRes.status === 409 || !createRes.ok)) {
    const retry = await fetch(getUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (retry.ok) {
      const data = await retry.json().catch(() => null);
      id = parseEhrIdFromPayload(data, retry.headers.get('Location'));
    }
  }
  if (!id) throw new Error('EHRbase EHR create: ehr id missing');
  return id;
}

function idcRefsFromState(state: AppState): OpenEhrIdcRef[] {
  const demo = seedDefaults();
  const studyUid = String(state.openStudy?.studyUid || '').trim();
  const live = Boolean(studyUid);
  const ctS3 = live ? undefined : demo.ctS3Prefix || IDC_CT_S3;
  const segS3 = live ? undefined : demo.segS3Prefix || IDC_SEG_S3;
  const series = seriesForState(state);
  const segUid =
    series.find((s) => (s.modality || '').toUpperCase() === 'SEG')
      ?.seriesInstanceUid ||
    state.openStudy?.seriesUid ||
    demo.segSeriesUid ||
    IDC_SEG_SERIES_UID;
  const ctUid =
    series.find((s) => {
      const m = (s.modality || '').toUpperCase();
      return m && m !== 'SEG';
    })?.seriesInstanceUid ||
    demo.ctSeriesUid ||
    IDC_CT_SERIES_UID;
  const refs: OpenEhrIdcRef[] = state.measurements.map((m: ReportMeasurement) => ({
    kind: 'measurement',
    idcId: m.id,
    label: m.quantity,
    value: String(m.value ?? ''),
    units: m.units,
    segmentLabel: m.segmentLabel,
    segmentationSop: m.segmentationSOPInstanceUID || undefined,
    trackingIdentifier: m.trackingIdentifier || undefined,
    seriesInstanceUid: segUid,
    idcS3Uri: segS3,
  }));
  for (const s of state.snapshots) {
    refs.push({
      kind: 'key_image',
      idcId: s.id,
      label: s.filename,
      seriesInstanceUid: ctUid,
      idcS3Uri: ctS3,
      contentType: s.contentType || 'image/png',
    });
  }
  return refs;
}

function mediaFromSnapshots(snapshots: ReportSnapshot[]): OpenEhrMediaFile[] {
  return snapshots.map((s) => ({
    contentName: s.filename,
    content: `idc://snapshot/${s.id}`,
    description: s.detail || '',
    contentType: s.contentType || 'image/png',
  }));
}

/** Build FLAT body from reporting AppState for Sync. */
export function buildFlatFromAppState(
  state: AppState,
  opts?: { templateId?: string; composer?: string }
): Record<string, unknown> {
  const demo = seedDefaults();
  const report = state.openehrReport;
  const templateId =
    opts?.templateId || report?.templateId || demo.templateId || EU_TEMPLATE_ID;
  if (isEuTemplateId(templateId)) {
    return buildEuFlatFromAppState(state, { composer: opts?.composer });
  }
  const prefix = 'imaging_examination_result_report';
  const obs = `${prefix}/imaging_examination_result`;
  const ev = `${obs}/any_event:0`;
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const liveStudy = Boolean(String(state.openStudy?.studyUid || '').trim());
  const studyUid =
    state.openStudy?.studyUid || report?.studyUid || (!liveStudy ? demo.studyUid : '') || '';
  const root =
    (state.openStudy?.dicomwebRoot || '').trim() ||
    (liveStudy ? FAKE_DICOMWEB_ROOT : demo.dicomwebRoot || FAKE_DICOMWEB_ROOT);
  const wado = buildFakeDicomwebUris(studyUid, undefined, root);
  const series = seriesForState(state);
  const idcRefs = idcRefsFromState(state);
  const media = mediaFromSnapshots(state.snapshots);
  const imageDetails = (report?.imageDetailUris || []).filter(Boolean);
  if (!liveStudy && !imageDetails.length) {
    imageDetails.push(demo.ctS3Prefix || IDC_CT_S3, demo.segS3Prefix || IDC_SEG_S3);
  }

  const findings =
    findingsFromMeasurements(state) || report?.findings || '';
  const impression = report?.impression || '';
  const modality =
    report?.modality ||
    series.find((s) => s.modality && s.modality !== 'SEG')?.modality ||
    'CT';
  const bodySite = report?.targetBodySite || bodySiteFromSegCatalog(state) || '';
  const studyDate = report?.studyDate || now;
  const studyName =
    report?.studyName ||
    (studyUid ? `Study ${studyUid}` : 'Imaging examination');
  const studyEndPoint = report?.studyEndPoint || wado.study || wado.root;

  const composer =
    String(opts?.composer || state.userName || '').trim();
  const data: Record<string, unknown> = {
    [`${prefix}/composer|name`]: composer,
    [`${prefix}/context/start_time`]: now,
    [`${prefix}/language|code`]: 'en',
    [`${prefix}/language|terminology`]: 'ISO_639-1',
    [`${prefix}/territory|code`]: 'US',
    [`${prefix}/territory|terminology`]: 'ISO_3166-1',
    [`${prefix}/category|code`]: '433',
    [`${prefix}/category|value`]: 'event',
    [`${prefix}/category|terminology`]: 'openehr',
    [`${obs}/language|code`]: 'en',
    [`${obs}/language|terminology`]: 'ISO_639-1',
    [`${obs}/encoding|code`]: 'UTF-8',
    [`${obs}/encoding|terminology`]: 'IANA_character-sets',
    [`${ev}/study_name`]: studyName,
    [`${ev}/modality:0`]: modality,
    [`${ev}/target_body_site`]: bodySite,
    [`${ev}/study_date`]: studyDate,
    [`${ev}/clinical_indication`]: report?.clinicalIndication || '',
    [`${ev}/clinical_summary`]: report?.clinicalSummary || '',
    [`${ev}/imaging_findings`]: findings,
    [`${ev}/overall_impression`]: impression,
    [`${ev}/comment:0`]: `Synced from reporting UI (${state.measurements.length} measurements, ${state.snapshots.length} snapshots, ${state.anomalies.length} anomalies)`,
    [`${ev}/time`]: now,
    [`${ev}/recommendation:0`]: JSON.stringify(media),
    [`${obs}/study_instance_identifier`]: studyUid,
    [`${obs}/study_description`]: report?.studyDescription || '',
    [`${obs}/study_end_point`]: studyEndPoint,
    [`${obs}/technique_summary`]: JSON.stringify(series),
    [`${obs}/procedure_summary`]: JSON.stringify(idcRefs),
    templateId,
  };

  imageDetails.forEach((uri, i) => {
    data[`${obs}/image_details:${i}`] = uri;
  });

  series.forEach((s, i) => {
    data[`${obs}/technique:${i}`] =
      `${s.modality || ''}|${s.seriesDescription || ''}|${s.numberOfInstances ?? ''}|${s.seriesEndPoint || ''}`;
    data[`${obs}/procedure:${i}`] = s.seriesInstanceUid;
  });

  const anomalies = state.anomalies || [];
  if (anomalies.length) {
    const exam = `${ev}/imaging_examination_of_a_body_structure:0`;
    data[`${exam}/body_structure`] = bodySite || 'Body structure';
    data[`${exam}/imaging_findings`] = findings;
    anomalies.forEach((a, i) => {
      const path = `${exam}/imaging_examination_of_an_anomaly:${i}`;
      data[`${path}/label`] = a.label;
      data[`${path}/type`] = a.type;
      data[`${path}/body_site`] = a.bodySite;
      data[`${path}/imaging_findings`] = a.imagingFindings;
      data[`${path}/comment`] = a.comment;
    });
  }

  return data;
}

export async function createComposition(
  ehrId: string,
  flat: Record<string, unknown>,
  templateId: string = EU_TEMPLATE_ID,
  ehrbaseUrl: string = resolveEhrbaseUrl()
): Promise<{ compositionUid: string; report: OpenEhrReport }> {
  const base = ehrbaseUrl.replace(/\/$/, '');
  const url = `${base}/rest/openehr/v1/ehr/${encodeURIComponent(ehrId)}/composition?templateId=${encodeURIComponent(templateId)}&format=FLAT`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(flat),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `EHRbase create ${res.status}: ${body.slice(0, 300) || res.statusText}`
    );
  }
  const data = (await res.json()) as Record<string, unknown>;
  const loc = res.headers.get('Location') || '';
  const fromLoc = loc.match(/\/composition\/([^/?#]+)/)?.[1] || '';
  const compositionUid =
    compositionVersionUid(data, '') ||
    decodeURIComponent(fromLoc) ||
    '';
  if (!compositionUid) {
    throw new Error('EHRbase create: composition UID missing');
  }
  return {
    compositionUid,
    report: mapFlatComposition(data, ehrId, compositionUid, templateId),
  };
}

export async function updateComposition(
  ehrId: string,
  compositionUid: string,
  flat: Record<string, unknown>,
  templateId: string = EU_TEMPLATE_ID,
  ehrbaseUrl: string = resolveEhrbaseUrl()
): Promise<{ compositionUid: string; report: OpenEhrReport }> {
  const base = ehrbaseUrl.replace(/\/$/, '');
  const objectUid = compositionObjectUid(compositionUid);
  const url = `${base}/rest/openehr/v1/ehr/${encodeURIComponent(ehrId)}/composition/${encodeURIComponent(objectUid)}?templateId=${encodeURIComponent(templateId)}&format=FLAT`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: 'return=representation',
      'If-Match': compositionUid,
    },
    body: JSON.stringify(flat),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `EHRbase update ${res.status}: ${body.slice(0, 300) || res.statusText}`
    );
  }
  const data = (await res.json()) as Record<string, unknown>;
  const nextUid = compositionVersionUid(data, compositionUid);
  return {
    compositionUid: nextUid,
    report: mapFlatComposition(data, ehrId, nextUid, templateId),
  };
}

/** Explicit Sync: ensure EHR, then PUT if compositionUid known, else POST. */
export async function syncAppStateToOpenehr(
  state: AppState,
  location: Location = window.location
): Promise<OpenEhrReport> {
  const ehrbaseUrl = resolveEhrbaseUrl(location);
  const target = resolveCompositionTarget(location);
  const composer = String(state.userName || '').trim();
  if (!composer) {
    throw new Error('Set a user name before Sync to openEHR');
  }

  let ehrId = String(state.openehrReport?.ehrId || target?.ehrId || '').trim();
  if (!ehrId) {
    const subject = resolveEhrSubject(state);
    ehrId = await ensureEhrForSubject({
      subjectId: subject.subjectId,
      subjectNamespace: subject.subjectNamespace,
      ehrbaseUrl,
    });
  }

  const templateId =
    state.openehrReport?.templateId ||
    target?.templateId ||
    EU_TEMPLATE_ID;
  const flat = buildFlatFromAppState(state, { templateId, composer });
  // Strip helper key not part of FLAT (legacy rich builder only)
  delete flat.templateId;

  const existingUid = String(
    state.openehrReport?.compositionUid || ''
  ).trim();
  let report: OpenEhrReport;
  if (existingUid) {
    ({ report } = await updateComposition(
      ehrId,
      existingUid,
      flat,
      templateId,
      ehrbaseUrl
    ));
  } else {
    ({ report } = await createComposition(
      ehrId,
      flat,
      templateId,
      ehrbaseUrl
    ));
  }
  if (!(report.anomalies || []).length && (state.anomalies || []).length) {
    report = await fetchCompositionFlat(
      ehrId,
      report.compositionUid,
      ehrbaseUrl,
      templateId
    );
  }
  return report;
}
