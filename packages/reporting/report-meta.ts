/**
 * ID STATUS reportMeta + ImagingStudy merge for unsaved EU draft reports.
 */

export type ReportMeta = {
  accessionNumber?: string;
  studyDate?: string;
  studyTime?: string;
  studyDescription?: string;
  studyId?: string;
  patientId?: string;
  patientName?: string;
  patientSex?: string;
  patientWeightKg?: number | string;
  patientSizeM?: number | string;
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
    uid?: string;
    number?: number;
    description?: string;
    modality?: string;
    numberOfInstances?: number;
  }>;
};

function text(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  return '';
}

function num(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export function reportMetaFromContext(ctx: unknown): ReportMeta | null {
  if (!Array.isArray(ctx)) return null;
  for (const item of ctx) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: unknown };
    if (String(row.key || '').toLowerCase() !== 'reportmeta') continue;
    if (row.resource && typeof row.resource === 'object') {
      return row.resource as ReportMeta;
    }
  }
  return null;
}

function studyItem(
  ctx: unknown[]
): { key?: unknown; resource?: Record<string, unknown> } | null {
  for (const item of ctx) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: Record<string, unknown> };
    if (String(row.key || '').toLowerCase() !== 'study') continue;
    if (row.resource && typeof row.resource === 'object') return row;
  }
  return null;
}

function isEmptyField(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === 'string') return !value.trim();
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** Keep worklist open identity; copy missing DICOM fields from ID STATUS. */
export function mergeIdReportMetaOntoContext(
  baseContext: unknown[] | null | undefined,
  idContext: unknown[] | null | undefined
): unknown[] {
  const base = Array.isArray(baseContext) ? baseContext.map((item) => item) : [];
  const id = Array.isArray(idContext) ? idContext : [];
  if (!id.length) return base;
  if (!base.length) return id.map((item) => item);

  const idStudy = studyItem(id)?.resource;
  const next = base.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const row = item as { key?: unknown; resource?: Record<string, unknown> };
    if (String(row.key || '').toLowerCase() !== 'study' || !row.resource) {
      return item;
    }
    const resource = { ...row.resource };
    if (idStudy) {
      for (const key of [
        'description',
        'started',
        'modality',
        'subject',
        'series',
        'numberOfSeries',
        'numberOfInstances',
      ]) {
        if (isEmptyField(resource[key]) && !isEmptyField(idStudy[key])) {
          resource[key] = idStudy[key];
        }
      }
    }
    return { ...row, resource };
  });

  const idMeta = reportMetaFromContext(id);
  const withoutMeta = next.filter((item) => {
    if (!item || typeof item !== 'object') return true;
    return String((item as { key?: unknown }).key || '').toLowerCase() !== 'reportmeta';
  });
  if (idMeta) {
    withoutMeta.push({ key: 'reportMeta', resource: idMeta });
  } else {
    const baseMeta = reportMetaFromContext(base);
    if (baseMeta) withoutMeta.push({ key: 'reportMeta', resource: baseMeta });
  }
  return withoutMeta;
}

export function genderFromPatientSex(sex: unknown): string {
  const raw = text(sex).toUpperCase();
  if (raw === 'M' || raw === 'MALE') return 'Male';
  if (raw === 'F' || raw === 'FEMALE') return 'Female';
  if (raw === 'O' || raw === 'OTHER') return 'Other';
  return text(sex);
}

export function heightCmFromPatientSize(sizeM: unknown): string {
  const n = num(sizeM);
  if (n == null || n <= 0) return '';
  const cm = n < 3 ? n * 100 : n;
  return String(Math.round(cm * 10) / 10);
}

export function weightKgFromMeta(weight: unknown): string {
  const n = num(weight);
  if (n == null || n <= 0) return '';
  return String(n);
}

export function pregnancyFromMeta(value: unknown): string {
  const raw = text(value);
  if (raw === '1') return 'not pregnant';
  if (raw === '2') return 'possibly pregnant';
  if (raw === '3') return 'definitely pregnant';
  if (raw === '4') return 'unknown';
  return raw;
}

export function clinicalIndicationFromMeta(meta: ReportMeta | null): string {
  if (!meta) return '';
  return (
    text(meta.clinicalIndication) ||
    text(meta.reasonForStudy) ||
    text(meta.requestedProcedureDescription)
  );
}

export function studyDateFromMeta(
  meta: ReportMeta | null,
  started: string
): string {
  const date = text(meta?.studyDate) || text(started);
  const time = text(meta?.studyTime);
  if (date && time && !date.includes('T')) return `${date} ${time}`;
  return date;
}
