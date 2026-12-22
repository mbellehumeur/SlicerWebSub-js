import {
  buildLocalDicomImagingStudyOpenContext,
  cloneContextArray,
  isStatusPayloadOnline,
  isStatusRequestDataType,
  isTotalSegmentatorProduct,
  productNameFromStatusResponseItem,
  statusItemValue,
  TOTAL_SEGMENTATOR_PRODUCT_ALIASES,
  totalSegmentatorAvailableFromStatusResponses,
} from '@slicer-hub/client';
import {
  buildCam1SceneDoc,
  withSceneContext,
} from './apply-scene-camera';
import {
  buildSceneviewResponsePayload,
  type SceneviewResponsePayload,
} from './build-sceneview-response';
import {
  EMPTY_SEG_CATALOG,
  type SegCatalog,
} from './build-seg-catalog';
import { enrichStatusContextFromDicom } from './build-report-meta';
import type { ServicesManagerLike } from './types';
import { DicomMetadataStore } from '@ohif/core';

/** Always attach ``segmentation`` context (empty catalog when none). IRA-compatible. */
export function withSegmentationContext(
  context: unknown[],
  catalog: SegCatalog | null | undefined
): unknown[] {
  const resource =
    catalog && Array.isArray(catalog.segmentations)
      ? catalog
      : EMPTY_SEG_CATALOG;
  const withoutSeg = (Array.isArray(context) ? context : []).filter(item => {
    if (!item || typeof item !== 'object') return true;
    return (item as { key?: string }).key !== 'segmentation';
  });
  withoutSeg.push({ key: 'segmentation', resource });
  return withoutSeg;
}

export { withSceneContext };

export type StatusItem = {
  key: string;
  value: string;
};

export type StatusResponsePayload = {
  source: 'status';
  product: string;
  items: StatusItem[];
  sceneview: SceneviewResponsePayload;
  /** IRA-compatible ImagingStudy open context for worklist STATUS adoption. */
  'context.type': string;
  context: unknown[];
};

export type HubRequestResponseItem = {
  id?: string | null;
  subscriber?: string | null;
  actor?: string | null;
  productName?: string | null;
  data?: unknown;
};

export {
  isStatusPayloadOnline,
  isStatusRequestDataType,
  isTotalSegmentatorProduct,
  productNameFromStatusResponseItem,
  statusItemValue,
  TOTAL_SEGMENTATOR_PRODUCT_ALIASES,
  totalSegmentatorAvailableFromStatusResponses,
};

export function isLungScreeningProduct(name: string): boolean {
  const normalized = String(name ?? '')
    .trim()
    .toUpperCase()
    .replace(/-/g, '');
  return normalized === 'LUNGSCREENING';
}

export function lungScreeningAvailableFromStatusResponses(
  responses: HubRequestResponseItem[]
): boolean {
  return responses.some(item => {
    const product = productNameFromStatusResponseItem(item);
    return isLungScreeningProduct(product) && isStatusPayloadOnline(item.data);
  });
}

export function isNeuroSegProduct(name: string): boolean {
  const normalized = String(name ?? '')
    .trim()
    .toUpperCase()
    .replace(/-/g, '')
    .replace(/_/g, '');
  return normalized === 'NEUROSEG';
}

export function neuroSegAvailableFromStatusResponses(
  responses: HubRequestResponseItem[]
): boolean {
  return responses.some(item => {
    const product = productNameFromStatusResponseItem(item);
    return isNeuroSegProduct(product) && isStatusPayloadOnline(item.data);
  });
}

export function collatedResponsesFromRequestResult(
  data: unknown
): HubRequestResponseItem[] {
  if (!data || typeof data !== 'object') {
    return [];
  }
  const responses = (data as { responses?: unknown }).responses;
  return Array.isArray(responses) ? (responses as HubRequestResponseItem[]) : [];
}

/** Minimal ImagingStudy context from the active viewer when stored open context is empty. */
export function imagingStudyContextFromViewer(
  servicesManager: ServicesManagerLike
): unknown[] {
  const sceneview = buildSceneviewResponsePayload('OHIF', servicesManager);
  const fromViewport = sceneview.viewports.find(
    vp => typeof vp.studyInstanceUID === 'string' && vp.studyInstanceUID.trim()
  );
  let studyInstanceUID = fromViewport?.studyInstanceUID?.trim() ?? '';
  let seriesInstanceUID = fromViewport?.seriesInstanceUID?.trim() || undefined;

  if (!studyInstanceUID && typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    studyInstanceUID =
      params.getAll('StudyInstanceUIDs').find(uid => uid.trim())?.trim() ?? '';
    seriesInstanceUID =
      params.getAll('SeriesInstanceUIDs').find(uid => uid.trim())?.trim() ||
      undefined;
  }

  if (!studyInstanceUID) {
    return [];
  }

  return buildLocalDicomImagingStudyOpenContext({
    id: studyInstanceUID,
    studyInstanceUID,
    seriesInstanceUID,
  });
}

/** Attach or replace a ``livesync`` Snapshot row (STATUS late-join meta). */
export function withLivesyncSnapshotContext(
  context: unknown[],
  snapshotItem: { key: string; resource: unknown } | null | undefined
): unknown[] {
  const without = (Array.isArray(context) ? context : []).filter(item => {
    if (!item || typeof item !== 'object') return true;
    return (item as { key?: string }).key !== 'livesync';
  });
  if (snapshotItem?.key === 'livesync' && snapshotItem.resource) {
    without.push(snapshotItem);
  }
  return without;
}

export function buildStatusResponsePayload(
  productName: string,
  servicesManager: ServicesManagerLike,
  imagingStudyContext?: unknown[],
  segCatalog?: SegCatalog | null,
  livesyncSnapshotItem?: { key: string; resource: unknown } | null
): StatusResponsePayload {
  const stored = cloneContextArray(imagingStudyContext);
  const rawContext =
    stored.length > 0 ? stored : imagingStudyContextFromViewer(servicesManager);
  const baseContext = enrichStatusContextFromDicom(rawContext, uid =>
    DicomMetadataStore.getStudy(uid)
  );
  const withSeg = withSegmentationContext(baseContext, segCatalog);
  const sceneDoc = buildCam1SceneDoc(servicesManager);
  const withScene = withSceneContext(withSeg, sceneDoc);
  const context = withLivesyncSnapshotContext(withScene, livesyncSnapshotItem);
  // context.type reflects ImagingStudy rows only (ignore the segmentation key).
  const hasImagingStudy = baseContext.length > 0;
  return {
    source: 'status',
    product: productName,
    items: [{ key: 'availability', value: 'online' }],
    sceneview: buildSceneviewResponsePayload(productName, servicesManager),
    'context.type': hasImagingStudy ? 'ImagingStudy' : '',
    context,
  };
}
