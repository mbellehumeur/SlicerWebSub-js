/**
 * Pack Cornerstone Surface geometry into LiveSync HubBlobs + Snapshot and
 * publish scene-update for WebXR (same wire shape as SEGMESH).
 *
 * Each publish waits for the triggering SEG’s Surface, then merges **all**
 * segmentations that currently have Surface data so multi-SEG stays visible.
 * STATUS late-join reuses the same pack + republish path.
 */

import { cache } from '@cornerstonejs/core';
import { SCENE_UPDATE } from '@slicer-hub/client';
import { LOG_PREFIX, WEBXR_PRODUCT_NAME } from '../constants';

const SURFACE_KEY = 'Surface';
const SURFACE_WAIT_MS = 60_000;
const SURFACE_POLL_MS = 50;

export type PublishSegSurfacesClient = {
  publish: (
    message: Record<string, unknown>
  ) => Promise<Response | null | undefined>;
};

type SegRecord = {
  segmentationId?: string;
  representationData?: Record<string, unknown>;
  segments?: Record<
    string,
    { label?: string; color?: number[]; segmentIndex?: number }
  >;
};

export type SegmentationServiceLike = {
  EVENTS?: { SEGMENTATION_MODIFIED?: string };
  getSegmentation?: (id: string) => SegRecord | null;
  getSegmentations?: () => SegRecord[];
  subscribe?: (
    event: string,
    callback: (payload: { segmentationId?: string }) => void
  ) => { unsubscribe: () => void };
};

type SurfaceGeom = {
  points?: number[] | Float32Array;
  polys?: number[] | Uint32Array;
  color?: number[];
  segmentIndex?: number;
};

export type PackedSurfacesLivesync = {
  nodes: Record<string, unknown>;
  blobParts: Array<{ fileName: string; data: Uint8Array }>;
  meshCount: number;
  segmentationCount: number;
  blobBytes: number;
};

export type PublishSegSurfacesResult = {
  meshCount: number;
  blobsOk: boolean;
  snapshotOk: boolean;
  blobBytes: number;
  segmentationCount: number;
};

function hasSurfaceData(
  segmentationService: SegmentationServiceLike,
  segmentationId: string
): boolean {
  const seg = segmentationService.getSegmentation?.(segmentationId);
  return surfaceGeometryIds(seg) != null;
}

function surfaceGeometryIds(
  seg: SegRecord | null | undefined
): Map<number, string> | Record<string, string> | null {
  const surface = seg?.representationData?.[SURFACE_KEY] as
    | { geometryIds?: Map<number, string> | Record<string, string> }
    | undefined;
  if (!surface?.geometryIds) return null;
  if (surface.geometryIds instanceof Map) {
    return surface.geometryIds.size > 0 ? surface.geometryIds : null;
  }
  return Object.keys(surface.geometryIds).length > 0 ? surface.geometryIds : null;
}

/** True when any segmentation currently has Surface geometry. */
export function hasAnySurfaceData(
  segmentationService: SegmentationServiceLike | null | undefined
): boolean {
  if (!segmentationService) return false;
  return listSegmentationsWithSurface(segmentationService).length > 0;
}

/** Poll until representationData.Surface exists (polySeg is async). */
export async function waitForSurfaceRepresentationData(opts: {
  segmentationService: SegmentationServiceLike;
  segmentationId: string;
  timeoutMs?: number;
}): Promise<boolean> {
  const { segmentationService, segmentationId, timeoutMs = SURFACE_WAIT_MS } =
    opts;
  if (!segmentationId) return false;
  if (hasSurfaceData(segmentationService, segmentationId)) return true;

  return new Promise(resolve => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      clearInterval(pollTimer);
      unsub?.();
      resolve(ok);
    };

    const tryFinish = () => {
      if (hasSurfaceData(segmentationService, segmentationId)) {
        finish(true);
      }
    };

    const eventName = segmentationService.EVENTS?.SEGMENTATION_MODIFIED;
    const unsub =
      eventName && segmentationService.subscribe
        ? segmentationService.subscribe(eventName, ({ segmentationId: id }) => {
            if (id && id !== segmentationId) return;
            tryFinish();
          }).unsubscribe
        : undefined;

    const pollTimer = setInterval(tryFinish, SURFACE_POLL_MS);
    const timeoutTimer = setTimeout(() => {
      console.warn(
        `${LOG_PREFIX} waitForSurface timed out after ${timeoutMs}ms for`,
        segmentationId
      );
      finish(false);
    }, timeoutMs);

    tryFinish();
  });
}

