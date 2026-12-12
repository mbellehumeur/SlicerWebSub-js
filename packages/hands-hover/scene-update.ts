/**
 * LiveScene helpers + 3D camera ops for HandsHover → Hub scene-update.
 */

export const IRA_CAM_NODE_ID = 'cam1';
export const IRA_VOL_NODE_ID = 'vol1';

export type SceneDoc = {
  blobBase?: string;
  nodes?: Record<string, unknown>;
};

export type CameraPose = {
  position: [number, number, number];
  focalPoint: [number, number, number];
  viewUp: [number, number, number];
  viewAngle: number;
  name?: string;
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

function asVec3(v: unknown): [number, number, number] | null {
  if (!Array.isArray(v) || v.length < 3) return null;
  const a = Number(v[0]);
  const b = Number(v[1]);
  const c = Number(v[2]);
  if (![a, b, c].every(Number.isFinite)) return null;
  return [a, b, c];
}

export function cameraPoseFromSceneDoc(
  doc: SceneDoc | null | undefined
): CameraPose | null {
  const cam = doc?.nodes?.[IRA_CAM_NODE_ID] as
    | {
        position?: unknown;
        focalPoint?: unknown;
        viewUp?: unknown;
        viewAngle?: unknown;
        name?: unknown;
      }
    | undefined;
  if (!cam) return null;
  const position = asVec3(cam.position);
  const focalPoint = asVec3(cam.focalPoint);
  const viewUp = asVec3(cam.viewUp);
  const viewAngle = Number(cam.viewAngle);
  if (!position || !focalPoint || !viewUp) return null;
  return {
    position,
    focalPoint,
    viewUp,
    viewAngle: Number.isFinite(viewAngle) && viewAngle > 0 ? viewAngle : 30,
    name: String(cam.name || 'Camera'),
  };
}

export type VolumeBounds = {
  center: [number, number, number];
  radius: number;
};

function ijkToRas(
  m: number[],
  i: number,
  j: number,
  k: number
): [number, number, number] {
  return [
    m[0] * i + m[1] * j + m[2] * k + m[3],
    m[4] * i + m[5] * j + m[6] * k + m[7],
    m[8] * i + m[9] * j + m[10] * k + m[11],
  ];
}

/** RAS AABB center + half-diagonal from vol1 dims + ijkToRAS. */
export function volumeBoundsFromSceneDoc(
  doc: SceneDoc | null | undefined
): VolumeBounds | null {
  const vol = doc?.nodes?.[IRA_VOL_NODE_ID] as
    | { dims?: unknown; ijkToRAS?: unknown }
    | undefined;
  const dims = asVec3(vol?.dims);
  const mRaw = vol?.ijkToRAS;
  if (!dims || !Array.isArray(mRaw) || mRaw.length < 16) return null;
  const m = mRaw.map(Number);
  if (!m.every(Number.isFinite)) return null;
  const nx = Math.max(1, dims[0]);
  const ny = Math.max(1, dims[1]);
  const nz = Math.max(1, dims[2]);
  // Continuous IJK extent [0, dim] matches IRA / VTK image corners.
  const corners: [number, number, number][] = [];
  for (const i of [0, nx]) {
    for (const j of [0, ny]) {
      for (const k of [0, nz]) {
        corners.push(ijkToRas(m, i, j, k));
      }
    }
  }
  let lo: [number, number, number] = [...corners[0]];
  let hi: [number, number, number] = [...corners[0]];
  for (const p of corners) {
    lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1]), Math.min(lo[2], p[2])];
    hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1]), Math.max(hi[2], p[2])];
  }
  const center: [number, number, number] = [
    (lo[0] + hi[0]) / 2,
    (lo[1] + hi[1]) / 2,
    (lo[2] + hi[2]) / 2,
  ];
  const radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  if (!(radius > 1e-6)) return null;
  return { center, radius };
}

export function volumeCenterFromSceneDoc(
  doc: SceneDoc | null | undefined
): [number, number, number] {
  const bounds = volumeBoundsFromSceneDoc(doc);
  if (bounds) return bounds.center;
  const vol = doc?.nodes?.[IRA_VOL_NODE_ID] as { ijkToRAS?: unknown } | undefined;
  const m = vol?.ijkToRAS;
  if (Array.isArray(m) && m.length >= 16) {
    const x = Number(m[3]);
    const y = Number(m[7]);
    const z = Number(m[11]);
    if ([x, y, z].every(Number.isFinite)) return [x, y, z];
  }
  const cam = cameraPoseFromSceneDoc(doc);
  if (cam) return cam.focalPoint;
  return [0, 0, 0];
}

