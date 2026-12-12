/**
 * Port of HandsHover selftests (Paul Martre) — gesture engine without a camera.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GesturePipeline } from '../../packages/hands-hover/gestures/gestures.ts';
import { ControlTracker, HandClassifier } from '../../packages/hands-hover/gestures/hands.ts';
import { makeHand } from '../../packages/hands-hover/gestures/synthetic.ts';
import type { GestureEvent } from '../../packages/hands-hover/gestures/gestures.ts';
import type { RawHand } from '../../packages/hands-hover/gestures/hands.ts';

const FPS = 30;
const CTRL: [number, number] = [0.6, 0.5];
const OTHER: [number, number] = [0.25, 0.5];

class Sim {
  p = new GesturePipeline();
  t = 0;
  events: GestureEvent[] = [];

  constructor() {
    this.events = this.p.reset();
    this.run(0.3, ['open', ...CTRL] as [string, number, number]);
  }

  run(
    duration: number,
    ctrl: [string, number, number] | null = null,
    other: [string, number, number] | null = null,
    ctrl_move: [number, number] = [0, 0],
    other_move: [number, number] = [0, 0]
  ): GestureEvent[] {
    const n = Math.max(1, Math.round(duration * FPS));
    const out: GestureEvent[] = [];
    for (let i = 0; i < n; i++) {
      const f = (i + 1) / n;
      const hands: RawHand[] = [];
      if (ctrl) {
        hands.push(
          makeHand(
            ctrl[0] as 'open',
            ctrl[1] + ctrl_move[0] * f,
            ctrl[2] + ctrl_move[1] * f,
            0,
            0,
            0,
            2.5,
            0.9
          )
        );
      }
      if (other) {
        hands.push(
          makeHand(
            other[0] as 'open',
            other[1] + other_move[0] * f,
            other[2] + other_move[1] * f,
            0,
            0,
            0,
            2.5,
            0.99
          )
        );
      }
      this.t += 1 / FPS;
      const { events } = this.p.process(this.t, hands);
      out.push(...events);
    }
    this.events.push(...out);
    return out;
  }

  rest(duration = 0.3): GestureEvent[] {
    return this.run(duration, ['open', ...CTRL]);
  }

  go(
    pose: string,
    move: [number, number] = [0, 0],
    duration = 0.6,
    start: [number, number] = CTRL,
    hold = 0
  ): GestureEvent[] {
    let ev: GestureEvent[] = [];
    if (hold > 0) ev = this.run(hold, [pose, ...start]);
    ev = ev.concat(this.run(duration, [pose, ...start], null, move));
    const end: [number, number] = [start[0] + move[0], start[1] + move[1]];
    ev = ev.concat(this.run(0.2, ['open', ...end]));
    this.run(0.3, ['open', ...CTRL]);
    return ev;
  }

  both(pose: string, duration = 1.2): GestureEvent[] {
    let ev = this.run(duration, [pose, ...CTRL], [pose, ...OTHER]);
    ev = ev.concat(this.run(0.3, ['open', ...CTRL]));
    return ev;
  }

  get mode() {
    return this.p.engine.mode;
  }

  get paused() {
    return this.p.engine.paused;
  }
}

function kinds(events: GestureEvent[], kind: string): GestureEvent[] {
  return events.filter((e) => e[0] === kind);
}

function product(events: GestureEvent[], kind: string): number {
  let value = 1;
  for (const e of kinds(events, kind)) value *= Number(e[e.length - 1]);
  return value;
}

function commands(events: GestureEvent[]): GestureEvent[] {
  return events.filter((e) => e[0] !== 'progress' && e[0] !== 'action');
}

describe('HandsHover gesture port', () => {
  it('classifies core poses across orientations', () => {
    const poses = ['open', 'fist', 'index', 'v', 'pinch'] as const;
    for (const roll of [-35, 0, 35]) {
      for (const yaw of [-45, 0, 45]) {
        for (const pitch of [-30, 0, 30]) {
          for (const pose of poses) {
            const h = makeHand(pose, 0.5, 0.5, roll, yaw, pitch);
            const got = new HandClassifier().classify(h.lm, h.wlm);
            assert.equal(
              got,
              pose,
              `pose ${pose} at (${roll},${yaw},${pitch}) → ${got}`
            );
          }
        }
      }
    }
    for (const [roll, yaw, pitch] of [
      [0, 0, 0],
      [12, 0, 0],
      [-10, 0, 0],
      [0, 35, 0],
      [0, -35, 0],
      [0, 0, 20],
    ] as const) {
      const h = makeHand('thumb_up', 0.5, 0.5, roll, yaw, pitch);
      const got = new HandClassifier().classify(h.lm, h.wlm);
      assert.equal(got, 'thumb_up', `thumb_up at (${roll},${yaw},${pitch}) → ${got}`);
    }
  });

  it('keeps first hand in control', () => {
    const ct = new ControlTracker();
    const a = makeHand('open', 0.6, 0.5, 0, 0, 0, 2.5, 0.8);
    let r = ct.assign(0, [a]);
    assert.equal(r.C, a);
    const b = makeHand('open', 0.25, 0.5, 0, 0, 0, 2.5, 0.99);
    r = ct.assign(0.033, [b, makeHand('open', 0.61, 0.5, 0, 0, 0, 2.5, 0.8)]);
    assert.notEqual(r.C, b);
    assert.equal(r.S, b);
    r = ct.assign(0.1, [b]);
    assert.equal(r.C, undefined);
    r = ct.assign(0.6, [b]);
    assert.equal(r.C, b);
  });

  it('runs 3D zoom / rotate / pan / recenter', () => {
    const s = new Sim();
    let ev = s.go('fist', [0, -0.2]);
    assert.ok(product(ev, 'zoom') > 1.5, 'fist up = zoom in');
    ev = s.go('fist', [0, 0.2]);
    assert.ok(product(ev, 'zoom') < 0.67, 'fist down = zoom out');
    ev = s.go('pinch', [0.2, 0]);
    const rot = kinds(ev, 'rotate');
    assert.ok(rot.length && rot.reduce((a, e) => a + Number(e[1]), 0) < -10);
    ev = s.go('index', [0.1, 0.1]);
    assert.ok(kinds(ev, 'pan').length);
    ev = s.run(1.2, ['thumb_up', ...CTRL]).concat(s.rest());
    assert.ok(ev.some((e) => e[0] === 'recenter'));
    assert.equal(kinds(s.events, 'scroll').length, 0);
  });

  it('pauses with two fists', () => {
    const s = new Sim();
    s.both('fist');
    assert.equal(s.paused, true);
    let ev = s.go('pinch', [0.2, 0]);
    ev = ev.concat(s.go('v', [0.25, 0], 0.3));
    ev = ev.concat(s.run(1.2, ['thumb_up', ...CTRL])).concat(s.rest());
    assert.equal(kinds(ev, 'rotate').length, 0);
    assert.equal(kinds(ev, 'recenter').length, 0);
    assert.equal(s.mode, '3D');
    s.both('fist');
    assert.equal(s.paused, false);
    ev = s.go('pinch', [0.2, 0]);
    assert.ok(kinds(ev, 'rotate').length);
  });

  it('ignores the secondary hand', () => {
    const s = new Sim();
    let ev = s.run(0.8, ['open', ...CTRL], ['pinch', ...OTHER], [0, 0], [0, -0.2]);
    ev = ev.concat(
      s.run(0.8, ['open', ...CTRL], ['fist', ...OTHER], [0, 0], [0, -0.2])
    );
    ev = ev.concat(s.run(1.2, ['open', ...CTRL], ['thumb_up', ...OTHER]));
    assert.deepEqual(commands(ev), []);
  });

  it('emits swipe ±1 on V horizontal move (mode unchanged until Hub/IRA handler)', () => {
    const s = new Sim();
    const ev1 = s.go('v', [0.25, 0], 0.3);
    assert.ok(
      kinds(ev1, 'swipe').some((e) => e[0] === 'swipe' && e[1] === 1),
      'right swipe → +1'
    );
    assert.equal(s.mode, '3D');
    const ev2 = s.go('v', [-0.25, 0], 0.3);
    assert.ok(
      kinds(ev2, 'swipe').some((e) => e[0] === 'swipe' && e[1] === -1),
      'left swipe → -1'
    );
    assert.equal(s.mode, '3D');
  });

  it('cycleView advances local VIEW_ORDER (IRA path)', () => {
    const s = new Sim();
    const ev = s.p.cycleView(1);
    assert.ok(ev.some((e) => e[0] === 'mode' && e[1] === 'Red'));
    assert.equal(s.mode, 'Red');
    s.p.cycleView(1);
    assert.equal(s.mode, 'Green');
  });

  it('setMode from STATUS switches pinch to scroll on stack', () => {
    const s = new Sim();
    const modeEv = s.p.setMode('Red');
    assert.ok(modeEv.some((e) => e[0] === 'mode' && e[1] === 'Red'));
    assert.equal(s.mode, 'Red');
    const ev = s.go('pinch', [0, 0.2]);
    assert.ok(kinds(ev, 'scroll').length, 'pinch scrolls in Red mode');
    assert.equal(kinds(ev, 'rotate').length, 0);
  });
});
