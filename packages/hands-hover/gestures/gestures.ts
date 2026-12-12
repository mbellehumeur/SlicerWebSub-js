/**
 * One-handed gesture engine: poses + motion → commands.
 * Ported from HandsHover (Paul Martre) — Apache-2.0.
 */

import { OneEuroFilter2D } from './filters.ts';
import {
  ControlTracker,
  HandClassifier,
  palmCenter,
  type PoseName,
  type RawHand,
} from './hands.ts';

export const VIEW_ORDER = [
  '3D',
  'Red',
  'Green',
  'Yellow',
  'Oblique',
  'Stack',
] as const;
export type ViewMode = (typeof VIEW_ORDER)[number];

export function isViewMode(value: unknown): value is ViewMode {
  return (
    typeof value === 'string' &&
    (VIEW_ORDER as readonly string[]).includes(value)
  );
}

export type GestureEvent =
  | ['mode', ViewMode, boolean]
  | ['progress', string | null, number]
  | ['action', string | null]
  | ['scroll', ViewMode, number]
  | ['slice_zoom', ViewMode, number]
  | ['slice_pan', ViewMode, number, number]
  | ['slice_fit', ViewMode]
  | ['swipe', number]
  | ['rotate', number, number]
  | ['pan', number, number]
  | ['zoom', number]
  | ['recenter'];

export type HandObs = {
  pose: PoseName;
  x: number;
  y: number;
};

export type EngineConfig = {
  hold_pause_s: number;
  hold_recenter_s: number;
  scroll_step: number;
  scroll_accel_max: number;
  scroll_accel_speed: number;
  invert_scroll: boolean;
  zoom_gain: number;
  slice_zoom_gain: number;
  rotate_gain_deg: number;
  pan_gain: number;
  swipe_distance: number;
  swipe_window_s: number;
};

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  hold_pause_s: 1.0,
  hold_recenter_s: 1.0,
  scroll_step: 0.02,
  scroll_accel_max: 4.0,
  scroll_accel_speed: 0.25,
  invert_scroll: false,
  zoom_gain: 3.0,
  slice_zoom_gain: 3.0,
  rotate_gain_deg: 180.0,
  pan_gain: 1.0,
  swipe_distance: 0.15,
  swipe_window_s: 0.6,
};

const ENGAGE_3D: Partial<Record<PoseName, string>> = {
  fist: 'zoom',
  pinch: 'rotate',
  index: 'pan',
  v: 'swipe',
};

const ENGAGE_SLICE: Partial<Record<PoseName, string>> = {
  pinch: 'scroll',
  fist: 'slice_zoom',
  index: 'slice_pan',
  v: 'swipe',
};

type ActionState = {
  kind: string;
  pose: PoseName;
  t0: number;
  lt: number;
  lx: number;
  ly: number;
  acc: number;
  history: Array<[number, number, number]>;
  swiped: boolean;
};

class PoseDebouncer {
  delay: number;
  stable: PoseName | null = null;
  candidate: PoseName | null = null;
  since = 0;

  constructor(delay = 0.08) {
    this.delay = delay;
  }

  reset(): void {
    this.stable = null;
    this.candidate = null;
    this.since = 0;
  }

  update(raw: PoseName | null, t: number): PoseName | null {
    if (raw == null) {
      this.reset();
      return null;
    }
    if (raw === this.stable) {
      this.candidate = null;
      return this.stable;
    }
    if (raw !== this.candidate) {
      this.candidate = raw;
      this.since = t;
    }
    if (t - this.since >= this.delay) {
      this.stable = raw;
      this.candidate = null;
      return this.stable;
    }
    return this.stable;
  }
}

export class GestureEngine {
  cfg: EngineConfig;
  mode: ViewMode = '3D';
  paused = false;
  action: ActionState | null = null;
  hold_start: Record<string, number> = {};
  hold_lock = false;

  constructor(config?: Partial<EngineConfig>) {
    this.cfg = { ...DEFAULT_ENGINE_CONFIG, ...config };
  }

  reset(): GestureEvent[] {
    const events = this.release();
    this.mode = '3D';
    this.paused = false;
    this.hold_start = {};
    this.hold_lock = false;
    events.push(['mode', this.mode, this.paused]);
    return events;
  }

  /** Force view mode (e.g. from Image Display STATUS sceneview). */
  setMode(mode: ViewMode): GestureEvent[] {
    if (mode === this.mode) return [];
    const events = this.release();
    this.mode = mode;
    events.push(['mode', this.mode, this.paused]);
    return events;
  }

  release(): GestureEvent[] {
    const events: GestureEvent[] = [];
    if (this.action != null) {
      events.push(['action', null]);
    }
    this.action = null;
    return events;
  }

