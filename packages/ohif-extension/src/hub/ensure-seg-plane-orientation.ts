/**
 * Hub FleXray / CR SEGs often omit PlaneOrientationSequence (source radiographs
 * lack ImageOrientationPatient). Cornerstone's overlapping SEG path then throws
 * reading PerFrameFunctionalGroups.PlaneOrientationSequence.ImageOrientationPatient.
 * Inject a shared IOP before metadata registration so createFromDicomSegImageId works.
 */

export const DEFAULT_IMAGE_ORIENTATION_PATIENT = [1, 0, 0, 0, 1, 0] as const;

type FuncGroup = {
  PlaneOrientationSequence?: {
    ImageOrientationPatient?: unknown;
  };
  [key: string]: unknown;
};

function asModality(value: unknown): string {
  if (Array.isArray(value)) {
    return String(value[0] || '')
      .trim()
      .toUpperCase();
  }
  return String(value || '')
    .trim()
    .toUpperCase();
}

/** True when value is a usable length-6 IOP. */
export function isValidImageOrientationPatient(
  value: unknown
): value is number[] {
  if (!Array.isArray(value) || value.length !== 6) {
    return false;
  }
  return value.every(n => Number.isFinite(Number(n)));
}

function normalizeIop(value: unknown): number[] | null {
  if (!isValidImageOrientationPatient(value)) {
    return null;
  }
  return value.map(Number);
}

function readGroupIop(group: unknown): number[] | null {
  if (!group || typeof group !== 'object') {
    return null;
  }
  const seq = (group as FuncGroup).PlaneOrientationSequence;
  if (!seq || typeof seq !== 'object') {
    return null;
  }
  return normalizeIop(seq.ImageOrientationPatient);
}

function ensureSharedGroup(dataset: Record<string, unknown>): FuncGroup {
  const raw = dataset.SharedFunctionalGroupsSequence;
  if (Array.isArray(raw)) {
    const first =
      raw.find(g => g && typeof g === 'object') ||
      ({} as FuncGroup);
    dataset.SharedFunctionalGroupsSequence = first;
    return first as FuncGroup;
  }
  if (raw && typeof raw === 'object') {
    return raw as FuncGroup;
  }
  const created: FuncGroup = {};
  dataset.SharedFunctionalGroupsSequence = created;
  return created;
}

function perFrameGroups(dataset: Record<string, unknown>): FuncGroup[] {
  const raw = dataset.PerFrameFunctionalGroupsSequence;
  if (Array.isArray(raw)) {
    return raw.filter(g => g && typeof g === 'object') as FuncGroup[];
  }
  if (raw && typeof raw === 'object') {
    return [raw as FuncGroup];
  }
  return [];
}

/** First ReferencedSeriesSequence → SeriesInstanceUID (naturalized). */
export function referencedSeriesInstanceUIDFromSeg(
  dataset: Record<string, unknown>
): string | null {
  const raw = dataset.ReferencedSeriesSequence;
  const entry = Array.isArray(raw) ? raw[0] : raw;
  if (!entry || typeof entry !== 'object') {
    return null;
  }
  const uid = (entry as { SeriesInstanceUID?: unknown }).SeriesInstanceUID;
  const text = Array.isArray(uid) ? String(uid[0] || '') : String(uid || '');
  return text.trim() || null;
}

/**
 * Resolve IOP from an already-loaded study in DicomMetadataStore-like shape.
 * `getStudy` should return `{ series: [{ SeriesInstanceUID, instances: [...] }] }`.
 */
export function resolveReferencedImageOrientationPatient(
  dataset: Record<string, unknown>,
  getStudy: (studyUID: string) =>
    | {
        series?: Array<{
          SeriesInstanceUID?: string;
          instances?: Array<{ ImageOrientationPatient?: unknown }>;
        }>;
      }
    | undefined
    | null
): number[] | null {
  const studyUID = String(dataset.StudyInstanceUID || '').trim();
  const refSeriesUID = referencedSeriesInstanceUIDFromSeg(dataset);
  if (!studyUID || !refSeriesUID || typeof getStudy !== 'function') {
    return null;
  }
  const study = getStudy(studyUID);
  const series = study?.series?.find(
    s => String(s?.SeriesInstanceUID || '') === refSeriesUID
  );
  const instances = series?.instances || [];
  for (const inst of instances) {
    const iop = normalizeIop(inst?.ImageOrientationPatient);
    if (iop) {
      return iop;
    }
  }
  return null;
}

/**
 * Ensure SEG dataset has SharedFunctionalGroupsSequence.PlaneOrientationSequence
 * with a length-6 ImageOrientationPatient. No-op for non-SEG or when already set.
 * Mutates `dataset` in place; returns whether orientation was injected.
 */
export function ensureSegPlaneOrientation(
  dataset: Record<string, unknown>,
  options?: {
    imageOrientationPatient?: number[] | readonly number[];
    getStudy?: (studyUID: string) =>
      | {
          series?: Array<{
            SeriesInstanceUID?: string;
            instances?: Array<{ ImageOrientationPatient?: unknown }>;
          }>;
        }
      | undefined
      | null;
  }
): boolean {
  if (!dataset || typeof dataset !== 'object') {
    return false;
  }
  if (asModality(dataset.Modality) !== 'SEG') {
    return false;
  }

  const shared = ensureSharedGroup(dataset);
  if (readGroupIop(shared)) {
    return false;
  }
  if (perFrameGroups(dataset).some(g => readGroupIop(g))) {
    return false;
  }

  const fromOption = normalizeIop(options?.imageOrientationPatient);
  const fromRef =
    fromOption ||
    (options?.getStudy
      ? resolveReferencedImageOrientationPatient(dataset, options.getStudy)
      : null);
  const iop = fromRef || [...DEFAULT_IMAGE_ORIENTATION_PATIENT];

  shared.PlaneOrientationSequence = {
    ImageOrientationPatient: iop,
  };
  return true;
}
