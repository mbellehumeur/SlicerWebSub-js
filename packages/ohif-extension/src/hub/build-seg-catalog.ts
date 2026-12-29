/**
 * OHIF → Hub segmentation catalog (metadata only; voxels stay in the viewer).
 * Wire format matches IRA STATUS / dicomsr-update context key ``segmentation``.
 */

import { cache } from '@cornerstonejs/core';

export type SegCatalogCoded = {
  scheme: string;
  value: string;
  meaning: string;
};

export type SegCatalogSegment = {
  number: number;
  label: string;
  /** RGB in 0..1 */
  color: [number, number, number];
  terminology?: {
    category: SegCatalogCoded | null;
    type: SegCatalogCoded | null;
    typeModifier: SegCatalogCoded | null;
    region: SegCatalogCoded | null;
  };
  voxelCount: number;
  volumeMm3: number;
};

export type SegCatalogInstance = {
  sopInstanceUID: string;
  seriesInstanceUID: string;
  sourceSeriesInstanceUID: string;
  fileName: string;
  modality: string;
  segments: SegCatalogSegment[];
};

export type SegCatalog = {
  segmentations: SegCatalogInstance[];
};

export const EMPTY_SEG_CATALOG: SegCatalog = { segmentations: [] };

type SegmentCachedStats = {
  category?: string;
  type?: string;
  namedStats?: {
    volume?: {
      value?: number;
      unit?: string;
    };
  };
};

type SegmentLike = {
  segmentIndex?: number;
  label?: string;
  cachedStats?: SegmentCachedStats;
};

type SegmentationLike = {
  segmentationId?: string;
  id?: string;
  label?: string;
  segments?: Record<string, SegmentLike> | SegmentLike[];
  representationData?: Record<
    string,
    | {
        volumeId?: string;
        referencedVolumeId?: string;
      }
    | undefined
  >;
};

type LabelmapVolumeLike = {
  spacing?: ArrayLike<number>;
  imageData?: {
    getSpacing?: () => ArrayLike<number>;
  };
  scalarData?: ArrayLike<number>;
  getScalarData?: () => ArrayLike<number>;
  voxelManager?: {
    getScalarData?: () => ArrayLike<number>;
  };
};

type SegDisplaySetLike = {
  displaySetInstanceUID?: string;
  SOPInstanceUID?: string;
  SopInstanceUID?: string;
  SeriesInstanceUID?: string;
  referencedSeriesInstanceUID?: string;
  SeriesDescription?: string;
  Modality?: string;
  label?: string;
  SOPClassHandlerId?: string;
};

export type BuildSegCatalogServices = {
  segmentationService?: {
    getSegmentations?: () => SegmentationLike[];
    getSegmentation?: (segmentationId: string) => SegmentationLike | undefined;
    getSegmentColor?: (
      viewportId: string,
      segmentationId: string,
      segmentIndex: number
    ) => number[] | undefined | null;
    getLabelmapVolume?: (segmentationId: string) => LabelmapVolumeLike | null;
  };
  displaySetService?: {
    getDisplaySetByUID?: (uid: string) => SegDisplaySetLike | undefined;
    getActiveDisplaySets?: () => SegDisplaySetLike[];
    activeDisplaySets?: SegDisplaySetLike[];
  };
  viewportGridService?: {
    getActiveViewportId?: () => string | undefined;
  };
};

function listSegments(segmentation: SegmentationLike): SegmentLike[] {
  const raw = segmentation.segments;
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter(s => {
      const idx =
        typeof s?.segmentIndex === 'number' ? s.segmentIndex : NaN;
      return Number.isFinite(idx) && idx > 0;
    });
  }
  const out: SegmentLike[] = [];
  for (const [key, s] of Object.entries(raw)) {
    if (!s || key === '0') continue;
    const segmentIndex =
      typeof s.segmentIndex === 'number' ? s.segmentIndex : Number(key);
    if (!Number.isFinite(segmentIndex) || segmentIndex <= 0) continue;
    out.push({ ...s, segmentIndex });
  }
  return out;
}

function meaningOnly(meaning: string | undefined | null): SegCatalogCoded | null {
  const text = String(meaning || '').trim();
  if (!text) return null;
  return { scheme: '', value: '', meaning: text };
}

function terminologyFromCachedStats(
  cachedStats: SegmentCachedStats | undefined
): SegCatalogSegment['terminology'] | undefined {
  if (!cachedStats) return undefined;
  const category = meaningOnly(cachedStats.category);
  const type = meaningOnly(cachedStats.type);
  if (!category && !type) return undefined;
  return {
    category,
    type,
    typeModifier: null,
    region: null,
  };
}

