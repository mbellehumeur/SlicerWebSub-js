/**
 * DICOM / ImagingStudy metadata for OHIF STATUS (`reportMeta` + enriched study).
 * Reporting uses this to prefill unsaved EU draft fields.
 */

const DCM = 'http://dicom.nema.org/resources/ontology/DCM';

export type ReportMeta = {
  accessionNumber?: string;
  studyDate?: string;
  studyTime?: string;
  studyDescription?: string;
  studyId?: string;
  patientId?: string;
  patientName?: string;
  patientSex?: string;
  patientWeightKg?: number;
  patientSizeM?: number;
  bodyPartExamined?: string;
  reasonForStudy?: string;
  requestedProcedureDescription?: string;
  clinicalIndication?: string;
  contrastBolusAgent?: string;
  pregnancyStatus?: string;
  institutionName?: string;
  referringPhysicianName?: string;
  modality?: string;
  series?: Array<{
    uid: string;
    number?: number;
    description?: string;
    modality?: string;
    numberOfInstances?: number;
  }>;
};

export type DicomStudyLike = {
  StudyInstanceUID?: string;
  StudyDescription?: string;
  StudyDate?: string;
  StudyTime?: string;
  AccessionNumber?: string;
  StudyID?: string;
  PatientID?: string;
  PatientName?: unknown;
  PatientSex?: string;
  PatientWeight?: unknown;
  PatientSize?: unknown;
  ModalitiesInStudy?: unknown;
  series?: Array<{
    SeriesInstanceUID?: string;
    SeriesNumber?: unknown;
    SeriesDescription?: string;
    Modality?: string;
    instances?: Array<Record<string, unknown>>;
    numImageFrames?: number;
  }>;
};

export type GetDicomStudy = (
  studyUID: string
) => DicomStudyLike | undefined | null;

function dicomText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  if (Array.isArray(value) && value.length) return dicomText(value[0]);
  if (typeof value === 'object') {
    const obj = value as { Alphabetic?: unknown; Value?: unknown };
    if (obj.Alphabetic != null) return dicomText(obj.Alphabetic);
    if (obj.Value != null) return dicomText(obj.Value);
  }
  return '';
}

function dicomNumber(value: unknown): number | undefined {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isFinite(n) ? n : undefined;
}

function put(
  out: ReportMeta,
  key: keyof ReportMeta,
  value: string | number | undefined
): void {
  if (value == null) return;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return;
    (out as Record<string, unknown>)[key] = text;
    return;
  }
  if (!Number.isFinite(value)) return;
  (out as Record<string, unknown>)[key] = value;
}

export function compactReportMeta(
  meta: ReportMeta | null | undefined
): ReportMeta | null {
  if (!meta || typeof meta !== 'object') return null;
  const out: ReportMeta = {};
  for (const [key, value] of Object.entries(meta)) {
    if (value == null) continue;
    if (typeof value === 'string' && !value.trim()) continue;
    if (Array.isArray(value) && !value.length) continue;
    (out as Record<string, unknown>)[key] = value;
  }
  return Object.keys(out).length ? out : null;
}

function firstImagingInstance(study: DicomStudyLike): Record<string, unknown> | null {
  const seriesList = Array.isArray(study.series) ? study.series : [];
  for (const series of seriesList) {
    const modality = String(series.Modality || '').trim().toUpperCase();
    if (modality === 'SEG' || modality === 'SR' || modality === 'PR') continue;
    const inst = series.instances?.[0];
    if (inst && typeof inst === 'object') {
      return { ...series, ...inst };
    }
    return series as unknown as Record<string, unknown>;
  }
  const fallback = seriesList[0]?.instances?.[0];
  return fallback && typeof fallback === 'object' ? fallback : null;
}

export function reportMetaFromDicomStudy(
  study: DicomStudyLike | null | undefined
): ReportMeta | null {
  if (!study || typeof study !== 'object') return null;
  const inst = firstImagingInstance(study) || {};
  const src = { ...study, ...inst } as Record<string, unknown>;
  const out: ReportMeta = {};
  put(out, 'accessionNumber', dicomText(src.AccessionNumber));
  put(out, 'studyDate', dicomText(src.StudyDate));
  put(out, 'studyTime', dicomText(src.StudyTime));
  put(out, 'studyDescription', dicomText(src.StudyDescription));
  put(out, 'studyId', dicomText(src.StudyID));
  put(out, 'patientId', dicomText(src.PatientID));
  put(out, 'patientName', dicomText(src.PatientName));
  put(out, 'patientSex', dicomText(src.PatientSex));
  const weight = dicomNumber(src.PatientWeight);
  if (weight != null) put(out, 'patientWeightKg', weight);
  const size = dicomNumber(src.PatientSize);
  if (size != null) put(out, 'patientSizeM', size);
  put(out, 'bodyPartExamined', dicomText(src.BodyPartExamined));
  put(out, 'reasonForStudy', dicomText(src.ReasonForStudy));
  put(
    out,
    'requestedProcedureDescription',
    dicomText(src.RequestedProcedureDescription)
  );
  put(
    out,
    'clinicalIndication',
    dicomText(src.ReasonForTheRequestedProcedure ?? src.ReasonForRequestedProcedure)
  );
  put(out, 'contrastBolusAgent', dicomText(src.ContrastBolusAgent));
  put(out, 'pregnancyStatus', dicomText(src.PregnancyStatus));
  put(out, 'institutionName', dicomText(src.InstitutionName));
  put(out, 'referringPhysicianName', dicomText(src.ReferringPhysicianName));
  put(
    out,
    'modality',
    dicomText(src.Modality) ||
      dicomText(
        Array.isArray(study.ModalitiesInStudy)
          ? study.ModalitiesInStudy[0]
          : study.ModalitiesInStudy
      )
  );

  const series = (Array.isArray(study.series) ? study.series : [])
    .map(s => {
      const uid = String(s.SeriesInstanceUID || '').trim();
      if (!uid) return null;
      const entry: NonNullable<ReportMeta['series']>[number] = { uid };
      const num = dicomNumber(s.SeriesNumber);
      if (num != null) entry.number = num;
      const desc = dicomText(s.SeriesDescription);
      if (desc) entry.description = desc;
      const mod = dicomText(s.Modality);
      if (mod) entry.modality = mod;
      const nInst = Array.isArray(s.instances) ? s.instances.length : undefined;
      if (nInst) entry.numberOfInstances = nInst;
      return entry;
    })
    .filter((s): s is NonNullable<ReportMeta['series']>[number] => !!s);
  if (series.length) out.series = series;
  return compactReportMeta(out);
}

