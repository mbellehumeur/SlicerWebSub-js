/**
 * Apply Hub/HandsHover cam1 scene-update poses onto the WebXR Three.js camera.
 * Hub LiveScene camera is RAS; WebXR is already RAS Z-up (no LPS flip).
 */
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { PerspectiveCamera, Vector3 } from 'three';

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

function asVec3(v: unknown): Vec3 | null {
  if (!Array.isArray(v) || v.length < 3) return null;
  const a = Number(v[0]);
  const b = Number(v[1]);
  const c = Number(v[2]);
  if (![a, b, c].every(Number.isFinite)) return null;
  return [a, b, c];
}

function poseFromNode(
  node: Record<string, unknown> | undefined
): CameraPose | null {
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
      if (
        op &&
        typeof op === 'object' &&
        typeof (op as SceneOp).op === 'string'
      ) {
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

/** Derive cam1 pose from a Hub scene-update message context, if present. */
export function cameraPoseFromSceneUpdateContext(
  context: unknown
): CameraPose | null {
  return cameraPoseFromOps(opsFromSceneUpdateContext(context));
}

type OrbitLike = Pick<OrbitControls, 'target' | 'update'> & {
  target: Vector3;
};

/** Apply RAS cam1 pose to PerspectiveCamera + OrbitControls (no LPS). */
export function applyCam1ToOrbit(
  camera: PerspectiveCamera,
  controls: OrbitLike,
  pose: CameraPose
): void {
  camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
  controls.target.set(
    pose.focalPoint[0],
    pose.focalPoint[1],
    pose.focalPoint[2]
  );
  camera.up.set(pose.viewUp[0], pose.viewUp[1], pose.viewUp[2]);
  if (camera.up.lengthSq() > 1e-12) camera.up.normalize();
  if (Number.isFinite(pose.viewAngle) && pose.viewAngle > 0) {
    camera.fov = pose.viewAngle;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(controls.target);
  controls.update();
}
