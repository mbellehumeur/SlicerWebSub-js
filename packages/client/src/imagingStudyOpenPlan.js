import {
  HUB_OPEN_MODE_DICOMWEB,
  HUB_OPEN_MODE_DICOM_URL,
  HUB_OPEN_MODE_FILES,
  HUB_OPEN_MODE_IDC,
  HUB_OPEN_MODE_LOCAL_DICOM,
  extractDicomSeriesUid,
  extractDicomStudyUid,
  extractDicomwebRoot,
  extractIdcSeriesUid,
  extractIdcSourceBucket,
  extractImagingStudyFiles,
  extractNiftiDownloadUrl,
  extractNiftiFilename,
  extractOhifMode,
  extractOpenMode,
  extractVolviewSampleId,
} from './imagingStudyContext';
import {
  idcCrdcPrefixFiles,
  resolveIdcSeriesFromSlimIndex,
} from './idcSlimIndex';

/**
 * FHIRcast ImagingStudy-open context is normally an array of { key, resource }.
 * Some hubs send a plain object; normalize so vtk extractors work.
 */
export function normalizeImagingStudyContext(context) {
  if (Array.isArray(context)) {
    return context;
  }
  if (!context || typeof context !== 'object') {
    return context;
  }

  const items = Object.entries(context).reduce((acc, [key, value]) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      acc.push({ key, resource: value });
    }
    return acc;
  }, []);

  return items.length ? items : context;
}

function resolveFilesPlan(context, studyId, ohifMode) {
  const normalized = normalizeImagingStudyContext(context);
  const files = extractImagingStudyFiles(normalized);
  if (files.length === 0) {
    return null;
  }
  return { mode: 'files', studyId, files, ohifMode };
}

export function resolveImagingStudyOpenPlan(context) {
  const normalized = normalizeImagingStudyContext(context);
  const studyId = extractVolviewSampleId(normalized) || 'study';
  const openMode = extractOpenMode(normalized);
  const ohifMode = extractOhifMode(normalized) || undefined;

  if (openMode === HUB_OPEN_MODE_DICOMWEB) {
    const studyInstanceUID = extractDicomStudyUid(normalized);
    if (!studyInstanceUID) {
      return null;
    }
    const plan = {
      mode: 'dicomweb',
      studyId,
      studyInstanceUID,
      seriesInstanceUID: extractDicomSeriesUid(normalized) || undefined,
      dicomwebRoot: extractDicomwebRoot(normalized) || undefined,
      ohifMode,
    };
    const files = extractImagingStudyFiles(normalized);
    if (files.length > 0) {
      plan.idcFallback = {
        studyInstanceUID,
        // DICOM SeriesInstanceUID only — CRDC lives in files[] / extractIdcSeriesUid.
        seriesInstanceUID: extractDicomSeriesUid(normalized) || undefined,
        crdcSeriesUuid: extractIdcSeriesUid(normalized) || undefined,
        sourceBucket: extractIdcSourceBucket(normalized),
        files,
      };
    }
    return plan;
  }

  if (openMode === HUB_OPEN_MODE_FILES) {
    const filesPlan = resolveFilesPlan(normalized, studyId, ohifMode);
    if (filesPlan) {
      return filesPlan;
    }
  }

  if (openMode === HUB_OPEN_MODE_DICOM_URL) {
    const files = extractImagingStudyFiles(normalized);
    if (!files.length) {
      return null;
    }
    return { mode: 'dicom-url', studyId, files, ohifMode };
  }

  if (openMode === HUB_OPEN_MODE_IDC) {
    const studyInstanceUID = extractDicomStudyUid(normalized);
    if (!studyInstanceUID) {
      return null;
    }
    const files = extractImagingStudyFiles(normalized);
    if (!files.length) {
      return null;
    }
    return {
      mode: 'idc',
      studyId,
      studyInstanceUID,
      // DICOM SeriesInstanceUID only — never the CRDC storage UUID.
      seriesInstanceUID: extractDicomSeriesUid(normalized) || undefined,
      crdcSeriesUuid: extractIdcSeriesUid(normalized) || undefined,
      sourceBucket: extractIdcSourceBucket(normalized),
      files,
      ohifMode,
    };
  }

  if (openMode === HUB_OPEN_MODE_LOCAL_DICOM) {
    const studyInstanceUID = extractDicomStudyUid(normalized);
    if (!studyInstanceUID) {
      return null;
    }
    return {
      mode: 'local-dicom',
      studyId,
      studyInstanceUID,
      seriesInstanceUID: extractDicomSeriesUid(normalized) || undefined,
      ohifMode,
    };
  }

  const legacyFiles = resolveFilesPlan(normalized, studyId, ohifMode);
  if (legacyFiles) {
    return legacyFiles;
  }

  const url = extractNiftiDownloadUrl(normalized);
  if (url) {
    const filename = extractNiftiFilename(normalized);
    return {
      mode: 'files',
      studyId,
      files: [{ url, fileName: filename || 'volume.nii.gz', label: studyId }],
      ohifMode,
    };
  }

  const studyInstanceUID = extractDicomStudyUid(normalized);
  if (studyInstanceUID) {
    return {
      mode: 'dicomweb',
      studyId,
      studyInstanceUID,
      seriesInstanceUID: extractDicomSeriesUid(normalized) || undefined,
      dicomwebRoot: extractDicomwebRoot(normalized) || undefined,
      ohifMode,
    };
  }

  return null;
}

