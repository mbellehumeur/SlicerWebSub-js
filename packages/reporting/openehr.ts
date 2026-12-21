/**
 * Fetch/map openEHR FLAT compositions and Sync AppState → EHRbase.
 */
import seedDemo from './deploy/ehrbase/seed-demo.example.json';
import type { AppState, ReportSnapshot } from './hub';
import type { ReportMeasurement } from './seg-catalog';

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
};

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
  const demo = seedDemo as OpenEhrSeedDemo;
  if (!ehrId) ehrId = String(demo.ehrId || '').trim();
  if (!compositionUid) compositionUid = String(demo.compositionUid || '').trim();
  if (!templateId) templateId = String(demo.templateId || '').trim() || RICH_TEMPLATE_ID;
  if (
    !ehrId ||
    !compositionUid ||
    ehrId === 'REPLACE_AFTER_SEED' ||
    compositionUid === 'REPLACE_AFTER_SEED'
  ) {
    return null;
  }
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
  templateId: string = RICH_TEMPLATE_ID
): OpenEhrReport {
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
  };
}

export async function fetchCompositionFlat(
  ehrId: string,
  compositionUid: string,
  ehrbaseUrl: string = resolveEhrbaseUrl(),
  templateId: string = RICH_TEMPLATE_ID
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

export async function loadDemoOpenehrReport(
  location: Location = window.location
): Promise<OpenEhrReport> {
  const target = resolveCompositionTarget(location);
  if (!target) {
    throw new Error(
      'No ehrId/compositionUid (run seed-composition.sh or pass query params)'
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

function seriesForState(state: AppState): OpenEhrSeries[] {
  const demo = seedDefaults();
  const studyUid = state.openStudy?.studyUid || demo.studyUid || '';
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

function idcRefsFromState(state: AppState): OpenEhrIdcRef[] {
  const demo = seedDefaults();
  const ctS3 = demo.ctS3Prefix || IDC_CT_S3;
  const segS3 = demo.segS3Prefix || IDC_SEG_S3;
  const ctUid = demo.ctSeriesUid || IDC_CT_SERIES_UID;
  const segUid = demo.segSeriesUid || IDC_SEG_SERIES_UID;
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
  const templateId = opts?.templateId || demo.templateId || RICH_TEMPLATE_ID;
  const prefix = 'imaging_examination_result_report';
  const obs = `${prefix}/imaging_examination_result`;
  const ev = `${obs}/any_event:0`;
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const studyUid = state.openStudy?.studyUid || demo.studyUid || '';
  const root =
    (state.openStudy?.dicomwebRoot || '').trim() ||
    demo.dicomwebRoot ||
    FAKE_DICOMWEB_ROOT;
  const wado = buildFakeDicomwebUris(studyUid, undefined, root);
  const series = seriesForState(state);
  const idcRefs = idcRefsFromState(state);
  const media = mediaFromSnapshots(state.snapshots);
  const ctS3 = demo.ctS3Prefix || IDC_CT_S3;
  const segS3 = demo.segS3Prefix || IDC_SEG_S3;

  const findings =
    state.measurements
      .map((m) => `${m.segmentLabel || 'segment'}: ${m.quantity}=${m.value} ${m.units}`)
      .join('; ') ||
    state.openehrReport?.findings ||
    '';
  const impression = state.openehrReport?.impression || '';
  const studyName =
    state.openehrReport?.studyName ||
    (studyUid ? `Study ${studyUid}` : 'Imaging examination');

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
    [`${ev}/modality:0`]: 'CT',
    [`${ev}/target_body_site`]: state.openehrReport?.targetBodySite || 'Liver',
    [`${ev}/study_date`]: now,
    [`${ev}/clinical_indication`]:
      state.openehrReport?.clinicalIndication || '',
    [`${ev}/clinical_summary`]: state.openehrReport?.clinicalSummary || '',
    [`${ev}/imaging_findings`]: findings,
    [`${ev}/overall_impression`]: impression,
    [`${ev}/comment:0`]: `Synced from reporting UI (${state.measurements.length} measurements, ${state.snapshots.length} snapshots, ${state.anomalies.length} anomalies)`,
    [`${ev}/time`]: now,
    [`${ev}/recommendation:0`]: JSON.stringify(media),
    [`${obs}/study_instance_identifier`]: studyUid,
    [`${obs}/study_description`]:
      state.openehrReport?.studyDescription || '',
    [`${obs}/study_end_point`]: wado.root,
    [`${obs}/image_details:0`]: ctS3,
    [`${obs}/image_details:1`]: segS3,
    [`${obs}/technique_summary`]: JSON.stringify(series),
    [`${obs}/procedure_summary`]: JSON.stringify(idcRefs),
    templateId,
  };

  series.forEach((s, i) => {
    data[`${obs}/technique:${i}`] =
      `${s.modality || ''}|${s.seriesDescription || ''}|${s.numberOfInstances ?? ''}|${s.seriesEndPoint || ''}`;
    data[`${obs}/procedure:${i}`] = s.seriesInstanceUid;
  });

  const anomalies = state.anomalies || [];
  if (anomalies.length) {
    const exam = `${ev}/imaging_examination_of_a_body_structure:0`;
    data[`${exam}/body_structure`] =
      state.openehrReport?.targetBodySite || 'Liver';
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
  templateId: string = RICH_TEMPLATE_ID,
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
  templateId: string = RICH_TEMPLATE_ID,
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

/** Explicit Sync: PUT if compositionUid known, else POST. */
export async function syncAppStateToOpenehr(
  state: AppState,
  location: Location = window.location
): Promise<OpenEhrReport> {
  const ehrbaseUrl = resolveEhrbaseUrl(location);
  const target = resolveCompositionTarget(location);
  const ehrId = state.openehrReport?.ehrId || target?.ehrId || '';
  if (!ehrId) {
    throw new Error('No EHR id — load a composition or pass ?ehrId=');
  }
  const composer = String(state.userName || '').trim();
  if (!composer) {
    throw new Error('Set a user name before Sync to openEHR');
  }
  const templateId =
    state.openehrReport?.templateId ||
    target?.templateId ||
    RICH_TEMPLATE_ID;
  const flat = buildFlatFromAppState(state, { templateId, composer });
  // Strip helper key not part of FLAT
  delete flat.templateId;

  const existingUid =
    state.openehrReport?.compositionUid || target?.compositionUid || '';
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