/** Anatomical look-from dirs matching IRA 3D compass (camera-control.ts). */
export type AnatomicalViewDir = 'R' | 'L' | 'A' | 'P' | 'S' | 'I';

const ANATOMICAL_VIEW_DIRS: Record<
  AnatomicalViewDir,
  { dir: [number, number, number]; up: [number, number, number] }
> = {
  R: { dir: [1, 0, 0], up: [0, 0, 1] },
  L: { dir: [-1, 0, 0], up: [0, 0, 1] },
  A: { dir: [0, 1, 0], up: [0, 0, 1] },
  P: { dir: [0, -1, 0], up: [0, 0, 1] },
  S: { dir: [0, 0, 1], up: [0, 1, 0] },
  I: { dir: [0, 0, -1], up: [0, 1, 0] },
};

/** Same pose as IRA compass click: look from ``which`` toward center at radius×distMul. */
export function lookFromAnatomicalPose(
  which: AnatomicalViewDir,
  center: [number, number, number],
  radius: number,
  pose?: CameraPose | null,
  distMul = 2.6
): CameraPose {
  const v = ANATOMICAL_VIEW_DIRS[which];
  const dist = Math.max(1e-6, radius) * distMul;
  return {
    position: [
      center[0] + v.dir[0] * dist,
      center[1] + v.dir[1] * dist,
      center[2] + v.dir[2] * dist,
    ],
    focalPoint: [center[0], center[1], center[2]],
    viewUp: [v.up[0], v.up[1], v.up[2]],
    viewAngle: pose?.viewAngle && pose.viewAngle > 0 ? pose.viewAngle : 30,
    name: pose?.name || 'Camera',
  };
}

/** Thumbs-up / compass-A: Anterior look-from using vol bounds, else camera distance. */
export function applyLookFromA(
  pose: CameraPose,
  doc: SceneDoc | null | undefined
): CameraPose {
  const bounds = volumeBoundsFromSceneDoc(doc);
  if (bounds) {
    return lookFromAnatomicalPose('A', bounds.center, bounds.radius, pose);
  }
  const center = volumeCenterFromSceneDoc(doc);
  const offset = sub(pose.position, pose.focalPoint);
  const camDist = Math.hypot(offset[0], offset[1], offset[2]);
  const radius = Math.max(camDist / 2.6, 1e-3);
  return lookFromAnatomicalPose('A', center, radius, pose);
}

function normalize(v: [number, number, number]): [number, number, number] {
  const n = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  if (n < 1e-12) return [0, 0, 0];
  return [v[0] / n, v[1] / n, v[2] / n];
}