/**
 * Like resolveImagingStudyOpenPlan, but when StudyInstanceUID is present without
 * CRDC prefix files, resolve via the slim CORS IDC index → idc plan with files[].
 */
export async function enrichImagingStudyOpenPlanWithSlimIndex(
  context,
  options = {}
) {
  const plan = resolveImagingStudyOpenPlan(context);
  if (plan?.mode === 'idc' && plan.files?.length) {
    return plan;
  }
  if (plan?.mode === 'dicom-url' && plan.files?.length) {
    return plan;
  }
  if (plan?.mode === 'files' && plan.files?.length) {
    return plan;
  }

  const normalized = normalizeImagingStudyContext(context);
  const studyInstanceUID = extractDicomStudyUid(normalized);
  if (!studyInstanceUID) {
    return plan;
  }

  // Already have a usable non-idc plan (local-dicom, dicomweb with root, etc.)
  // Only slim-enrich when we would otherwise rely on bare StudyUID / empty idc files.
  const needsSlim =
    !plan ||
    (plan.mode === 'idc' && !(plan.files && plan.files.length)) ||
    (plan.mode === 'dicomweb' && !plan.dicomwebRoot && !plan.idcFallback?.files?.length);

  if (!needsSlim) {
    return plan;
  }

  try {
    const resolved = await resolveIdcSeriesFromSlimIndex({
      studyInstanceUID,
      // Slim index filters by DICOM SeriesInstanceUID, not CRDC UUID.
      seriesInstanceUID: extractDicomSeriesUid(normalized) || undefined,
      indexBase: options.indexBase,
      onStatus: options.onStatus,
    });
    const files = idcCrdcPrefixFiles(resolved);
    if (!files.length) {
      return plan;
    }
    const studyId =
      extractVolviewSampleId(normalized) || resolved.collectionId || 'study';
    return {
      mode: 'idc',
      studyId,
      studyInstanceUID: resolved.studyInstanceUID,
      seriesInstanceUID: resolved.seriesInstanceUID || undefined,
      crdcSeriesUuid: resolved.crdcSeriesUuid || undefined,
      sourceBucket: 'aws',
      files,
      ohifMode: extractOhifMode(normalized) || plan?.ohifMode || undefined,
    };
  } catch (err) {
    if (typeof console !== 'undefined' && console.warn) {
      console.warn(
        '[idcSlimIndex] StudyUID slim resolve failed; keeping sync plan',
        err
      );
    }
    return plan;
  }
}

export function normalizeStudyUID(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().replace(/^urn:oid:/i, '');
}

export function extractStudyUIDFromResource(resource) {
  if (!resource || typeof resource !== 'object') {
    return '';
  }

  const fromUid = normalizeStudyUID(resource.uid);
  if (fromUid) {
    return fromUid;
  }

  const identifiers = Array.isArray(resource.identifier)
    ? resource.identifier
    : [];
  const dicomUidIdentifier = identifiers.find(
    (identifier) =>
      typeof identifier?.system === 'string' &&
      identifier.system.toLowerCase() === 'urn:dicom:uid'
  );
  return normalizeStudyUID(dicomUidIdentifier?.value);
}