  update(
    t: number,
    hands: { C?: HandObs; S?: HandObs }
  ): GestureEvent[] {
    const events: GestureEvent[] = [];
    const c = hands.C;
    const s = hands.S;

    const both_fists =
      c != null && s != null && c.pose === 'fist' && s.pose === 'fist';
    if (both_fists && this.action != null) {
      events.push(...this.release());
    }

    let candidate: string | null = null;
    if (both_fists) candidate = 'pause';
    else if (
      !this.paused &&
      this.action == null &&
      c != null &&
      c.pose === 'thumb_up'
    ) {
      candidate = 'recenter';
    }

    const [fired, progress] = this._updateHolds(t, candidate);
    events.push(['progress', progress[0], progress[1]]);
    if (fired) events.push(...this._fire(fired));

    if (this.action != null) {
      const a = this.action;
      const keeps =
        c != null &&
        (c.pose === a.pose || (a.kind === 'swipe' && c.pose === 'other'));
      if (keeps) events.push(...this._continueAction(t, c!));
      else events.push(...this._endAction());
    }

    if (
      this.action == null &&
      c != null &&
      !this.paused &&
      !both_fists &&
      !fired
    ) {
      events.push(...this._tryEngage(t, c));
    }
    return events;
  }

  private _updateHolds(
    t: number,
    candidate: string | null
  ): [string | null, [string | null, number]] {
    if (this.hold_lock) {
      if (candidate == null) {
        this.hold_lock = false;
        this.hold_start = {};
      }
      return [null, [null, 0]];
    }
    if (candidate == null) {
      this.hold_start = {};
      return [null, [null, 0]];
    }
    const duration =
      candidate === 'pause' ? this.cfg.hold_pause_s : this.cfg.hold_recenter_s;
    let start = this.hold_start[candidate];
    if (start == null) {
      this.hold_start = { [candidate]: t };
      start = t;
    }
    const frac = duration > 0 ? (t - start) / duration : 1;
    if (frac >= 1) {
      this.hold_start = {};
      this.hold_lock = true;
      return [candidate, [candidate, 1]];
    }
    return [null, [candidate, frac]];
  }

  private _fire(key: string): GestureEvent[] {
    const events: GestureEvent[] = [];
    if (key === 'pause') {
      this.paused = !this.paused;
      events.push(...this.release());
      events.push(['mode', this.mode, this.paused]);
    } else if (key === 'recenter') {
      if (this.mode === '3D') events.push(['recenter']);
      else events.push(['slice_fit', this.mode]);
    }
    return events;
  }

  /** Cycle local VIEW_ORDER (IRA); OHIF uses Hub activateViewport instead. */
  cycleView(step: number): GestureEvent[] {
    const i = VIEW_ORDER.indexOf(this.mode);
    this.mode = VIEW_ORDER[(i + step + VIEW_ORDER.length) % VIEW_ORDER.length];
    return [['mode', this.mode, this.paused]];
  }

  private _tryEngage(t: number, c: HandObs): GestureEvent[] {
    const table = this.mode === '3D' ? ENGAGE_3D : ENGAGE_SLICE;
    const kind = table[c.pose];
    if (!kind) return [];
    this.action = {
      kind,
      pose: c.pose,
      t0: t,
      lt: t,
      lx: c.x,
      ly: c.y,
      acc: 0,
      history: [[t, c.x, c.y]],
      swiped: false,
    };
    return [['action', kind]];
  }

  private _continueAction(t: number, c: HandObs): GestureEvent[] {
    const a = this.action!;
    const cfg = this.cfg;
    const dx = c.x - a.lx;
    const dy = c.y - a.ly;
    const dt = Math.max(t - a.lt, 1e-3);
    a.lx = c.x;
    a.ly = c.y;
    a.lt = t;
    const kind = a.kind;
    const events: GestureEvent[] = [];

    if (kind === 'swipe') {
      if (!a.swiped) {
        const hist = a.history.filter(
          (h) => t - h[0] <= cfg.swipe_window_s
        );
        hist.push([t, c.x, c.y]);
        a.history = hist;
        for (const [, x0, y0] of hist) {
          const sx = c.x - x0;
          const sy = c.y - y0;
          if (Math.abs(sx) >= cfg.swipe_distance && Math.abs(sx) > 2 * Math.abs(sy)) {
            a.swiped = true;
            events.push(['swipe', sx > 0 ? 1 : -1]);
            break;
          }
        }
      }
    } else if (kind === 'scroll') {
      const speed = Math.abs(dy) / dt;
      const accel = Math.min(
        cfg.scroll_accel_max,
        Math.max(1, speed / Math.max(cfg.scroll_accel_speed, 1e-6))
      );
      const sign = cfg.invert_scroll ? 1 : -1;
      a.acc += (sign * dy * accel) / Math.max(cfg.scroll_step, 1e-6);
      const n = a.acc > 0 ? Math.floor(a.acc) : Math.ceil(a.acc);
      if (n) {
        a.acc -= n;
        events.push(['scroll', this.mode, n]);
      }
    } else if (kind === 'slice_zoom') {
      if (dy) events.push(['slice_zoom', this.mode, Math.exp(-dy * cfg.slice_zoom_gain)]);
    } else if (kind === 'slice_pan') {
      if (dx || dy) {
        events.push([
          'slice_pan',
          this.mode,
          dx * cfg.pan_gain,
          dy * cfg.pan_gain,
        ]);
      }
    } else if (kind === 'zoom') {
      if (dy) events.push(['zoom', Math.exp(-dy * cfg.zoom_gain)]);
    } else if (kind === 'rotate') {
      if (dx || dy) {
        events.push([
          'rotate',
          -dx * cfg.rotate_gain_deg,
          dy * cfg.rotate_gain_deg,
        ]);
      }
    } else if (kind === 'pan') {
      if (dx || dy) {
        events.push(['pan', dx * cfg.pan_gain, dy * cfg.pan_gain]);
      }
    }
    return events;
  }

