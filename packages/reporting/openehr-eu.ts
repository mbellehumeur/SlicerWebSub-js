/**
 * Imaging report EU — FLAT paths (from EHRbase example) + draft/build/map helpers.
 * Path fixture: openehr/eu-flat-example.json
 * (No runtime import from openehr.ts — avoids circular deps.)
 */
import type { AppState } from './hub';
import type {
  OpenEhrAnomaly,
  OpenEhrIdcRef,
  OpenEhrReport,
  OpenEhrSeries,
} from './openehr';
import type { ReportMeasurement } from './seg-catalog';

export const EU_TEMPLATE_ID = 'Imaging report EU 2';
export const EU_TEMPLATE_ID_V1 = 'Imaging report EU';

const FAKE_DICOMWEB_ROOT = 'https://imaging-openehr.fly.dev/fake-dicomweb';

function buildFakeDicomwebUris(
  studyUid: string,
  seriesUid?: string,
  root: string = FAKE_DICOMWEB_ROOT
): { root: string; study: string; series?: string } {
  const base = root.replace(/\/$/, '');
  const study = `${base}/studies/${studyUid}`;
  if (!seriesUid) return { root: base, study };
  return { root: base, study, series: `${study}/series/${seriesUid}` };
}

const ROOT = 'imaging_report';
const HIST = `${ROOT}/history:0`;
const EXAM = `${ROOT}/examination:0`;
const IER = `${EXAM}/imaging_examination_result:0`;
const EV = `${IER}/any_event:0`;
const IMP = `${ROOT}/impression:0`;
const REC = `${ROOT}/recommendation:0`;

/** Extra EU editor fields stored on OpenEhrReport. */
export type OpenEhrEuFields = {
  bodyWeightKg: string;
  heightCm: string;
  pregnancyAssertion: string;
  relevantCondition: string;
  gender: string;
  comparisonFindings: string;
  imagingDiagnosis: string;
  accession: string;
  contrastNote: string;
  impressionDiagnosis: string;
  recommendationText: string;
  followUpRequest: string;
  examRecommendation: string;
};

export const EMPTY_EU_FIELDS: OpenEhrEuFields = {
  bodyWeightKg: '',
  heightCm: '',
  pregnancyAssertion: '',
  relevantCondition: '',
  gender: '',
  comparisonFindings: '',
  imagingDiagnosis: '',
  accession: '',
  contrastNote: '',
  impressionDiagnosis: '',
  recommendationText: '',
  followUpRequest: '',
  examRecommendation: '',
};

export function withEuDefaults(
  partial: Partial<OpenEhrReport & OpenEhrEuFields> &
    Pick<OpenEhrReport, 'compositionUid' | 'ehrId' | 'templateId'>
): OpenEhrReport & OpenEhrEuFields {
  return {
    studyName: '',
    studyDate: '',
    modality: '',
    targetBodySite: '',
    clinicalIndication: '',
    findings: '',
    impression: '',
    comment: '',
    clinicalSummary: '',
    composer: '',
    studyUid: '',
    studyEndPoint: '',
    studyDescription: '',
    imageDetailUris: [],
    series: [],
    idcRefs: [],
    mediaFiles: [],
    anomalies: [],
    ...EMPTY_EU_FIELDS,
    ...partial,
  };
}

function setIf(data: Record<string, unknown>, path: string, value: string): void {
  const v = String(value ?? '').trim();
  if (v) data[path] = v;
}

