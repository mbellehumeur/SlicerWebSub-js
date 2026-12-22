/**
 * Helpers for Hub scene-update (mrson ops) from the reporting client.
 */

export const IRA_SEG_NODE_ID = 'seg1';

export type SceneSegEntry = {
  id?: string;
  name?: string;
  labelValue: number;
  color?: number[];
  visible?: boolean;
  /** Per-segment opacity 0..1 (also mirrored in color[3] when present). */
  opacity?: number;
};

export type SceneDoc = {
  blobBase?: string;
  nodes?: Record<string, unknown>;
};

export function sceneDocFromContext(context: unknown): SceneDoc | null {
  if (!Array.isArray(context)) return null;
  for (const item of context) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: unknown };
    if (String(row.key || '').toLowerCase() !== 'scene') continue;
    const resource = row.resource;
    if (!resource || typeof resource !== 'object') return null;
    return resource as SceneDoc;
  }
  return null;
}

export function primarySegNodeId(doc: SceneDoc | null | undefined): string {
  if (!doc?.nodes || typeof doc.nodes !== 'object') return IRA_SEG_NODE_ID;
  if (doc.nodes[IRA_SEG_NODE_ID]) return IRA_SEG_NODE_ID;
  for (const [id, n] of Object.entries(doc.nodes)) {
    if (
      n &&
      typeof n === 'object' &&
      (n as { type?: string }).type === 'segmentation'
    ) {
      return id;
    }
  }
  return IRA_SEG_NODE_ID;
}

export function visibilityFromSceneDoc(
  doc: SceneDoc | null | undefined
): {
  segmentVisible: Record<number, boolean>;
  segmentOpacity: Record<number, number>;
  labelsVisible: boolean;
  opacity: number;
} {
  const segmentVisible: Record<number, boolean> = {};
  const segmentOpacity: Record<number, number> = {};
  let labelsVisible = true;
  let opacity = 1;
  const id = primarySegNodeId(doc);
  const node = doc?.nodes?.[id] as
    | {
        labelsVisible?: boolean;
        opacity?: number;
        segments?: SceneSegEntry[];
      }
    | undefined;
  if (node) {
    if (typeof node.labelsVisible === 'boolean') {
      labelsVisible = node.labelsVisible;
    }
    const o = Number(node.opacity);
    if (Number.isFinite(o)) opacity = Math.max(0, Math.min(1, o));
    for (const s of node.segments || []) {
      const lv = Number(s.labelValue);
      if (!Number.isFinite(lv)) continue;
      segmentVisible[lv] = s.visible !== false;
      const fromField = Number(s.opacity);
      const fromColor = Number(s.color?.[3]);
      const so = Number.isFinite(fromField)
        ? fromField
        : Number.isFinite(fromColor)
          ? fromColor
          : 1;
      segmentOpacity[lv] = Math.max(0, Math.min(1, so));
    }
  }
  return {
    segmentVisible,
    segmentOpacity,
    labelsVisible,
    opacity,
  };
}

export function buildSegmentPatchOps(opts: {
  segId: string;
  segments?: SceneSegEntry[];
  labelsVisible?: boolean;
  opacity?: number;
}): Array<Record<string, unknown>> {
  const ops: Array<Record<string, unknown>> = [];
  if (opts.segments) {
    ops.push({
      op: 'patch',
      id: opts.segId,
      path: '#/segments',
      value: opts.segments,
    });
  }
  if (typeof opts.labelsVisible === 'boolean') {
    ops.push({
      op: 'patch',
      id: opts.segId,
      path: '#/labelsVisible',
      value: opts.labelsVisible,
    });
  }
  if (typeof opts.opacity === 'number' && Number.isFinite(opts.opacity)) {
    ops.push({
      op: 'patch',
      id: opts.segId,
      path: '#/opacity',
      value: Math.max(0, Math.min(1, opts.opacity)),
    });
  }
  return ops;
}
