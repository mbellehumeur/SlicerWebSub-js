/**
 * Hand analysis from 21 MediaPipe landmarks.
 * Ported from HandsHover (Paul Martre) — Apache-2.0.
 */

export type Vec3 = [number, number, number];
export type LandmarkList = Vec3[];

export type RawHand = {
  lm: LandmarkList;
  wlm?: LandmarkList | null;
  score?: number;
};

export const WRIST = 0;
export const THUMB_MCP = 2;
export const THUMB_TIP = 4;
export const INDEX_TIP = 8;
export const MIDDLE_MCP = 9;

export const FINGERS: Record<string, [number, number, number, number]> = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
};

export const PALM_POINTS = [0, 5, 9, 13, 17] as const;

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

export const POSES = [
  'open',
  'pinch',
  'fist',
  'index',
  'v',
  'thumb_up',
  'other',
] as const;

export type PoseName = (typeof POSES)[number];

export const POSE_LABELS: Record<PoseName, string> = {
  open: 'open',
  pinch: 'pinch',
  fist: 'fist',
  index: 'index',
  v: 'V',
  thumb_up: 'thumb up',
  other: '?',
};

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function norm(a: Vec3): number {
  return Math.sqrt(dot(a, a));
}

function dist(a: Vec3, b: Vec3): number {
  return norm(sub(a, b));
}

export function palmCenter(landmarks: LandmarkList): [number, number] {
  const n = PALM_POINTS.length;
  let x = 0;
  let y = 0;
  for (const i of PALM_POINTS) {
    x += landmarks[i][0];
    y += landmarks[i][1];
  }
  return [x / n, y / n];
}

type FingerState = 'ext' | 'fold' | 'amb';

function fingerState(
  points: LandmarkList,
  finger: [number, number, number, number]
): FingerState {
  const mcp = points[finger[0]];
  const pip = points[finger[1]];
  const tip = points[finger[3]];
  const wrist = points[WRIST];
  const v1 = sub(mcp, pip);
  const v2 = sub(tip, pip);
  const denom = norm(v1) * norm(v2);
  const cos_pip = denom > 1e-9 ? dot(v1, v2) / denom : 0;
  const d_pip = dist(wrist, pip);
  const ratio = d_pip > 1e-9 ? dist(wrist, tip) / d_pip : 1;
  if (cos_pip < -0.75 && ratio > 1.1) return 'ext';
  if (cos_pip > -0.3 || ratio < 1.0) return 'fold';
  return 'amb';
}

function thumbExtended(points: LandmarkList, palm: number): boolean {
  const n = PALM_POINTS.length;
  const center: Vec3 = [0, 0, 0];
  for (const i of PALM_POINTS) {
    center[0] += points[i][0];
    center[1] += points[i][1];
    center[2] += points[i][2];
  }
  center[0] /= n;
  center[1] /= n;
  center[2] /= n;
  return dist(points[THUMB_TIP], center) / palm > 0.8;
}

function thumbPointsUp(imageLandmarks: LandmarkList): boolean {
  const tip = imageLandmarks[THUMB_TIP];
  const base = imageLandmarks[THUMB_MCP];
  const dx = tip[0] - base[0];
  const dy = base[1] - tip[1];
  return dy > 0 && dy > Math.abs(dx);
}

export class HandClassifier {
  pinch_on: number;
  pinch_off: number;
  pinching = false;

  constructor(pinch_on = 0.3, pinch_off = 0.45) {
    this.pinch_on = pinch_on;
    this.pinch_off = pinch_off;
  }

  reset(): void {
    this.pinching = false;
  }

  classify(
    landmarks: LandmarkList,
    worldLandmarks?: LandmarkList | null
  ): PoseName {
    const pts = worldLandmarks && worldLandmarks.length ? worldLandmarks : landmarks;
    const palm = dist(pts[WRIST], pts[MIDDLE_MCP]);
    if (palm < 1e-9) return 'other';

    const states: Record<string, FingerState> = {};
    for (const [name, f] of Object.entries(FINGERS)) {
      states[name] = fingerState(pts, f);
    }
    const idx = states.index;
    const mid = states.middle;
    const rng = states.ring;
    const pky = states.pinky;

    const pinch_ratio = dist(pts[THUMB_TIP], pts[INDEX_TIP]) / palm;
    if (this.pinching) {
      this.pinching = pinch_ratio < this.pinch_off;
    } else {
      this.pinching = pinch_ratio < this.pinch_on;
    }

    const others_ext =
      Number(mid === 'ext') + Number(rng === 'ext') + Number(pky === 'ext');
    if (this.pinching && others_ext >= 2) return 'pinch';

    const four = [idx, mid, rng, pky];
    const n_ext = four.filter((s) => s === 'ext').length;
    const n_fold = four.filter((s) => s === 'fold').length;

    if (n_ext === 4 || (n_ext === 3 && !four.includes('fold'))) return 'open';
    if (idx === 'ext' && mid === 'ext' && rng !== 'ext' && pky !== 'ext') {
      return 'v';
    }
    if (
      idx === 'ext' &&
      mid !== 'ext' &&
      rng !== 'ext' &&
      pky !== 'ext' &&
      (mid === 'fold' || rng === 'fold')
    ) {
      return 'index';
    }
    if (n_ext === 0 && n_fold >= 3) {
      if (thumbExtended(pts, palm)) {
        return thumbPointsUp(landmarks) ? 'thumb_up' : 'other';
      }
      return 'fist';
    }
    return 'other';
  }
}

export class ControlTracker {
  max_jump: number;
  memory_s: number;
  pos: [number, number] | null = null;
  t: number | null = null;

  constructor(max_jump = 0.25, memory_s = 0.4) {
    this.max_jump = max_jump;
    this.memory_s = memory_s;
  }

  reset(): void {
    this.pos = null;
    this.t = null;
  }

  assign(
    t: number,
    hands: RawHand[]
  ): { C?: RawHand; S?: RawHand } {
    const sorted = [...hands]
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, 2);
    const centers = sorted.map((h) => palmCenter(h.lm));
    let ctrl: number | null = null;
    const remembered =
      this.pos != null && this.t != null && t - this.t <= this.memory_s;
    if (remembered && sorted.length && this.pos) {
      const dists = centers.map((c) =>
        Math.hypot(c[0] - this.pos![0], c[1] - this.pos![1])
      );
      let i = 0;
      for (let k = 1; k < dists.length; k++) {
        if (dists[k] < dists[i]) i = k;
      }
      if (dists[i] <= this.max_jump) ctrl = i;
    }
    if (ctrl === null && sorted.length && !remembered) ctrl = 0;

    const result: { C?: RawHand; S?: RawHand } = {};
    if (ctrl !== null) {
      result.C = sorted[ctrl];
      this.pos = centers[ctrl];
      this.t = t;
      const others = sorted.filter((_, k) => k !== ctrl);
      if (others.length) result.S = others[0];
    }
    return result;
  }
}