/** EHRbase DV_DATE_TIME needs ISO-8601; DICOM DA/TM arrives as YYYYMMDD[ HHMMSS]. */
function toOpenEhrDateTime(raw: string, fallback: string): string {
  const v = String(raw || '').trim();
  if (!v) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${v}T00:00:00Z`;
  if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return v;
  const m = v.match(
    /^(\d{4})(\d{2})(\d{2})(?:[ T]?(\d{2})(\d{2})(\d{2})(?:\.\d+)?)?$/
  );
  if (!m) return fallback;
  const [, y, mo, d, hh, mm, ss] = m;
  if (hh) return `${y}-${mo}-${d}T${hh}:${mm}:${ss}Z`;
  return `${y}-${mo}-${d}T00:00:00Z`;
}

function setQty(
  data: Record<string, unknown>,
  magPath: string,
  unitPath: string,
  magnitude: string,
  unit: string
): void {
  const m = String(magnitude ?? '').trim();
  if (!m) return;
  const n = Number(m);
  if (!Number.isFinite(n)) return;
  data[magPath] = n;
  data[unitPath] = unit;
}

function entryLang(
  data: Record<string, unknown>,
  prefix: string
): void {
  data[`${prefix}/language|code`] = 'en';
  data[`${prefix}/language|terminology`] = 'ISO_639-1';
  data[`${prefix}/encoding|code`] = 'UTF-8';
  data[`${prefix}/encoding|terminology`] = 'IANA_character-sets';
}

function flatGetExact(
  data: Record<string, unknown>,
  path: string
): string {
  const v = data[path];
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  return '';
}

const SEG_COMMENT_RE = /seg=(\d+)(?:;sop=([^;]*))?/i;

const PURPOSE_MEASUREMENT = { code: 'at0006', value: 'Measurement' };
const PURPOSE_FINDING = { code: 'at0005', value: 'Finding evidence' };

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

function anomaliesFromEuFlat(data: Record<string, unknown>): OpenEhrAnomaly[] {
  const out: OpenEhrAnomaly[] = [];
  for (let i = 0; i < 64; i++) {
    const prefix = `${IER}/lesion_anomaly:${i}`;
    const label = flatGetExact(data, `${prefix}/label`);
    const type = flatGetExact(data, `${prefix}/type`);
    const bodySite = flatGetExact(data, `${prefix}/body_site`);
    const imagingFindings = flatGetExact(data, `${prefix}/imaging_findings`);
    const comment = flatGetExact(data, `${prefix}/comment`);
    if (!label && !type && !bodySite && !imagingFindings && !comment) break;
    const parsed = parseAnomalyComment(comment);
    out.push({
      id: anomalyId(parsed.segmentNumber, parsed.segmentationSop, i),
      label,
      type,
      bodySite,
      imagingFindings,
      comment,
      segmentNumber: parsed.segmentNumber,
      segmentationSop: parsed.segmentationSop,
    });
  }
  return out;
}

function parseMeasurementText(raw: string): { value: string; units: string } {
  const v = String(raw || '').trim();
  const m = v.match(/^(-?\d+(?:\.\d+)?)\s*(.*)$/);
  if (!m) return { value: v, units: '' };
  return { value: m[1], units: String(m[2] || '').trim() };
}

function selectionHasContent(
  data: Record<string, unknown>,
  prefix: string
): boolean {
  return Boolean(
    flatGetExact(data, `${prefix}/anchor_identifier`) ||
      flatGetExact(data, `${prefix}/study_instance_uid|id`) ||
      flatGetExact(data, `${prefix}/series_instance_uid|id`) ||
      flatGetExact(data, `${prefix}/measurement:0/measurement_name`) ||
      flatGetExact(data, `${prefix}/instance:0/sop_instance_uid|id`)
  );
}

/** Restore imaging_selection measurements as IDC refs for report/UI round-trip. */
function measurementsFromEuFlat(
  data: Record<string, unknown>,
  anomalies: OpenEhrAnomaly[]
): OpenEhrIdcRef[] {
  const out: OpenEhrIdcRef[] = [];
  for (let sel = 0; sel < 32; sel++) {
    const prefix = `${IER}/imaging_selection:${sel}`;
    if (!selectionHasContent(data, prefix)) break;
    const seriesUid = flatGetExact(data, `${prefix}/series_instance_uid|id`);
    const instances: Array<{ sop: string; segmentNumber: number | null }> = [];
    for (let i = 0; i < 32; i++) {
      const sop = flatGetExact(
        data,
        `${prefix}/instance:${i}/sop_instance_uid|id`
      );
      const segRaw = flatGetExact(
        data,
        `${prefix}/instance:${i}/segment_number:0`
      );
      if (!sop && !segRaw) break;
      const seg = Number(segRaw);
      instances.push({
        sop,
        segmentNumber: Number.isFinite(seg) ? seg : null,
      });
    }
    for (let i = 0; i < 64; i++) {
      const mp = `${prefix}/measurement:${i}`;
      const name = flatGetExact(data, `${mp}/measurement_name`);
      const mag = flatGetExact(data, `${mp}/value/quantity_value|magnitude`);
      const unit = flatGetExact(data, `${mp}/value/quantity_value|unit`);
      const text = flatGetExact(data, `${mp}/value/text_value`);
      if (!name && !mag && !text) break;
      const parsed = mag
        ? { value: mag, units: unit }
        : parseMeasurementText(text);
      const inst = instances[i] || instances[0];
      let segmentNumber = inst?.segmentNumber ?? null;
      let sop = String(inst?.sop || '').trim();
      let segmentLabel = '';
      if (segmentNumber == null) {
        const hit = anomalies.find(
          (a) =>
            a.segmentNumber != null &&
            parsed.value &&
            String(a.imagingFindings || '').includes(parsed.value)
        );
        if (hit) {
          segmentNumber = hit.segmentNumber;
          sop = sop || hit.segmentationSop;
          segmentLabel = hit.label;
        }
      } else {
        const hit = anomalies.find((a) => a.segmentNumber === segmentNumber);
        if (hit) {
          sop = sop || hit.segmentationSop;
          segmentLabel = hit.label;
        }
      }
      out.push({
        kind: 'measurement',
        idcId: `selection:${sel}:${i}:${name || 'measurement'}`,
        label: name || 'measurement',
        value: parsed.value,
        units: parsed.units,
        segmentLabel: segmentLabel || undefined,
        segmentNumber,
        segmentationSop: sop || undefined,
        trackingIdentifier: segmentLabel || name || undefined,
        seriesInstanceUid: seriesUid || undefined,
      });
    }
  }
  return out;
}

/** EHRbase FLAT DV_URI / DV_MULTIMEDIA content: scheme URI, no JSON or spaces. */
function isOpenEhrUri(value: string): boolean {
  const v = String(value || '').trim();
  if (!v || /[\s{}"\[\]\\]/.test(v)) return false;
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(v);
}

function catalogSeriesUid(inst: {
  seriesInstanceUID?: string;
  sourceSeriesInstanceUID?: string;
}): string {
  return (
    String(inst.seriesInstanceUID || '').trim() ||
    String(inst.sourceSeriesInstanceUID || '').trim()
  );
}

function seriesUidForSop(state: AppState, sop: string): string {
  const want = String(sop || '').trim();
  if (want) {
    for (const inst of state.segCatalog?.segmentations || []) {
      if (String(inst.sopInstanceUID || '').trim() === want) {
        const uid = catalogSeriesUid(inst);
        if (uid) return uid;
      }
    }
  }
  for (const inst of state.segCatalog?.segmentations || []) {
    const uid = catalogSeriesUid(inst);
    if (uid) return uid;
  }
  const reportSeries = state.openehrReport?.series || [];
  const seg = reportSeries.find(
    (s) => String(s.modality || '').toUpperCase() === 'SEG'
  );
  return (
    String(seg?.seriesInstanceUid || '').trim() ||
    String(state.openStudy?.seriesUid || '').trim() ||
    String(reportSeries[0]?.seriesInstanceUid || '').trim()
  );
}

function seriesMeta(
  state: AppState,
  seriesUid: string
): { modality: string; endPoint: string } {
  const series = state.openehrReport?.series || [];
  const hit = series.find((s) => s.seriesInstanceUid === seriesUid);
  return {
    modality: String(hit?.modality || '').trim(),
    endPoint: String(hit?.seriesEndPoint || '').trim(),
  };
}

type SelectionBucket = {
  seriesUid: string;
  measurements: ReportMeasurement[];
  anomalies: OpenEhrAnomaly[];
};

function selectionBuckets(state: AppState): SelectionBucket[] {
  const buckets = new Map<string, SelectionBucket>();
  const ensure = (seriesUid: string): SelectionBucket => {
    const key = seriesUid || '_study';
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { seriesUid, measurements: [], anomalies: [] };
      buckets.set(key, bucket);
    }
    return bucket;
  };
  for (const m of state.measurements || []) {
    ensure(seriesUidForSop(state, m.segmentationSOPInstanceUID)).measurements.push(m);
  }
  for (const a of state.anomalies || []) {
    if (!a.segmentationSop && a.segmentNumber == null) continue;
    ensure(seriesUidForSop(state, a.segmentationSop)).anomalies.push(a);
  }
  return [...buckets.values()];
}

function writeCodedLocal(
  data: Record<string, unknown>,
  path: string,
  code: string,
  value: string
): void {
  data[`${path}|code`] = code;
  data[`${path}|value`] = value;
  data[`${path}|terminology`] = 'local';
}

function writeImagingSelections(
  data: Record<string, unknown>,
  state: AppState,
  opts: { studyUid: string; studyEndPoint: string; modality: string }
): void {
  const studyUid = String(opts.studyUid || '').trim();
  if (!studyUid) return;
  const buckets = selectionBuckets(state);
  buckets.forEach((bucket, selIdx) => {
    const prefix = `${IER}/imaging_selection:${selIdx}`;
    const seriesUid = bucket.seriesUid;
    const meta = seriesMeta(state, seriesUid);
    const anchor = seriesUid ? `series-${seriesUid}` : `study-${studyUid}`;
    data[`${prefix}/anchor_identifier`] = anchor;
    data[`${prefix}/label`] = seriesUid
      ? `Series ${seriesUid}`
      : `Study ${studyUid}`;
    const purpose =
      bucket.measurements.length > 0 ? PURPOSE_MEASUREMENT : PURPOSE_FINDING;
    writeCodedLocal(data, `${prefix}/selection_purpose`, purpose.code, purpose.value);
    data[`${prefix}/study_instance_uid|id`] = studyUid;
    if (seriesUid) {
      data[`${prefix}/series_instance_uid|id`] = seriesUid;
    }
    setIf(data, `${prefix}/modality`, meta.modality || opts.modality);
    const retrieve =
      meta.endPoint ||
      (seriesUid
        ? `${opts.studyEndPoint.replace(/\/$/, '')}/series/${seriesUid}`
        : opts.studyEndPoint);
    setIf(data, `${prefix}/retrieve_uri:0`, retrieve);

    const instances: Array<{ sop: string; segmentNumber: number | null }> = [];
    const seen = new Set<string>();
    const pushInst = (sop: string, segmentNumber: number | null) => {
      const id = String(sop || '').trim();
      if (!id || !seriesUid) return;
      const key = `${id}:${segmentNumber ?? ''}`;
      if (seen.has(key)) return;
      seen.add(key);
      instances.push({ sop: id, segmentNumber });
    };
    bucket.measurements.forEach((m) =>
      pushInst(m.segmentationSOPInstanceUID, m.segmentNumber)
    );
    bucket.anomalies.forEach((a) => pushInst(a.segmentationSop, a.segmentNumber));
    instances.forEach((inst, i) => {
      data[`${prefix}/instance:${i}/sop_instance_uid|id`] = inst.sop;
      if (inst.segmentNumber != null) {
        data[`${prefix}/instance:${i}/segment_number:0`] = inst.segmentNumber;
      }
    });

    bucket.measurements.forEach((m, i) => {
      const mp = `${prefix}/measurement:${i}`;
      setIf(
        data,
        `${mp}/measurement_name`,
        m.quantity || m.segmentLabel || m.id
      );
      const n = Number(m.value);
      if (Number.isFinite(n) && String(m.units || '').trim()) {
        data[`${mp}/value/quantity_value|magnitude`] = n;
        data[`${mp}/value/quantity_value|unit`] = m.units;
      } else if (String(m.value ?? '').trim()) {
        data[`${mp}/value/text_value`] = `${m.value}${m.units ? ` ${m.units}` : ''}`;
      }
    });

    if (selIdx === 0 && state.sceneDoc) {
      // Scene is provenance only. EHRbase FLAT treats DV_MULTIMEDIA content as a
      // URI; embedding the scene JSON document 500s.
      const sceneUri = String(state.sceneDoc.blobBase || '').trim();
      data[`${prefix}/source_scene/scene_format`] = 'mrson 0';
      if (isOpenEhrUri(sceneUri)) {
        data[`${prefix}/source_scene/scene_uri`] = sceneUri;
        data[`${prefix}/source_scene/scene_file/content_name`] = 'scene.json';
        data[`${prefix}/source_scene/scene_file/content`] = sceneUri;
        data[`${prefix}/source_scene/scene_file/content|mediatype`] =
          'application/json';
        data[`${prefix}/source_scene/scene_file/content|size`] = Math.max(
          1,
          sceneUri.length
        );
      }
      Object.keys(state.sceneDoc.nodes || {}).forEach((nodeId, i) => {
        data[`${prefix}/source_scene/scene_node_identifier:${i}`] = nodeId;
      });
    }
  });
}

function flatGetSuffix(
  data: Record<string, unknown>,
  suffix: string
): string {
  const want = suffix.toLowerCase();
  for (const [k, v] of Object.entries(data)) {
    if (typeof v !== 'string' && typeof v !== 'number') continue;
    if (k.toLowerCase().endsWith(want) || k.toLowerCase().endsWith(want.toLowerCase())) {
      return String(v);
    }
  }
  // try includes for identifier paths
  for (const [k, v] of Object.entries(data)) {
    if (typeof v !== 'string' && typeof v !== 'number') continue;
    if (k.toLowerCase().includes(want)) return String(v);
  }
  return '';
}

/** Map EHRbase FLAT (EU template) → report model. */
export function mapEuFlatComposition(
  data: Record<string, unknown>,
  ehrId: string,
  compositionUid: string,
  templateId: string = EU_TEMPLATE_ID
): OpenEhrReport & OpenEhrEuFields {
  const studyUid =
    flatGetExact(
      data,
      `${IER}/study_instance_identifier/identifier_value|id`
    ) || flatGetSuffix(data, 'study_instance_identifier/identifier_value|id');
  const studyEndPoint =
    flatGetExact(data, `${IER}/study_end_point/text_value`) ||
    flatGetSuffix(data, 'study_end_point/text_value');
  const series: OpenEhrSeries[] = [];
  for (let i = 0; i < 32; i++) {
    const uid = flatGetExact(
      data,
      `${IER}/imaging_series:${i}/series_instance_identifier|id`
    );
    if (!uid) break;
    series.push({
      seriesInstanceUid: uid,
      modality: flatGetExact(data, `${IER}/imaging_series:${i}/modality`),
      seriesEndPoint:
        flatGetExact(
          data,
          `${IER}/imaging_series:${i}/series_end_point:0/uri_value`
        ) ||
        flatGetExact(
          data,
          `${IER}/imaging_series:${i}/series_end_point/text_value`
        ),
    });
  }
  const imageDetailUris: string[] = [];
  for (let i = 0; i < 16; i++) {
    const u = flatGetExact(data, `${IER}/image_details:${i}`);
    if (!u) break;
    imageDetailUris.push(u);
  }
  const mediaFiles = [];
  for (let i = 0; i < 16; i++) {
    const name = flatGetExact(data, `${IER}/key_image:${i}/content_name`);
    const content = flatGetExact(data, `${IER}/key_image:${i}/content`);
    if (!name && !content) break;
    mediaFiles.push({
      contentName: name || `key-image-${i}`,
      content: content || '',
      description: flatGetExact(data, `${IER}/key_image:${i}/description`),
      contentType:
        flatGetExact(data, `${IER}/key_image:${i}/content|mediatype`) ||
        'image/png',
    });
  }
  const anomalies = anomaliesFromEuFlat(data);

  const weightMag = flatGetExact(
    data,
    `${HIST}/body_weight:0/any_event:0/weight|magnitude`
  );
  const heightMag = flatGetExact(
    data,
    `${HIST}/height_length:0/any_event:0/height_length|magnitude`
  );

  return withEuDefaults({
    compositionUid,
    ehrId,
    templateId: String(
      data['_template_id'] ||
        data['ctx/template_id'] ||
        templateId ||
        EU_TEMPLATE_ID
    ).trim() || EU_TEMPLATE_ID,
    composer: flatGetExact(data, `${ROOT}/composer|name`),
    studyName: flatGetExact(data, `${EV}/study_name`),
    studyDate: flatGetExact(data, `${EV}/study_date`),
    modality: flatGetExact(data, `${EV}/modality:0`),
    targetBodySite: flatGetExact(data, `${EV}/target_body_site`),
    clinicalIndication: flatGetExact(data, `${EV}/clinical_indication`),
    findings: flatGetExact(data, `${EV}/imaging_findings`),
    impression: flatGetExact(data, `${EV}/overall_impression`),
    clinicalSummary: flatGetExact(data, `${EV}/clinical_summary`),
    comment: flatGetExact(data, `${EV}/comment:0`),
    studyUid,
    studyEndPoint,
    studyDescription: flatGetExact(data, `${IER}/study_description`),
    imageDetailUris,
    series,
    mediaFiles,
    idcRefs: measurementsFromEuFlat(data, anomalies),
    anomalies,
    bodyWeightKg: weightMag,
    heightCm: heightMag,
    pregnancyAssertion:
      flatGetExact(
        data,
        `${HIST}/pregnancy_assertion:0/pregnancy_assertion|value`
      ) ||
      flatGetExact(data, `${HIST}/pregnancy_assertion:0/comment`),
    relevantCondition: flatGetExact(
      data,
      `${HIST}/relevant_condition:0/problem_diagnosis_name`
    ),
    gender:
      flatGetExact(data, `${HIST}/gender:0/administrative_gender`) ||
      flatGetExact(data, `${HIST}/gender:0/gender_identity`),
    comparisonFindings: flatGetExact(data, `${EV}/comparison_findings`),
    imagingDiagnosis: flatGetExact(data, `${EV}/imaging_diagnosis:0`),
    accession: flatGetExact(
      data,
      `${IER}/examination_request_details:0/receiver_order_identifier/identifier_value|id`
    ),
    contrastNote:
      flatGetExact(data, `${EXAM}/contrast_administration:0/comment`) ||
      flatGetExact(
        data,
        `${EXAM}/contrast_administration:0/medication_item`
      ),
    impressionDiagnosis:
      flatGetExact(data, `${IMP}/imaging_diagnosis:0/problem_diagnosis_name`) ||
      flatGetExact(data, `${EV}/imaging_diagnosis:0`),
    recommendationText:
      flatGetExact(data, `${REC}/recommendation:0/recommendation:0`) ||
      flatGetExact(data, `${EV}/recommendation:0`),
    followUpRequest:
      flatGetExact(data, `${REC}/follow-up_request:0/narrative`) ||
      flatGetExact(
        data,
        `${REC}/follow-up_request:0/current_activity:0/description`
      ),
    examRecommendation: flatGetExact(data, `${EV}/recommendation:0`),
  });
}

/** Build minimal valid EU FLAT from AppState + report fields. */
export function buildEuFlatFromAppState(
  state: AppState,
  opts?: { composer?: string }
): Record<string, unknown> {
  const report = (state.openehrReport || withEuDefaults({
    compositionUid: '',
    ehrId: '',
    templateId: EU_TEMPLATE_ID,
  })) as OpenEhrReport & OpenEhrEuFields;
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const composer = String(opts?.composer || state.userName || report.composer || '').trim();
  const studyUid =
    String(state.openStudy?.studyUid || report.studyUid || '').trim();
  const root =
    (state.openStudy?.dicomwebRoot || '').trim() ||
    report.studyEndPoint.replace(/\/studies\/.*$/, '') ||
    FAKE_DICOMWEB_ROOT;
  const wado = studyUid
    ? buildFakeDicomwebUris(studyUid, undefined, root.replace(/\/$/, ''))
    : { root: root.replace(/\/$/, ''), study: '' };

  const measFindings = (state.measurements || [])
    .map(
      (m) =>
        `${m.segmentLabel || 'segment'}: ${m.quantity}=${m.value} ${m.units}`
    )
    .join('; ');
  const anomalyFindings = (state.anomalies || [])
    .map(
      (a: OpenEhrAnomaly) =>
        [a.label, a.type, a.bodySite, a.imagingFindings]
          .filter(Boolean)
          .join(' — ')
    )
    .filter(Boolean)
    .join('; ');
  const findings =
    measFindings ||
    anomalyFindings ||
    report.findings ||
    '';

  const data: Record<string, unknown> = {
    [`${ROOT}/composer|name`]: composer || 'Reporter',
    [`${ROOT}/language|code`]: 'en',
    [`${ROOT}/language|terminology`]: 'ISO_639-1',
    [`${ROOT}/territory|code`]: 'US',
    [`${ROOT}/territory|terminology`]: 'ISO_3166-1',
    [`${ROOT}/category|code`]: '433',
    [`${ROOT}/category|value`]: 'event',
    [`${ROOT}/category|terminology`]: 'openehr',
    [`${ROOT}/context/start_time`]: now,
    [`${ROOT}/context/setting|code`]: '228',
    [`${ROOT}/context/setting|value`]: 'primary medical care',
    [`${ROOT}/context/setting|terminology`]: 'openehr',
  };

  // History (optional entries only when filled)
  if (String(report.bodyWeightKg || '').trim()) {
    entryLang(data, `${HIST}/body_weight:0`);
    setQty(
      data,
      `${HIST}/body_weight:0/any_event:0/weight|magnitude`,
      `${HIST}/body_weight:0/any_event:0/weight|unit`,
      report.bodyWeightKg,
      'kg'
    );
    data[`${HIST}/body_weight:0/any_event:0/time`] = now;
  }
  if (String(report.heightCm || '').trim()) {
    entryLang(data, `${HIST}/height_length:0`);
    setQty(
      data,
      `${HIST}/height_length:0/any_event:0/height_length|magnitude`,
      `${HIST}/height_length:0/any_event:0/height_length|unit`,
      report.heightCm,
      'cm'
    );
    data[`${HIST}/height_length:0/any_event:0/time`] = now;
  }
  if (String(report.pregnancyAssertion || '').trim()) {
    entryLang(data, `${HIST}/pregnancy_assertion:0`);
    data[`${HIST}/pregnancy_assertion:0/pregnancy_assertion|value`] =
      report.pregnancyAssertion.trim();
    data[`${HIST}/pregnancy_assertion:0/time`] = now;
  }
  if (String(report.relevantCondition || '').trim()) {
    entryLang(data, `${HIST}/relevant_condition:0`);
    data[`${HIST}/relevant_condition:0/problem_diagnosis_name`] =
      report.relevantCondition.trim();
    data[`${HIST}/relevant_condition:0/last_updated`] = now;
  }
  if (String(report.gender || '').trim()) {
    entryLang(data, `${HIST}/gender:0`);
    data[`${HIST}/gender:0/administrative_gender`] = report.gender.trim();
    data[`${HIST}/gender:0/last_updated`] = now;
  }

  // Examination — imaging observation (always)
  entryLang(data, IER);
  data[`${EV}/time`] = now;
  // OPT requires EVENT state[at0047] 1..1 — confounding_factors satisfies it.
  data[`${EV}/confounding_factors`] = '';
  setIf(data, `${EV}/study_name`, report.studyName || (studyUid ? `Study ${studyUid}` : 'Imaging examination'));
  setIf(data, `${EV}/modality:0`, report.modality || 'CT');
  setIf(data, `${EV}/target_body_site`, report.targetBodySite);
  setIf(data, `${EV}/study_date`, toOpenEhrDateTime(report.studyDate, now));
  setIf(data, `${EV}/clinical_indication`, report.clinicalIndication);
  setIf(data, `${EV}/clinical_summary`, report.clinicalSummary);
  setIf(data, `${EV}/imaging_findings`, findings);
  setIf(data, `${EV}/comparison_findings`, report.comparisonFindings);
  setIf(data, `${EV}/overall_impression`, report.impression);
  setIf(
    data,
    `${EV}/comment:0`,
    report.comment ||
      `Synced from reporting UI (${state.measurements.length} measurements, ${state.anomalies.length} anomalies)`
  );

  if (studyUid) {
    data[`${IER}/study_instance_identifier/identifier_value|id`] = studyUid;
  }
  setIf(data, `${IER}/study_description`, report.studyDescription);
  setIf(
    data,
    `${IER}/study_end_point/text_value`,
    report.studyEndPoint || wado.study || wado.root
  );
  setIf(
    data,
    `${IER}/examination_request_details:0/receiver_order_identifier/identifier_value|id`,
    report.accession
  );

  const series =
    report.series?.length
      ? report.series
      : [];
  series.forEach((s, i) => {
    if (!s.seriesInstanceUid) return;
    data[`${IER}/imaging_series:${i}/series_instance_identifier|id`] =
      s.seriesInstanceUid;
    setIf(data, `${IER}/imaging_series:${i}/modality`, s.modality || '');
    if (s.seriesEndPoint) {
      data[`${IER}/imaging_series:${i}/series_end_point:0/uri_value`] =
        s.seriesEndPoint;
    }
    setIf(
      data,
      `${IER}/imaging_series:${i}/series_description`,
      s.seriesDescription || ''
    );
  });

  (report.imageDetailUris || []).forEach((uri, i) => {
    setIf(data, `${IER}/image_details:${i}`, uri);
  });

  (state.snapshots || []).forEach((snap, i) => {
    data[`${IER}/key_image:${i}/content_name`] = snap.filename || `snapshot-${i}`;
    data[`${IER}/key_image:${i}/content`] = `idc://snapshot/${snap.id}`;
    data[`${IER}/key_image:${i}/content|mediatype`] =
      snap.contentType || 'image/png';
    data[`${IER}/key_image:${i}/content|size`] = Math.max(
      1,
      Math.floor(((snap.dataBase64 || '').length * 3) / 4)
    );
    if (snap.detail) {
      data[`${IER}/key_image:${i}/description`] = snap.detail;
    }
  });

  (state.anomalies || []).forEach((a, i) => {
    const path = `${IER}/lesion_anomaly:${i}`;
    setIf(data, `${path}/label`, a.label);
    setIf(data, `${path}/type`, a.type);
    setIf(data, `${path}/body_site`, a.bodySite);
    setIf(data, `${path}/imaging_findings`, a.imagingFindings);
    setIf(data, `${path}/comment`, a.comment);
  });

  writeImagingSelections(data, state, {
    studyUid,
    studyEndPoint: report.studyEndPoint || wado.study || wado.root,
    modality: report.modality || 'CT',
  });

  if (String(report.contrastNote || '').trim()) {
    entryLang(data, `${EXAM}/contrast_administration:0`);
    data[`${EXAM}/contrast_administration:0/ism_transition/current_state|code`] =
      '245';
    data[`${EXAM}/contrast_administration:0/ism_transition/current_state|value`] =
      'active';
    data[
      `${EXAM}/contrast_administration:0/ism_transition/current_state|terminology`
    ] = 'openehr';
    data[`${EXAM}/contrast_administration:0/medication_item`] =
      report.contrastNote.trim();
    data[`${EXAM}/contrast_administration:0/time`] = now;
  }

  // Impression section
  if (String(report.impressionDiagnosis || '').trim()) {
    entryLang(data, `${IMP}/imaging_diagnosis:0`);
    data[`${IMP}/imaging_diagnosis:0/problem_diagnosis_name`] =
      report.impressionDiagnosis.trim();
    data[`${IMP}/imaging_diagnosis:0/last_updated`] = now;
  }

  // Recommendation section
  if (String(report.recommendationText || '').trim()) {
    entryLang(data, `${REC}/recommendation:0`);
    data[`${REC}/recommendation:0/recommendation:0`] =
      report.recommendationText.trim();
    data[`${REC}/recommendation:0/last_updated`] = now;
  }
  if (String(report.followUpRequest || '').trim()) {
    entryLang(data, `${REC}/follow-up_request:0`);
    data[`${REC}/follow-up_request:0/narrative`] =
      report.followUpRequest.trim();
    data[`${REC}/follow-up_request:0/current_activity:0/timing`] = 'R1';
    data[`${REC}/follow-up_request:0/current_activity:0/timing|formalism`] =
      'timing';
    data[`${REC}/follow-up_request:0/current_activity:0/action_archetype_id`] =
      'openEHR-EHR-ACTION\\.service_request\\.v[0-9].*';
    data[`${REC}/follow-up_request:0/current_activity:0/description`] =
      report.followUpRequest.trim();
  }

  return data;
}

