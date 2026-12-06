/**
 * Synthetic hands (21 landmarks) for gesture tests without a camera.
 * Ported from HandsHover (Paul Martre) — Apache-2.0.
 */

import type { LandmarkList, PoseName, RawHand, Vec3 } from './hands.ts';

const MCP: Record<string, Vec3> = {
  index: [0.025, 0.085, 0],
  middle: [0.005, 0.09, 0],
  ring: [-0.015, 0.085, 0],
  pinky: [-0.032, 0.075, 0],
};

const LENGTHS: Record<string, [number, number, number]> = {
  index: [0.04, 0.025, 0.02],
  middle: [0.045, 0.028, 0.022],
  ring: [0.042, 0.027, 0.021],
  pinky: [0.032, 0.02, 0.018],
};

const ORDER = ['index', 'middle', 'ring', 'pinky'] as const;
const THUMB_CMC: Vec3 = [0.03, 0.02, 0.01];
const THUMB_LENGTHS = [0.035, 0.03, 0.025] as const;

const EXT: [number, number, number] = [5, 5, 5];
const FOLD: [number, number, number] = [90, 100, 70];
const OK_CURL: [number, number, number] = [40, 60, 40];

const POSE_FLEXION: Record<string, Record<string, [number, number, number]>> = {
  open: Object.fromEntries(ORDER.map((f) => [f, EXT])),
  fist: Object.fromEntries(ORDER.map((f) => [f, FOLD])),
  index: { index: EXT, middle: FOLD, ring: FOLD, pinky: FOLD },
  v: { index: EXT, middle: EXT, ring: FOLD, pinky: FOLD },
  pinch: { index: OK_CURL, middle: EXT, ring: EXT, pinky: EXT },
  thumb_up: Object.fromEntries(ORDER.map((f) => [f, FOLD])),
};

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function lerp(a: Vec3, b: Vec3, f: number): Vec3 {
  return [
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f,
  ];
}

function finger(
  mcp: Vec3,
  lengths: [number, number, number],
  flex_deg: [number, number, number]
): Vec3[] {
  const pts: Vec3[] = [mcp];
  let theta = 0;
  let p = mcp;
  for (let i = 0; i < 3; i++) {
    theta += (flex_deg[i] * Math.PI) / 180;
    const d: Vec3 = [0, Math.cos(theta), Math.sin(theta)];
    p = add(p, scale(d, lengths[i]));
    pts.push(p);
  }
  return pts;
}

function thumbTowards(tip: Vec3): Vec3[] {
  const cmc = THUMB_CMC;
  return [cmc, lerp(cmc, tip, 0.4), lerp(cmc, tip, 0.72), tip];
}

function localHand(pose: string): Vec3[] {
  const flex = POSE_FLEXION[pose];
  const fingers: Record<string, Vec3[]> = {};
  for (const f of ORDER) {
    fingers[f] = finger(MCP[f], LENGTHS[f], flex[f]);
  }
  let tip: Vec3;
  if (pose === 'open') {
    tip = add(
      THUMB_CMC,
      scale([0.8, 0.6, 0], THUMB_LENGTHS[0] + THUMB_LENGTHS[1] + THUMB_LENGTHS[2])
    );
  } else if (pose === 'thumb_up') {
    tip = add(
      THUMB_CMC,
      scale(
        [0.45, 0.88, 0.15],
        THUMB_LENGTHS[0] + THUMB_LENGTHS[1] + THUMB_LENGTHS[2]
      )
    );
  } else if (pose === 'pinch') {
    tip = add(fingers.index[3], [0.006, 0, 0]);
  } else {
    tip = [0, 0.055, 0.04];
  }
  const thumb = thumbTowards(tip);
  const pts: Vec3[] = [[0, 0, 0], ...thumb];
  for (const f of ORDER) pts.push(...fingers[f]);
  return pts;
}

function rotate(
  p: Vec3,
  roll = 0,
  yaw = 0,
  pitch = 0
): Vec3 {
  let [x, y, z] = p;
  let c = Math.cos((roll * Math.PI) / 180);
  let s = Math.sin((roll * Math.PI) / 180);
  [x, y] = [c * x - s * y, s * x + c * y];
  c = Math.cos((yaw * Math.PI) / 180);
  s = Math.sin((yaw * Math.PI) / 180);
  [x, z] = [c * x + s * z, -s * x + c * z];
  c = Math.cos((pitch * Math.PI) / 180);
  s = Math.sin((pitch * Math.PI) / 180);
  [y, z] = [c * y - s * z, s * y + c * z];
  return [x, y, z];
}

export function makeHand(
  pose: Exclude<PoseName, 'other'> | 'open' | 'fist' | 'index' | 'v' | 'pinch' | 'thumb_up',
  cx = 0.5,
  cy = 0.5,
  roll = 0,
  yaw = 0,
  pitch = 0,
  scaleFactor = 2.5,
  score = 0.95
): RawHand {
  const local = localHand(pose).map((p) => rotate(p, roll, yaw, pitch));
  const palm = [local[0], local[5], local[9], local[13], local[17]];
  const px = palm.reduce((a, p) => a + p[0], 0) / 5;
  const py = palm.reduce((a, p) => a + p[1], 0) / 5;
  const lm: LandmarkList = local.map((p) => [
    cx + scaleFactor * (p[0] - px),
    cy - scaleFactor * (p[1] - py),
    scaleFactor * p[2],
  ]);
  const wlm: LandmarkList = local.map((p) => [p[0], -p[1], p[2]]);
  return { lm, wlm, score };
}
