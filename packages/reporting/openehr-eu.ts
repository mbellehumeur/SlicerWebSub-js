/**
 * Imaging report EU — FLAT paths (from EHRbase example) + draft/build/map helpers.
 * Path fixture: openehr/eu-flat-example.json
 * (No runtime import from openehr.ts — avoids circular deps.)
 */
import type { AppState } from './hub';
import type { OpenEhrAnomaly, OpenEhrReport, OpenEhrSeries } from './openehr';

export const EU_TEMPLATE_ID = 'Imaging report EU';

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
  compositionUid: string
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
    templateId: EU_TEMPLATE_ID,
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
    anomalies: [],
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
    impressionDiagnosis: flatGetExact(
      data,
      `${IMP}/imaging_diagnosis:0/problem_diagnosis_name`
    ),
    recommendationText: flatGetExact(
      data,
      `${REC}/recommendation:0/recommendation:0`
    ),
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
  }
  if (String(report.gender || '').trim()) {
    entryLang(data, `${HIST}/gender:0`);
    data[`${HIST}/gender:0/administrative_gender`] = report.gender.trim();
  }

  // Examination — imaging observation (always)
  entryLang(data, IER);
  data[`${EV}/time`] = now;
  // OPT requires EVENT state[at0047] 1..1 — confounding_factors satisfies it.
  data[`${EV}/confounding_factors`] = '';
  setIf(data, `${EV}/study_name`, report.studyName || (studyUid ? `Study ${studyUid}` : 'Imaging examination'));
  setIf(data, `${EV}/modality:0`, report.modality || 'CT');
  setIf(data, `${EV}/target_body_site`, report.targetBodySite);
  setIf(data, `${EV}/study_date`, report.studyDate || now);
  setIf(data, `${EV}/clinical_indication`, report.clinicalIndication);
  setIf(data, `${EV}/clinical_summary`, report.clinicalSummary);
  setIf(data, `${EV}/imaging_findings`, findings);
  setIf(data, `${EV}/comparison_findings`, report.comparisonFindings);
  setIf(data, `${EV}/overall_impression`, report.impression);
  setIf(data, `${EV}/imaging_diagnosis:0`, report.imagingDiagnosis);
  setIf(data, `${EV}/recommendation:0`, report.examRecommendation);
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
    if (snap.detail) {
      data[`${IER}/key_image:${i}/description`] = snap.detail;
    }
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
  }

  // Recommendation section
  if (String(report.recommendationText || '').trim()) {
    entryLang(data, `${REC}/recommendation:0`);
    data[`${REC}/recommendation:0/recommendation:0`] =
      report.recommendationText.trim();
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
  return !t || t === EU_TEMPLATE_ID || /imaging report eu/i.test(t);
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