function studyUidFromContext(context: unknown[]): string {
  for (const item of context) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: Record<string, unknown> };
    if (String(row.key || '').toLowerCase() !== 'study' || !row.resource) continue;
    const uid = String(row.resource.uid || '')
      .trim()
      .replace(/^urn:oid:/i, '');
    if (uid) return uid;
    const identifiers = Array.isArray(row.resource.identifier)
      ? row.resource.identifier
      : [];
    for (const id of identifiers) {
      if (!id || typeof id !== 'object') continue;
      const ident = id as { system?: unknown; value?: unknown };
      if (String(ident.system || '').toLowerCase() === 'urn:dicom:uid') {
        return String(ident.value || '')
          .trim()
          .replace(/^urn:oid:/i, '');
      }
    }
  }
  return '';
}

function modalityCoding(code: string) {
  const mod = code.trim().toUpperCase() === 'MRI' ? 'MR' : code.trim().toUpperCase();
  return [{ coding: [{ system: DCM, code: mod }] }];
}

export function enrichImagingStudyContext(
  context: unknown[],
  meta: ReportMeta | null | undefined
): unknown[] {
  const next = (Array.isArray(context) ? context : []).map(item => {
    if (!item || typeof item !== 'object') return item;
    const row = item as { key?: unknown; resource?: unknown };
    if (
      String(row.key || '').toLowerCase() !== 'study' ||
      !row.resource ||
      typeof row.resource !== 'object'
    ) {
      return item;
    }
    return { ...row, resource: { ...(row.resource as Record<string, unknown>) } };
  });
  const compact = compactReportMeta(meta);
  if (!compact) return next;
  const studyItem = next.find(item => {
    if (!item || typeof item !== 'object') return false;
    return String((item as { key?: unknown }).key || '').toLowerCase() === 'study';
  }) as { resource?: Record<string, unknown> } | undefined;
  const study = studyItem?.resource;
  if (!study) return next;
  if (!String(study.description || '').trim() && compact.studyDescription) {
    study.description = compact.studyDescription;
  }
  if (!String(study.started || '').trim() && compact.studyDate) {
    study.started = compact.studyDate;
  }
  if (study.modality == null && compact.modality) {
    study.modality = modalityCoding(compact.modality);
  }
  if (!study.subject && (compact.patientId || compact.patientName)) {
    const subject: Record<string, unknown> = {};
    if (compact.patientName) subject.display = compact.patientName;
    if (compact.patientId) subject.identifier = [{ value: compact.patientId }];
    study.subject = subject;
  }
  if ((!Array.isArray(study.series) || !study.series.length) && compact.series?.length) {
    study.series = compact.series.map(s => {
      const entry: Record<string, unknown> = { uid: s.uid };
      if (s.number != null) entry.number = s.number;
      if (s.description) entry.description = s.description;
      if (s.modality) {
        entry.modality = { coding: [{ system: DCM, code: s.modality }] };
      }
      if (s.numberOfInstances != null) entry.numberOfInstances = s.numberOfInstances;
      return entry;
    });
  }
  return next;
}

export function withReportMetaContext(
  context: unknown[],
  meta: ReportMeta | null | undefined
): unknown[] {
  const compact = compactReportMeta(meta);
  const without = (Array.isArray(context) ? context : []).filter(item => {
    if (!item || typeof item !== 'object') return true;
    return (item as { key?: string }).key !== 'reportMeta';
  });
  if (compact) without.push({ key: 'reportMeta', resource: compact });
  return without;
}

/** Enrich ImagingStudy context from DicomMetadataStore (or a test double). */
export function enrichStatusContextFromDicom(
  context: unknown[],
  getStudy: GetDicomStudy | null | undefined
): unknown[] {
  if (!getStudy) return Array.isArray(context) ? context : [];
  const uid = studyUidFromContext(context);
  if (!uid) return context;
  let study: DicomStudyLike | null | undefined;
  try {
    study = getStudy(uid);
  } catch {
    return context;
  }
  const meta = reportMetaFromDicomStudy(study);
  if (!meta) return context;
  return withReportMetaContext(enrichImagingStudyContext(context, meta), meta);
}