/** Normalize OHIF/Cornerstone RGBA (0–255) to RGB in 0..1. */
export function normalizeSegmentColor(
  color: number[] | null | undefined
): [number, number, number] {
  if (!color || color.length < 3) return [1, 1, 1];
  const scale =
    Math.max(Number(color[0]) || 0, Number(color[1]) || 0, Number(color[2]) || 0) >
    1.0001
      ? 255
      : 1;
  return [
    Math.min(1, Math.max(0, Number(color[0]) / scale)),
    Math.min(1, Math.max(0, Number(color[1]) / scale)),
    Math.min(1, Math.max(0, Number(color[2]) / scale)),
  ];
}

/** Convert OHIF namedStats volume to mm³ (IRA catalog unit). */
export function volumeToMm3(
  value: number | undefined,
  unit: string | undefined
): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const u = String(unit || '')
    .trim()
    .toLowerCase()
    .replace(/³/g, '3')
    .replace(/\s+/g, '');
  if (!u || u === 'mm3' || u === 'mm^3') return value;
  if (u === 'cm3' || u === 'cm^3' || u === 'ml') return value * 1000;
  if (u === 'm3' || u === 'm^3') return value * 1e9;
  // Unknown unit: assume already mm³ (OHIF default).
  return value;
}

export function voxelVolumeMm3FromSpacing(
  spacing: ArrayLike<number> | null | undefined
): number {
  if (!spacing || spacing.length < 3) return 0;
  const a = Math.abs(Number(spacing[0]));
  const b = Math.abs(Number(spacing[1]));
  const c = Math.abs(Number(spacing[2]));
  const product = a * b * c;
  return Number.isFinite(product) ? product : 0;
}

function spacingFromVolume(
  volume: LabelmapVolumeLike | null | undefined
): ArrayLike<number> | undefined {
  if (volume?.spacing && volume.spacing.length >= 3) {
    return volume.spacing;
  }
  if (typeof volume?.imageData?.getSpacing === 'function') {
    try {
      const spacing = volume.imageData.getSpacing();
      if (spacing && spacing.length >= 3) return spacing;
    } catch {
      /* ignore */
    }
  }
  return undefined;
}

