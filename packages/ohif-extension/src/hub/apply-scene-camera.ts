/**
 * Apply Hub/IRA cam1 scene-update poses onto OHIF VOLUME_3D (Cornerstone LPS).
 * Hub LiveScene camera is RAS; Cornerstone world is LPS → flip X and Y.
 */

const LOG = 'HubService(OHIF):';

export const HUB_CAM_NODE_ID = 'cam1';

export type Vec3 = [number, number, number];

export type CameraPose = {
  position: Vec3;
  focalPoint: Vec3;
  viewUp: Vec3;
  viewAngle: number;
};

export type SceneOp = {
  op?: string;
  id?: string;
  path?: string;
  value?: unknown;
  node?: Record<string, unknown>;
};

type ViewportLike = {
  setCamera?: (patch: Record<string, unknown>) => void;
  render?: () => void;
  getCamera?: () => Record<string, unknown>;
};

type CornerstoneViewportServiceLike = {
  getCornerstoneViewport?: (viewportId: string) => ViewportLike | null | undefined;
  getViewportInfo?: (viewportId: string) => unknown;
};

type ViewportGridServiceLike = {
  getActiveViewportId?: () => string | undefined;
  getState?: () => {
    viewports?: Map<
      string,
      {
        viewportId?: string;
        viewportOptions?: { viewportType?: string };
      }
    >;
  };
};

type ServicesManagerLike = {
  services?: {
    viewportGridService?: ViewportGridServiceLike;
    cornerstoneViewportService?: CornerstoneViewportServiceLike;
  };
};

/** RAS ↔ LPS (self-inverse): negate X and Y (normalize -0 → 0). */
export function rasToLps(v: Vec3): Vec3 {
  return [-v[0] || 0, -v[1] || 0, v[2] || 0];
}

export const lpsToRas = rasToLps;

function asVec3(v: unknown): Vec3 | null {
  if (!Array.isArray(v) || v.length < 3) return null;
  const a = Number(v[0]);
  const b = Number(v[1]);
  const c = Number(v[2]);
  if (![a, b, c].every(Number.isFinite)) return null;
  return [a, b, c];
}

function hypot3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale3(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

/** tan(viewAngle/2) for HandsHover-style perspective height ↔ VTK parallelScale. */
export function halfFovTan(viewAngleDeg: number): number {
  const a = Number(viewAngleDeg);
  if (!(Number.isFinite(a) && a > 0)) return Math.tan(((30 / 2) * Math.PI) / 180);
  return Math.tan(((a / 2) * Math.PI) / 180);
}

/** VTK parallelScale (half-height) from camera distance + viewAngle. */
export function parallelScaleFromPoseDistance(
  distance: number,
  viewAngleDeg: number
): number {
  return distance * halfFovTan(viewAngleDeg);
}

/** Camera distance so HandsHover pan height matches parallelScale. */
export function distanceFromParallelScale(
  parallelScale: number,
  viewAngleDeg: number
): number {
  const t = halfFovTan(viewAngleDeg);
  if (!(t > 1e-12)) return parallelScale;
  return parallelScale / t;
}

/** Keep look direction + focal; rewrite |position-focal| to ``distance``. */
export function poseWithDistance(pose: CameraPose, distance: number): CameraPose {
  if (!(distance > 1e-6)) return pose;
  const offset = sub3(pose.position, pose.focalPoint);
  const len = Math.hypot(offset[0], offset[1], offset[2]);
  const dir: Vec3 =
    len > 1e-6 ? scale3(offset, 1 / len) : ([0, -1, 0] as Vec3);
  return {
    ...pose,
    position: add3(pose.focalPoint, scale3(dir, distance)),
  };
}

function poseFromNode(node: Record<string, unknown> | undefined): CameraPose | null {
  if (!node || String(node.type || '') !== 'camera') return null;
  const position = asVec3(node.position);
  const focalPoint = asVec3(node.focalPoint);
  const viewUp = asVec3(node.viewUp);
  if (!position || !focalPoint || !viewUp) return null;
  const viewAngle = Number(node.viewAngle);
  return {
    position,
    focalPoint,
    viewUp,
    viewAngle: Number.isFinite(viewAngle) && viewAngle > 0 ? viewAngle : 30,
  };
}

/** Collect mrson ops from scene / sceneUpdate context rows (IRA-compatible). */
export function opsFromSceneUpdateContext(context: unknown): SceneOp[] {
  if (!Array.isArray(context)) return [];
  const ops: SceneOp[] = [];
  for (const item of context) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: unknown };
    const key = String(row.key || '').toLowerCase();
    if (key !== 'scene' && key !== 'sceneupdate') continue;
    const resource = row.resource;
    if (!resource || typeof resource !== 'object') continue;
    const res = resource as { ops?: unknown };
    if (!Array.isArray(res.ops)) continue;
    for (const op of res.ops) {
      if (op && typeof op === 'object' && typeof (op as SceneOp).op === 'string') {
        ops.push(op as SceneOp);
      }
    }
  }
  return ops;
}