export function isEuTemplateId(templateId: string | undefined | null): boolean {
  const t = String(templateId || '').trim();
  return (
    !t ||
    t === EU_TEMPLATE_ID ||
    t === EU_TEMPLATE_ID_V1 ||
    /imaging report eu/i.test(t)
  );
}

/** Preserve EU editor fields when refreshing study DICOM onto a draft. */
export function copyEuEditorFields(
  from: OpenEhrReport | null | undefined,
  to: OpenEhrReport & OpenEhrEuFields
): void {
  if (!from) return;
  const f = from as OpenEhrReport & Partial<OpenEhrEuFields>;
  to.clinicalIndication = f.clinicalIndication || to.clinicalIndication;
  to.impression = f.impression || to.impression;
  to.clinicalSummary = f.clinicalSummary || to.clinicalSummary;
  to.findings = f.findings || to.findings;
  const keep = (prev: string | undefined, next: string): string =>
    String(prev || '').trim() ? String(prev) : next;
  to.bodyWeightKg = keep(f.bodyWeightKg, to.bodyWeightKg);
  to.heightCm = keep(f.heightCm, to.heightCm);
  to.pregnancyAssertion = keep(f.pregnancyAssertion, to.pregnancyAssertion);
  to.relevantCondition = keep(f.relevantCondition, to.relevantCondition);
  to.gender = keep(f.gender, to.gender);
  to.comparisonFindings = keep(f.comparisonFindings, to.comparisonFindings);
  to.imagingDiagnosis = keep(f.imagingDiagnosis, to.imagingDiagnosis);
  to.accession = keep(f.accession, to.accession);
  to.contrastNote = keep(f.contrastNote, to.contrastNote);
  to.impressionDiagnosis = keep(f.impressionDiagnosis, to.impressionDiagnosis);
  to.recommendationText = keep(f.recommendationText, to.recommendationText);
  to.followUpRequest = keep(f.followUpRequest, to.followUpRequest);
  to.examRecommendation = keep(f.examRecommendation, to.examRecommendation);
  if ((f.anomalies || []).length && !(to.anomalies || []).length) {
    to.anomalies = (f.anomalies || []).map((a) => ({ ...a }));
  }
}