function referencedVolumeSpacing(
  segmentationService: NonNullable<BuildSegCatalogServices['segmentationService']>,
  segmentationId: string
): ArrayLike<number> | undefined {
  if (typeof segmentationService.getSegmentation !== 'function') {
    return undefined;
  }
  try {
    const segmentation = segmentationService.getSegmentation(segmentationId);
    const reps = segmentation?.representationData;
    if (!reps || typeof reps !== 'object') return undefined;
    for (const data of Object.values(reps)) {
      const volumeId = String(
        data?.referencedVolumeId || data?.volumeId || ''
      ).trim();
      if (!volumeId) continue;
      const volume = cache.getVolume(volumeId) as LabelmapVolumeLike | undefined;
      const spacing = spacingFromVolume(volume);
      if (spacing) return spacing;
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

function scalarDataFromVolume(
  volume: LabelmapVolumeLike | null | undefined
): ArrayLike<number> | null {
  if (!volume) return null;
  if (typeof volume.voxelManager?.getScalarData === 'function') {
    try {
      return volume.voxelManager.getScalarData();
    } catch {
      /* fall through */
    }
  }
  if (typeof volume.getScalarData === 'function') {
    try {
      return volume.getScalarData();
    } catch {
      /* fall through */
    }
  }
  if (volume.scalarData) return volume.scalarData;
  return null;
}

/** Count nonzero label voxels per segment number. */
export function countSegmentVoxels(
  data: ArrayLike<number> | null | undefined
): Map<number, number> {
  const counts = new Map<number, number>();
  if (!data?.length) return counts;
  for (let i = 0; i < data.length; i++) {
    const v = Number(data[i]);
    if (!v) continue;
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  return counts;
}

/** Labelmap volume + voxel counts; missing/partial representations yield zeros. */
function labelmapStatsForSegmentation(
  segmentationService: NonNullable<BuildSegCatalogServices['segmentationService']>,
  segmentationId: string
): { voxVol: number; voxelCounts: Map<number, number> } {
  const empty = { voxVol: 0, voxelCounts: new Map<number, number>() };
  if (typeof segmentationService.getLabelmapVolume !== 'function') {
    return empty;
  }
  try {
    const labelmap = segmentationService.getLabelmapVolume(segmentationId);
    let voxVol = voxelVolumeMm3FromSpacing(spacingFromVolume(labelmap));
    if (!(voxVol > 0)) {
      voxVol = voxelVolumeMm3FromSpacing(
        referencedVolumeSpacing(segmentationService, segmentationId)
      );
    }
    return {
      voxVol,
      voxelCounts: countSegmentVoxels(scalarDataFromVolume(labelmap)),
    };
  } catch {
    return empty;
  }
}

function resolveDisplaySet(
  segmentationId: string,
  displaySetService: BuildSegCatalogServices['displaySetService']
): SegDisplaySetLike | undefined {
  if (!displaySetService) return undefined;
  if (typeof displaySetService.getDisplaySetByUID === 'function') {
    const byUid = displaySetService.getDisplaySetByUID(segmentationId);
    if (byUid) return byUid;
  }
  const active =
    (typeof displaySetService.getActiveDisplaySets === 'function'
      ? displaySetService.getActiveDisplaySets()
      : displaySetService.activeDisplaySets) || [];
  return active.find(
    ds => String(ds?.displaySetInstanceUID || '').trim() === segmentationId
  );
}

function isSegDisplaySet(ds: SegDisplaySetLike | undefined): boolean {
  if (!ds) return false;
  const modality = String(ds.Modality || '').toUpperCase();
  if (modality === 'SEG') return true;
  const handler = String(ds.SOPClassHandlerId || '').toLowerCase();
  return handler.includes('seg');
}

function instanceMetaForSegmentation(
  segmentationId: string,
  segmentation: SegmentationLike,
  displaySetService: BuildSegCatalogServices['displaySetService']
): Omit<SegCatalogInstance, 'segments'> {
  const ds = resolveDisplaySet(segmentationId, displaySetService);
  if (isSegDisplaySet(ds) && ds) {
    return {
      sopInstanceUID: String(ds.SOPInstanceUID || ds.SopInstanceUID || '').trim(),
      seriesInstanceUID: String(ds.SeriesInstanceUID || '').trim(),
      sourceSeriesInstanceUID: String(
        ds.referencedSeriesInstanceUID || ''
      ).trim(),
      fileName: String(
        ds.SeriesDescription || ds.label || segmentation.label || ''
      ).trim(),
      modality: String(ds.Modality || 'SEG').trim() || 'SEG',
    };
  }
  // Local labelmap (TotalSegmentator / FleXray / brush): stable placeholder SOP.
  return {
    sopInstanceUID: segmentationId,
    seriesInstanceUID: String(ds?.SeriesInstanceUID || '').trim(),
    sourceSeriesInstanceUID: String(
      ds?.SeriesInstanceUID || ds?.referencedSeriesInstanceUID || ''
    ).trim(),
    fileName: String(segmentation.label || ds?.SeriesDescription || ds?.label || '').trim(),
    modality: 'SEG',
  };
}

/**
 * Build a Hub SegCatalog from OHIF SegmentationService state.
 * Prefer cached volume stats; fall back to labelmap voxel counts × spacing.
 */
export function buildSegCatalogFromOhif(
  services: BuildSegCatalogServices
): SegCatalog {
  const segmentationService = services.segmentationService;
  if (!segmentationService?.getSegmentations) {
    return EMPTY_SEG_CATALOG;
  }

  const segmentations = segmentationService.getSegmentations() || [];
  if (!segmentations.length) return EMPTY_SEG_CATALOG;

  const viewportId =
    services.viewportGridService?.getActiveViewportId?.()?.trim() || '';

  const instances: SegCatalogInstance[] = [];

  for (const seg of segmentations) {
    const segmentationId = String(seg.segmentationId || seg.id || '').trim();
    if (!segmentationId) continue;

    const segmentRows = listSegments(seg);
    if (!segmentRows.length) continue;

    const { voxVol, voxelCounts } = labelmapStatsForSegmentation(
      segmentationService,
      segmentationId
    );

    const segments: SegCatalogSegment[] = [];
    for (const row of segmentRows) {
      const number =
        typeof row.segmentIndex === 'number' ? row.segmentIndex : NaN;
      if (!Number.isFinite(number) || number <= 0) continue;

      let color: [number, number, number] = [1, 1, 1];
      if (viewportId && typeof segmentationService.getSegmentColor === 'function') {
        try {
          color = normalizeSegmentColor(
            segmentationService.getSegmentColor(
              viewportId,
              segmentationId,
              number
            )
          );
        } catch {
          /* keep default */
        }
      }

      const namedVolume = row.cachedStats?.namedStats?.volume;
      const fromStats = volumeToMm3(namedVolume?.value, namedVolume?.unit);
      const voxelCount = voxelCounts.get(number) || 0;
      const volumeMm3 =
        fromStats != null && fromStats > 0
          ? fromStats
          : voxelCount > 0 && voxVol > 0
            ? voxelCount * voxVol
            : fromStats ?? 0;

      segments.push({
        number,
        label: String(row.label || `Segment ${number}`).trim() || `Segment ${number}`,
        color,
        terminology: terminologyFromCachedStats(row.cachedStats),
        voxelCount:
          voxelCount ||
          (fromStats != null && voxVol > 0
            ? Math.round(fromStats / voxVol)
            : 0),
        volumeMm3,
      });
    }

    if (!segments.length) continue;

    instances.push({
      ...instanceMetaForSegmentation(
        segmentationId,
        seg,
        services.displaySetService
      ),
      segments: segments.sort((a, b) => a.number - b.number),
    });
  }

  return instances.length
    ? { segmentations: instances }
    : EMPTY_SEG_CATALOG;
}