function isCam1Op(op: SceneOp): boolean {
  const id = String(op.id || '').trim();
  if (id === HUB_CAM_NODE_ID) return true;
  if (op.node && String(op.node.type || '') === 'camera') return true;
  return false;
}

/**
 * Fold put/patch ops for cam1 into a single RAS camera pose.
 * Later puts win; patches apply onto the running pose.
 */
export function cameraPoseFromOps(ops: SceneOp[]): CameraPose | null {
  let pose: CameraPose | null = null;
  for (const op of ops) {
    if (!isCam1Op(op)) continue;
    const kind = String(op.op || '').toLowerCase();
    if (kind === 'put') {
      const next = poseFromNode(op.node);
      if (next) pose = next;
      continue;
    }
    if (kind !== 'patch' || !pose) continue;
    const path = String(op.path || '').replace(/^#\//, '');
    if (path === 'position') {
      const v = asVec3(op.value);
      if (v) pose = { ...pose, position: v };
    } else if (path === 'focalPoint') {
      const v = asVec3(op.value);
      if (v) pose = { ...pose, focalPoint: v };
    } else if (path === 'viewUp') {
      const v = asVec3(op.value);
      if (v) pose = { ...pose, viewUp: v };
    } else if (path === 'viewAngle') {
      const a = Number(op.value);
      if (Number.isFinite(a) && a > 0) pose = { ...pose, viewAngle: a };
    }
  }
  return pose;
}

export function cameraPoseRasToLps(pose: CameraPose): CameraPose {
  return {
    position: rasToLps(pose.position),
    focalPoint: rasToLps(pose.focalPoint),
    viewUp: rasToLps(pose.viewUp),
    viewAngle: pose.viewAngle,
  };
}

function isVolume3dType(viewportType: string): boolean {
  const t = viewportType.trim().toLowerCase();
  return t === 'volume3d' || t === 'volume3dnext';
}

/** Prefer active volume3d viewport; else first volume3d in the grid. */
export function resolveVolume3dViewportId(
  servicesManager: ServicesManagerLike
): string | undefined {
  const grid = servicesManager.services?.viewportGridService;
  const viewports = grid?.getState?.()?.viewports;
  if (!viewports?.size) return undefined;

  const active = grid?.getActiveViewportId?.()?.trim();
  if (active) {
    const vp = viewports.get(active);
    const type = String(vp?.viewportOptions?.viewportType || '');
    if (isVolume3dType(type)) return vp?.viewportId ?? active;
  }

  for (const [mapKey, vp] of viewports) {
    const type = String(vp?.viewportOptions?.viewportType || '');
    if (!isVolume3dType(type)) continue;
    return String(vp?.viewportId ?? mapKey);
  }
  return undefined;
}

/**
 * Read the current VOLUME_3D Cornerstone camera (LPS) and return Hub/IRA RAS pose.
 * When ``parallelScale`` is present, rewrite camera distance so HandsHover's
 * perspective pan height (2·d·tan(fov/2)) matches the parallel view height.
 * @returns null when no volume3d viewport or camera vectors are incomplete
 */
export function readCam1PoseFromVolume3D(
  servicesManager: ServicesManagerLike
): CameraPose | null {
  const viewportId = resolveVolume3dViewportId(servicesManager);
  if (!viewportId) return null;
  const cs = servicesManager.services?.cornerstoneViewportService;
  const viewport = cs?.getCornerstoneViewport?.(viewportId);
  const camera = viewport?.getCamera?.();
  if (!camera) return null;

  const positionLps = asVec3(camera.position);
  const focalPointLps = asVec3(camera.focalPoint);
  const viewUpLps = asVec3(camera.viewUp);
  if (!positionLps || !focalPointLps || !viewUpLps) return null;

  const viewAngleRaw = Number(camera.viewAngle);
  const viewAngle =
    Number.isFinite(viewAngleRaw) && viewAngleRaw > 0 ? viewAngleRaw : 30;
  let pose: CameraPose = {
    position: lpsToRas(positionLps),
    focalPoint: lpsToRas(focalPointLps),
    viewUp: lpsToRas(viewUpLps),
    viewAngle,
  };

  const parallelScale = Number(camera.parallelScale);
  if (Number.isFinite(parallelScale) && parallelScale > 0) {
    pose = poseWithDistance(
      pose,
      distanceFromParallelScale(parallelScale, viewAngle)
    );
  }
  return pose;
}

export type Cam1SceneDoc = {
  nodes: {
    [HUB_CAM_NODE_ID]: {
      type: 'camera';
      id: typeof HUB_CAM_NODE_ID;
      name: string;
      position: Vec3;
      focalPoint: Vec3;
      viewUp: Vec3;
      viewAngle: number;
    };
  };
};

/** LiveScene resource with RAS cam1 for STATUS (HandsHover / IRA-compatible). */
export function buildCam1SceneDoc(
  servicesManager: ServicesManagerLike
): Cam1SceneDoc | null {
  const pose = readCam1PoseFromVolume3D(servicesManager);
  if (!pose) return null;
  return {
    nodes: {
      [HUB_CAM_NODE_ID]: {
        type: 'camera',
        id: HUB_CAM_NODE_ID,
        name: 'Camera',
        position: pose.position,
        focalPoint: pose.focalPoint,
        viewUp: pose.viewUp,
        viewAngle: pose.viewAngle,
      },
    },
  };
}

/** Attach LiveScene ``scene`` with cam1 when available; strip stale scene rows. */
export function withSceneContext(
  context: unknown[],
  sceneDoc: Cam1SceneDoc | null | undefined
): unknown[] {
  const withoutScene = (Array.isArray(context) ? context : []).filter(item => {
    if (!item || typeof item !== 'object') return true;
    return (item as { key?: string }).key !== 'scene';
  });
  if (sceneDoc?.nodes?.[HUB_CAM_NODE_ID]) {
    withoutScene.push({ key: 'scene', resource: sceneDoc });
  }
  return withoutScene;
}

/**
 * Apply a Hub/IRA RAS cam1 pose to the OHIF VOLUME_3D viewport (LPS).
 * @returns true when a camera was applied
 */
export function applyCam1ToVolume3D(
  servicesManager: ServicesManagerLike,
  poseRas: CameraPose
): boolean {
  const viewportId = resolveVolume3dViewportId(servicesManager);
  if (!viewportId) {
    console.debug(`${LOG} scene-update cam1: no volume3d viewport`);
    return false;
  }
  const cs = servicesManager.services?.cornerstoneViewportService;
  const viewport = cs?.getCornerstoneViewport?.(viewportId);
  if (!viewport || typeof viewport.setCamera !== 'function') {
    console.debug(
      `${LOG} scene-update cam1: no Cornerstone viewport for`,
      viewportId
    );
    return false;
  }

  const poseLps = cameraPoseRasToLps(poseRas);
  const nextDist = hypot3(poseLps.position, poseLps.focalPoint);
  const patch: Record<string, unknown> = {
    position: poseLps.position,
    focalPoint: poseLps.focalPoint,
    viewUp: poseLps.viewUp,
  };
  const current = viewport.getCamera?.() || {};
  // Volume3D may expose viewAngle on getCamera; set when present.
  if ('viewAngle' in current) {
    patch.viewAngle = poseLps.viewAngle;
  }
  // Parallel VOLUME_3D: drive zoom from Hub dolly distance via the same
  // d ↔ parallelScale lock used when seeding STATUS (not CS physical distance).
  // That keeps pan height and zoom centered without corner drift.
  if (
    'parallelScale' in current &&
    Number.isFinite(nextDist) &&
    nextDist > 1e-6
  ) {
    const nextScale = parallelScaleFromPoseDistance(
      nextDist,
      poseLps.viewAngle
    );
    if (Number.isFinite(nextScale) && nextScale > 0) {
      patch.parallelScale = nextScale;
    }
  }

  viewport.setCamera(patch);
  viewport.render?.();
  console.debug(`${LOG} scene-update cam1 applied (LPS)`, {
    viewportId,
    position: poseLps.position,
    focalPoint: poseLps.focalPoint,
    viewUp: poseLps.viewUp,
    parallelScale: patch.parallelScale,
  });
  return true;
}

/** Parse scene-update context and apply cam1 if present. */
export function applySceneUpdateCam1(
  servicesManager: ServicesManagerLike,
  context: unknown
): boolean {
  const ops = opsFromSceneUpdateContext(context);
  const pose = cameraPoseFromOps(ops);
  if (!pose) return false;
  return applyCam1ToVolume3D(servicesManager, pose);
}
