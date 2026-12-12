export const HUB_TOPIC_SESSION_KEY = 'ohif.hub.sessionTopic';
export const HUB_OHIF_PRODUCT_NAME = 'OHIF';
export const LOG_PREFIX = 'HubService(OHIF):';

/**
 * Who produces WebXR meshes.
 * - `ohif` (default): after Labelmap→Surface, publish LiveSync scene-update to WEBXR.
 * - `segmesh`: leave meshing to the SEGMESH worker (WebXR dicom-sends SEG).
 * Keep in sync with `@slicer-hub/webxr` `MESH_SOURCE`.
 */
export type MeshSource = 'ohif' | 'segmesh';
export const MESH_SOURCE: MeshSource = 'ohif';

/** Wire ``target.product.name`` for WebXR LiveSync mesh consumers. */
export const WEBXR_PRODUCT_NAME = 'WEBXR';

/** Wire ``target.product.name`` for TotalSegmentator hub subscribers. */
export const TOTAL_SEGMENTATOR_PRODUCT_NAME = 'TOTALSEG';

/** Wire ``target.product.name`` for lung screening hub subscribers. */
export const LUNG_SCREENING_PRODUCT_NAME = 'LUNGSCREENING';

/** Wire ``target.product.name`` for neurosegmentation hub subscribers. */
export const NEURO_SEG_PRODUCT_NAME = 'NEURO_SEG';

/** OHIF data source for Hub IDC direct bucket download (not DICOMweb). */
export const HUB_IDC_DATA_SOURCE = 'idc';

/** OHIF data source for Hub-ingested local DICOM (dicom-send, zip, etc.). */
export const HUB_LOCAL_DATA_SOURCE = 'dicomlocal';

/** OHIF data source for Hub imagingstudy-open DICOMweb (root from context). */
export const HUB_DICOMWEB_DATA_SOURCE = 'hub-dicomweb';
