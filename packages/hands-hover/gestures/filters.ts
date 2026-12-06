/**
 * One-Euro filter (Casiez et al., CHI 2012).
 * Ported from HandsHover (Paul Martre) — Apache-2.0.
 */

function alpha(dt: number, cutoff: number): number {
  const tau = 1.0 / (2.0 * Math.PI * cutoff);
  return 1.0 / (1.0 + tau / dt);
}

export class OneEuroFilter {
  min_cutoff: number;
  beta: number;
  d_cutoff: number;
  private _t: number | null = null;
  private _x: number | null = null;
  private _dx = 0;

  constructor(min_cutoff = 1.5, beta = 4.0, d_cutoff = 1.0) {
    this.min_cutoff = min_cutoff;
    this.beta = beta;
    this.d_cutoff = d_cutoff;
  }

  reset(): void {
    this._t = null;
    this._x = null;
    this._dx = 0;
  }

  call(t: number, x: number): number {
    if (this._t === null || this._x === null) {
      this._t = t;
      this._x = x;
      this._dx = 0;
      return x;
    }
    const dt = Math.max(t - this._t, 1e-3);
    const dx = (x - this._x) / dt;
    const a_d = alpha(dt, this.d_cutoff);
    const dx_hat = a_d * dx + (1.0 - a_d) * this._dx;
    const cutoff = this.min_cutoff + this.beta * Math.abs(dx_hat);
    const a = alpha(dt, cutoff);
    const x_hat = a * x + (1.0 - a) * this._x;
    this._t = t;
    this._x = x_hat;
    this._dx = dx_hat;
    return x_hat;
  }
}

export class OneEuroFilter2D {
  fx: OneEuroFilter;
  fy: OneEuroFilter;

  constructor(min_cutoff = 1.5, beta = 4.0, d_cutoff = 1.0) {
    this.fx = new OneEuroFilter(min_cutoff, beta, d_cutoff);
    this.fy = new OneEuroFilter(min_cutoff, beta, d_cutoff);
  }

  configure(min_cutoff?: number | null, beta?: number | null): void {
    for (const f of [this.fx, this.fy]) {
      if (min_cutoff != null) f.min_cutoff = min_cutoff;
      if (beta != null) f.beta = beta;
    }
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
  }

  call(t: number, x: number, y: number): [number, number] {
    return [this.fx.call(t, x), this.fy.call(t, y)];
  }
}