function vtkPolysToTriangles(polys: ArrayLike<number>): Uint32Array {
  const out: number[] = [];
  let i = 0;
  const n = polys.length;
  while (i < n) {
    const count = Number(polys[i++]);
    if (!Number.isFinite(count) || count <= 0) break;
    if (i + count > n) break;
    if (count === 3) {
      out.push(Number(polys[i]), Number(polys[i + 1]), Number(polys[i + 2]));
      i += 3;
    } else if (count > 3) {
      const i0 = Number(polys[i]);
      for (let k = 1; k < count - 1; k++) {
        out.push(i0, Number(polys[i + k]), Number(polys[i + k + 1]));
      }
      i += count;
    } else {
      i += count;
    }
  }
  return Uint32Array.from(out);
}

function pointsLpsToRas(points: ArrayLike<number>): Float32Array {
  const out = new Float32Array(points.length);
  for (let i = 0; i + 2 < points.length; i += 3) {
    out[i] = -Number(points[i]);
    out[i + 1] = -Number(points[i + 1]);
    out[i + 2] = Number(points[i + 2]);
  }
  return out;
}

function normalizeRgb01(color: ArrayLike<number> | undefined): [number, number, number] {
  const r = Number(color?.[0] ?? 200);
  const g = Number(color?.[1] ?? 0);
  const b = Number(color?.[2] ?? 0);
  const scale = r > 1 || g > 1 || b > 1 ? 1 / 255 : 1;
  return [
    Math.max(0, Math.min(1, r * scale)),
    Math.max(0, Math.min(1, g * scale)),
    Math.max(0, Math.min(1, b * scale)),
  ];
}