function cross(
  a: [number, number, number],
  b: [number, number, number]
): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function add(
  a: [number, number, number],
  b: [number, number, number]
): [number, number, number] {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(
  a: [number, number, number],
  s: number
): [number, number, number] {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function sub(
  a: [number, number, number],
  b: [number, number, number]
): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function rotateAroundAxis(
  point: [number, number, number],
  axis: [number, number, number],
  angleDeg: number
): [number, number, number] {
  const angle = (angleDeg * Math.PI) / 180;
  const u = normalize(axis);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Rodrigues
  const term1 = scale(point, cos);
  const term2 = scale(cross(u, point), sin);
  const term3 = scale(u, dot(u, point) * (1 - cos));
  return add(add(term1, term2), term3);
}

function dot(
  a: [number, number, number],
  b: [number, number, number]
): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Clamp per-frame rotation like HandsHover SlicerActions.rotate. */
function clampDeg(v: number, limit = 30): number {
  return Math.max(-limit, Math.min(limit, v));
}

export function applyRotate(
  pose: CameraPose,
  dAzimuth: number,
  dElevation: number
): CameraPose {
  // Negate both axes: selfie-mirrored landmarks + VTK-style rotate felt inverted
  // on IRA/OHIF (hand drag direction vs orbit).
  const az = clampDeg(-dAzimuth);
  const el = clampDeg(-dElevation);
  let position = [...pose.position] as [number, number, number];
  let focal = [...pose.focalPoint] as [number, number, number];
  let viewUp = normalize(pose.viewUp);

  // VTK-style: Azimuth around viewUp, Elevation around camera right.
  const direction = normalize(sub(focal, position));
  const right = normalize(cross(direction, viewUp));
  const offset = sub(position, focal);
  let rotated = rotateAroundAxis(offset, viewUp, -az);
  rotated = rotateAroundAxis(rotated, right, el);
  position = add(focal, rotated);
  viewUp = normalize(rotateAroundAxis(viewUp, right, el));
  // Re-orthogonalize
  const dir2 = normalize(sub(focal, position));
  const right2 = normalize(cross(dir2, viewUp));
  viewUp = normalize(cross(right2, dir2));

  return { ...pose, position, focalPoint: focal, viewUp };
}

export function applyPan(
  pose: CameraPose,
  dx: number,
  dy: number
): CameraPose {
  const position = pose.position;
  const focal = pose.focalPoint;
  const direction = normalize(sub(focal, position));
  const right = normalize(cross(direction, pose.viewUp));
  const up = normalize(cross(right, direction));
  const distance = Math.hypot(
    position[0] - focal[0],
    position[1] - focal[1],
    position[2] - focal[2]
  );
  const height =
    2.0 * distance * Math.tan(((pose.viewAngle / 2) * Math.PI) / 180);
  const shift = scale(add(scale(right, -dx), scale(up, dy)), height);
  return {
    ...pose,
    position: add(position, shift),
    focalPoint: add(focal, shift),
  };
}

export function applyZoom(pose: CameraPose, factor: number): CameraPose {
  if (!(factor > 0)) return pose;
  const position = pose.position;
  const focal = pose.focalPoint;
  const offset = sub(position, focal);
  // Dolly: factor > 1 → closer (zoom in), matching HandsHover camera.Dolly
  const next = add(focal, scale(offset, 1 / factor));
  return { ...pose, position: next };
}

export function applyRecenter(
  pose: CameraPose,
  center: [number, number, number]
): CameraPose {
  const offset = sub(pose.position, pose.focalPoint);
  const dist = Math.hypot(offset[0], offset[1], offset[2]);
  const safeDist = dist > 10 ? dist : 400;
  const direction = normalize(offset);
  const fallbackDir: [number, number, number] =
    Math.hypot(direction[0], direction[1], direction[2]) > 0.1
      ? direction
      : [0, -1, 0];
  return {
    ...pose,
    focalPoint: center,
    position: add(center, scale(fallbackDir, safeDist)),
  };
}

export function buildCameraPutOps(pose: CameraPose): Array<Record<string, unknown>> {
  return [
    {
      op: 'put',
      id: IRA_CAM_NODE_ID,
      node: {
        type: 'camera',
        id: IRA_CAM_NODE_ID,
        name: pose.name || 'Camera',
        position: pose.position,
        focalPoint: pose.focalPoint,
        viewUp: pose.viewUp,
        viewAngle: pose.viewAngle,
      },
    },
  ];
}

/** IRA layoutName for HandsHover ViewMode (Red/Green/Yellow/Oblique). */
export function iraSliceLayoutFromViewMode(mode: string): string | null {
  if (mode === 'Red' || mode === 'Green' || mode === 'Yellow' || mode === 'Oblique') {
    return mode;
  }
  return null;
}

export function iraSliceNodeId(layout: string): string {
  return `iraSlice-${layout}`;
}

function sliceNodeCenterAndNormal(
  node: Record<string, unknown>
): {
  center: [number, number, number];
  normal: [number, number, number];
  slabMm: number;
  node: Record<string, unknown>;
} | null {
  const m = node.sliceToRAS;
  if (!Array.isArray(m) || m.length < 16) return null;
  const nums = m.map(Number);
  if (!nums.every(Number.isFinite)) return null;
  const normal: [number, number, number] = [nums[2], nums[6], nums[10]];
  const center: [number, number, number] = [nums[3], nums[7], nums[11]];
  const nLen = Math.hypot(normal[0], normal[1], normal[2]);
  if (!(nLen > 1e-9)) return null;
  const unit: [number, number, number] = [
    normal[0] / nLen,
    normal[1] / nLen,
    normal[2] / nLen,
  ];
  const fov = node.fieldOfView;
  let slabMm = 1;
  if (Array.isArray(fov) && fov.length >= 3) {
    const s = Number(fov[2]);
    if (Number.isFinite(s) && s > 0) slabMm = s;
  }
  return { center, normal: unit, slabMm, node };
}

/**
 * Nudge iraSlice-{layout} center along plane normal by `steps` slabs.
 * Returns put ops + updated scene doc, or null when the slice node is missing.
 */
export function applySliceScrollSteps(
  doc: SceneDoc | null | undefined,
  layout: string,
  steps: number
): { ops: Array<Record<string, unknown>>; sceneDoc: SceneDoc } | null {
  if (!steps || !Number.isFinite(steps)) return null;
  const id = iraSliceNodeId(layout);
  const prev = doc?.nodes?.[id];
  if (!prev || typeof prev !== 'object') return null;
  const parsed = sliceNodeCenterAndNormal(prev as Record<string, unknown>);
  if (!parsed) return null;
  const delta = steps * parsed.slabMm;
  const nextCenter: [number, number, number] = [
    parsed.center[0] + parsed.normal[0] * delta,
    parsed.center[1] + parsed.normal[1] * delta,
    parsed.center[2] + parsed.normal[2] * delta,
  ];
  const m = Array.isArray(parsed.node.sliceToRAS)
    ? [...(parsed.node.sliceToRAS as number[])]
    : [];
  if (m.length < 16) return null;
  m[3] = nextCenter[0];
  m[7] = nextCenter[1];
  m[11] = nextCenter[2];
  const nextNode = {
    ...(parsed.node as Record<string, unknown>),
    type: 'view',
    kind: 'slice',
    id,
    sliceToRAS: m,
  };
  const nodes = { ...(doc?.nodes || {}) };
  nodes[id] = nextNode;
  return {
    ops: [{ op: 'put', id, node: nextNode }],
    sceneDoc: { ...(doc || {}), nodes },
  };
}

/** OHIF-compatible stack scroll op (IRA applyOp no-ops unknown op kinds). */
export function buildStackScrollOps(
  activeViewId: string | null | undefined,
  delta: number
): Array<Record<string, unknown>> {
  if (!delta || !Number.isFinite(delta)) return [];
  const id = String(activeViewId || '').trim() || 'stack';
  return [{ op: 'scroll', id, delta: Math.trunc(delta) }];
}

/** OHIF stack zoom (multiplicative factor; IRA ignores unknown op kinds). */
export function buildStackZoomOps(
  activeViewId: string | null | undefined,
  factor: number
): Array<Record<string, unknown>> {
  if (!(factor > 0) || !Number.isFinite(factor) || factor === 1) return [];
  const id = String(activeViewId || '').trim() || 'stack';
  return [{ op: 'zoom', id, factor }];
}

/** OHIF stack pan (normalized dx/dy; IRA ignores unknown op kinds). */
export function buildStackPanOps(
  activeViewId: string | null | undefined,
  dx: number,
  dy: number
): Array<Record<string, unknown>> {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return [];
  if (!dx && !dy) return [];
  const id = String(activeViewId || '').trim() || 'stack';
  return [{ op: 'pan', id, dx, dy }];
}

/** OHIF: cycle active grid viewport by delta (±1). IRA ignores unknown op kinds. */
export function buildActivateViewportOps(
  delta: number
): Array<Record<string, unknown>> {
  if (!delta || !Number.isFinite(delta)) return [];
  return [{ op: 'activateViewport', delta: Math.trunc(delta) }];
}

/** Merge a camera put into an optimistic scene doc so subsequent ops compose. */
export function sceneDocWithCamera(
  doc: SceneDoc | null,
  pose: CameraPose
): SceneDoc {
  const nodes = { ...(doc?.nodes || {}) };
  nodes[IRA_CAM_NODE_ID] = {
    type: 'camera',
    id: IRA_CAM_NODE_ID,
    name: pose.name || 'Camera',
    position: pose.position,
    focalPoint: pose.focalPoint,
    viewUp: pose.viewUp,
    viewAngle: pose.viewAngle,
  };
  return { ...(doc || {}), nodes };
}

export function defaultCameraPose(
  doc: SceneDoc | null | undefined
): CameraPose {
  const existing = cameraPoseFromSceneDoc(doc);
  if (existing) return existing;
  const center = volumeCenterFromSceneDoc(doc);
  return {
    position: [center[0], center[1] - 400, center[2]],
    focalPoint: center,
    viewUp: [0, 0, 1],
    viewAngle: 30,
    name: 'Camera',
  };
}