  private _endAction(): GestureEvent[] {
    this.action = null;
    return [['action', null]];
  }
}

export type PipelineConfig = {
  pose_confirm_s: number;
  missing_grace_s: number;
  filter_min_cutoff: number;
  filter_beta: number;
  pinch_on: number;
  pinch_off: number;
  engine: Partial<EngineConfig>;
};

export const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  pose_confirm_s: 0.08,
  missing_grace_s: 0.15,
  filter_min_cutoff: 1.5,
  filter_beta: 4.0,
  pinch_on: 0.3,
  pinch_off: 0.45,
  engine: {},
};

const ROLES = ['C', 'S'] as const;

export class GesturePipeline {
  cfg: PipelineConfig;
  control = new ControlTracker();
  classifiers: Record<string, HandClassifier>;
  debouncers: Record<string, PoseDebouncer>;
  filters: Record<string, OneEuroFilter2D>;
  engine: GestureEngine;
  private _last_obs: Record<string, [number, HandObs]> = {};

  constructor(config?: Partial<PipelineConfig>) {
    this.cfg = {
      ...DEFAULT_PIPELINE_CONFIG,
      ...config,
      engine: { ...DEFAULT_PIPELINE_CONFIG.engine, ...config?.engine },
    };
    this.classifiers = {
      C: new HandClassifier(this.cfg.pinch_on, this.cfg.pinch_off),
      S: new HandClassifier(this.cfg.pinch_on, this.cfg.pinch_off),
    };
    this.debouncers = {
      C: new PoseDebouncer(this.cfg.pose_confirm_s),
      S: new PoseDebouncer(this.cfg.pose_confirm_s),
    };
    this.filters = {
      C: new OneEuroFilter2D(this.cfg.filter_min_cutoff, this.cfg.filter_beta),
      S: new OneEuroFilter2D(this.cfg.filter_min_cutoff, this.cfg.filter_beta),
    };
    this.engine = new GestureEngine(this.cfg.engine);
  }

  reset(): GestureEvent[] {
    this.control.reset();
    this._last_obs = {};
    for (const r of ROLES) {
      this.classifiers[r].reset();
      this.debouncers[r].reset();
      this.filters[r].reset();
    }
    return this.engine.reset();
  }

  setMode(mode: ViewMode): GestureEvent[] {
    return this.engine.setMode(mode);
  }

  cycleView(step: number): GestureEvent[] {
    return this.engine.cycleView(step);
  }

  setFilter(min_cutoff?: number | null, beta?: number | null): void {
    for (const f of Object.values(this.filters)) {
      f.configure(min_cutoff, beta);
    }
  }

  process(
    t: number,
    rawHands: RawHand[]
  ): {
    events: GestureEvent[];
    assigned: { C?: RawHand; S?: RawHand };
    info: Record<string, { raw: PoseName | null; pose: PoseName | null; x: number; y: number }>;
  } {
    const assigned = this.control.assign(t, rawHands);
    const observations: { C?: HandObs; S?: HandObs } = {};
    const info: Record<
      string,
      { raw: PoseName | null; pose: PoseName | null; x: number; y: number }
    > = {};

    for (const role of ROLES) {
      const hand = assigned[role];
      if (hand == null) {
        const last = this._last_obs[role];
        if (
          role === 'C' &&
          last != null &&
          t - last[0] <= this.cfg.missing_grace_s
        ) {
          observations[role] = last[1];
          continue;
        }
        delete this._last_obs[role];
        this.debouncers[role].update(null, t);
        this.classifiers[role].reset();
        this.filters[role].reset();
        continue;
      }
      const raw_pose = this.classifiers[role].classify(hand.lm, hand.wlm);
      const pose = this.debouncers[role].update(raw_pose, t);
      const [cx, cy] = palmCenter(hand.lm);
      const [fx, fy] = this.filters[role].call(t, cx, cy);
      info[role] = { raw: raw_pose, pose, x: fx, y: fy };
      if (pose != null) {
        const obs: HandObs = { pose, x: fx, y: fy };
        observations[role] = obs;
        this._last_obs[role] = [t, obs];
      }
    }

    const events = this.engine.update(t, observations);
    return { events, assigned, info };
  }
}