async function sha256Key(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256-${hex}`;
}

function geometryIdsEntries(
  geometryIds: Map<number, string> | Record<string, string>
): Array<[number, string]> {
  if (geometryIds instanceof Map) {
    return Array.from(geometryIds.entries()).map(([k, v]) => [Number(k), String(v)]);
  }
  return Object.entries(geometryIds).map(([k, v]) => [Number(k), String(v)]);
}

/** Stable short id for mesh node names (avoid collisions across SEGs). */
function shortSegId(segmentationId: string): string {
  const raw = String(segmentationId || '').trim();
  if (!raw) return 'seg';
  const compact = raw.replace(/[^a-zA-Z0-9]+/g, '');
  if (compact.length <= 12) return compact || 'seg';
  return compact.slice(0, 8) + compact.slice(-4);
}

function listSegmentationsWithSurface(
  segmentationService: SegmentationServiceLike
): SegRecord[] {
  const fromList = segmentationService.getSegmentations?.() ?? [];
  const out: SegRecord[] = [];
  const seen = new Set<string>();
  for (const seg of fromList) {
    const id = String(seg?.segmentationId || '').trim();
    if (!id || seen.has(id)) continue;
    if (!surfaceGeometryIds(seg)) continue;
    seen.add(id);
    out.push(seg);
  }
  return out;
}

async function appendSegSurfacesToScene(
  seg: SegRecord,
  nodes: Record<string, unknown>,
  blobParts: Array<{ fileName: string; data: Uint8Array }>,
  seenBlobKeys: Set<string>
): Promise<number> {
  const segmentationId = String(seg.segmentationId || '').trim();
  const geometryIds = surfaceGeometryIds(seg);
  if (!segmentationId || !geometryIds) return 0;

  const prefix = shortSegId(segmentationId);
  let meshCount = 0;

  for (const [segmentIndex, geometryId] of geometryIdsEntries(geometryIds)) {
    const geometry = cache.getGeometry(geometryId);
    const surface = geometry?.data as SurfaceGeom | undefined;
    if (!surface?.points || !surface?.polys) continue;

    const pointsRas = pointsLpsToRas(surface.points);
    const tris = vtkPolysToTriangles(surface.polys);
    if (pointsRas.length < 9 || tris.length < 3) continue;

    const pointsBytes = new Uint8Array(
      pointsRas.buffer,
      pointsRas.byteOffset,
      pointsRas.byteLength
    ).slice();
    const trisBytes = new Uint8Array(
      tris.buffer,
      tris.byteOffset,
      tris.byteLength
    ).slice();
    const pointsKey = await sha256Key(pointsBytes);
    const trisKey = await sha256Key(trisBytes);

    if (!seenBlobKeys.has(pointsKey)) {
      seenBlobKeys.add(pointsKey);
      blobParts.push({ fileName: `${pointsKey}.bin`, data: pointsBytes });
    }
    if (!seenBlobKeys.has(trisKey)) {
      seenBlobKeys.add(trisKey);
      blobParts.push({ fileName: `${trisKey}.bin`, data: trisBytes });
    }

    const segMeta = seg.segments?.[String(segmentIndex)];
    const name =
      String(segMeta?.label || '').trim() || `Segment_${segmentIndex}`;
    const rgb = normalizeRgb01(surface.color ?? segMeta?.color);
    const meshId = `mesh-${prefix}-${segmentIndex}`;
    const dispId = `display-${prefix}-${segmentIndex}`;

    nodes[meshId] = {
      id: meshId,
      type: 'mesh',
      name,
      frame: 'RAS',
      points: pointsKey,
      triangles: trisKey,
      pointCount: Math.floor(pointsRas.length / 3),
      triangleCount: Math.floor(tris.length / 3),
      refs: { display: [dispId] },
    };
    nodes[dispId] = {
      id: dispId,
      type: 'modelDisplay',
      name: `${name} display`,
      frame: 'RAS',
      visible: true,
      color: [rgb[0], rgb[1], rgb[2], 1.0],
      opacity: 1.0,
    };
    meshCount += 1;
  }
  return meshCount;
}

/** STATUS / scene-update Snapshot context row (no binary blobs). */
export function livesyncSnapshotContextItem(
  nodes: Record<string, unknown>
): { key: 'livesync'; resource: Record<string, unknown> } {
  return {
    key: 'livesync',
    resource: {
      event: 'Snapshot',
      scene: {
        mrson: 0,
        blobBase: 'blobs/',
        nodes,
      },
    },
  };
}

/**
 * Pack all current Surfaces into LiveSync nodes + blob parts (no publish).
 */
export async function packSurfacesLivesyncFromService(
  segmentationService: SegmentationServiceLike,
  ensureSegmentationId?: string
): Promise<PackedSurfacesLivesync> {
  let segs = listSegmentationsWithSurface(segmentationService);
  const ensureId = String(ensureSegmentationId || '').trim();
  if (
    ensureId &&
    !segs.some(s => String(s.segmentationId || '') === ensureId)
  ) {
    const one = segmentationService.getSegmentation?.(ensureId);
    if (one && surfaceGeometryIds(one)) {
      segs = [...segs, { ...one, segmentationId: ensureId }];
    }
  }

  const nodes: Record<string, unknown> = {};
  const blobParts: Array<{ fileName: string; data: Uint8Array }> = [];
  const seenBlobKeys = new Set<string>();
  let meshCount = 0;

  for (const seg of segs) {
    meshCount += await appendSegSurfacesToScene(
      seg,
      nodes,
      blobParts,
      seenBlobKeys
    );
  }

  const blobBytes = blobParts.reduce((sum, p) => sum + p.data.byteLength, 0);
  return {
    nodes,
    blobParts,
    meshCount,
    segmentationCount: segs.length,
    blobBytes,
  };
}

/** Publish packed HubBlobs → Snapshot scene-update targeted at WEBXR. */
export async function publishPackedSurfacesLivesync(opts: {
  client: PublishSegSurfacesClient;
  topic: string;
  packed: PackedSurfacesLivesync;
  logLabel?: string;
}): Promise<PublishSegSurfacesResult> {
  const { client, packed } = opts;
  const topicTrim = String(opts.topic || '').trim();
  const logLabel = opts.logLabel || 'LiveSync';
  const empty = {
    meshCount: packed.meshCount,
    blobsOk: false,
    snapshotOk: false,
    blobBytes: packed.blobBytes,
    segmentationCount: packed.segmentationCount,
  };
  if (!topicTrim) {
    console.warn(`${LOG_PREFIX} ${logLabel} mesh publish skipped: empty topic`);
    return empty;
  }
  if (!packed.meshCount) {
    return empty;
  }

  console.info(
    `${LOG_PREFIX} ${logLabel} packing ${packed.meshCount} mesh(es) from ${packed.segmentationCount} SEG(s), blobs=${packed.blobParts.length}, bytes=${packed.blobBytes}`
  );

  // Explicit target.actor so HubClient does not inject OHIF defaultTargetActor=EC
  // (WebXR subscribes as ID / WEBXR_CLIENT and would never receive EC-targeted publishes).
  const hubBlobsMessage = {
    event: {
      'hub.topic': topicTrim,
      'hub.event': SCENE_UPDATE,
      context: {
        files: packed.blobParts.map(part => ({
          fileName: part.fileName,
          mimeType: 'application/octet-stream',
          role: 'blob',
          label: 'livescene-blob',
          byteLength: part.data.byteLength,
          data: part.data,
        })),
        livesync: { event: 'HubBlobs' },
      },
    },
    'target.product.name': WEBXR_PRODUCT_NAME,
    'target.actor': '*',
  };

  const snapshotMessage = {
    event: {
      'hub.topic': topicTrim,
      'hub.event': SCENE_UPDATE,
      context: [livesyncSnapshotContextItem(packed.nodes)],
    },
    'target.product.name': WEBXR_PRODUCT_NAME,
    'target.actor': '*',
  };

  const blobsRes = await client.publish(hubBlobsMessage);
  const blobsOk = Boolean(blobsRes?.ok);
  if (!blobsOk) {
    console.warn(
      `${LOG_PREFIX} ${logLabel} HubBlobs publish failed`,
      blobsRes ? `HTTP ${blobsRes.status}` : 'no response',
      `(${packed.blobParts.length} files, ${packed.blobBytes} bytes)`
    );
    return empty;
  }

  const snapRes = await client.publish(snapshotMessage);
  const snapshotOk = Boolean(snapRes?.ok);
  if (!snapshotOk) {
    console.warn(
      `${LOG_PREFIX} ${logLabel} Snapshot publish failed`,
      snapRes ? `HTTP ${snapRes.status}` : 'no response'
    );
  } else {
    console.info(
      `${LOG_PREFIX} ${logLabel} published ${packed.meshCount} mesh(es) from ${packed.segmentationCount} SEG(s) → ${WEBXR_PRODUCT_NAME}`
    );
  }
  return {
    meshCount: packed.meshCount,
    blobsOk,
    snapshotOk,
    blobBytes: packed.blobBytes,
    segmentationCount: packed.segmentationCount,
  };
}

/**
 * Rebuild from current Surfaces and republish HubBlobs → Snapshot (STATUS late-join).
 * No wait — only Surfaces already present.
 */
export async function republishSegSurfacesLivesync(opts: {
  client: PublishSegSurfacesClient;
  topic: string;
  segmentationService: SegmentationServiceLike;
}): Promise<PublishSegSurfacesResult> {
  const empty = {
    meshCount: 0,
    blobsOk: false,
    snapshotOk: false,
    blobBytes: 0,
    segmentationCount: 0,
  };
  const packed = await packSurfacesLivesyncFromService(opts.segmentationService);
  if (!packed.meshCount) {
    return { ...empty, segmentationCount: packed.segmentationCount };
  }
  return publishPackedSurfacesLivesync({
    client: opts.client,
    topic: opts.topic,
    packed,
    logLabel: 'LiveSync STATUS republish',
  });
}

/**
 * Wait for the triggering SEG’s Surface, then publish HubBlobs → Snapshot
 * for the union of all ready Surfaces.
 */
export async function publishSegSurfacesLivesync(opts: {
  client: PublishSegSurfacesClient;
  topic: string;
  segmentationId: string;
  segmentationService: SegmentationServiceLike;
}): Promise<PublishSegSurfacesResult> {
  const empty = {
    meshCount: 0,
    blobsOk: false,
    snapshotOk: false,
    blobBytes: 0,
    segmentationCount: 0,
  };
  const { client, topic, segmentationId, segmentationService } = opts;
  const topicTrim = String(topic || '').trim();
  if (!topicTrim) {
    console.warn(`${LOG_PREFIX} LiveSync mesh publish skipped: empty topic`);
    return empty;
  }

  const ready = await waitForSurfaceRepresentationData({
    segmentationService,
    segmentationId,
  });
  if (!ready) {
    console.warn(
      `${LOG_PREFIX} LiveSync mesh publish skipped: no Surface for`,
      segmentationId
    );
    return empty;
  }

  const packed = await packSurfacesLivesyncFromService(
    segmentationService,
    segmentationId
  );
  if (!packed.meshCount) {
    console.warn(
      `${LOG_PREFIX} LiveSync mesh publish skipped: no usable Surface geometry`
    );
    return { ...empty, segmentationCount: packed.segmentationCount };
  }

  return publishPackedSurfacesLivesync({
    client,
    topic: topicTrim,
    packed,
    logLabel: 'LiveSync',
  });
}
