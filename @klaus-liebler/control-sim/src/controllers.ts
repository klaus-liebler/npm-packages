import type { PidParameters } from "./transfer-function.ts";

export interface Controller {
  reset(): void;
  /** Manipulated variable for the control error e; called once per time step. */
  update(e: number, dt: number): number;
}

/** none: plain integrator. clamp: limit the integral part. hold: stop integrating while saturated. reset: clear on sign change of e. */
export type AntiWindup = "none" | "clamp" | "hold" | "reset";

export interface PidOptions extends PidParameters {
  min?: number;
  max?: number;
  antiWindup?: AntiWindup;
  /** Manipulated variable at the operating point. */
  bias?: number;
}

export class PidController implements Controller {
  p = 0;
  i = 0;
  d = 0;
  private filtered = 0;
  private lastError = 0;

  constructor(public options: PidOptions) {}

  reset(): void {
    this.p = this.i = this.d = this.filtered = this.lastError = 0;
  }

  update(e: number, dt: number): number {
    const { KP, TN = Infinity, TV = 0, TD = 0.2 * TV, min = -Infinity, max = Infinity, antiWindup = "none", bias = 0 } = this.options;
    this.p = KP * e;
    if (TV > 0) {
      this.d = (KP * TV * (e - this.filtered)) / TD;
      this.filtered += (1 - Math.exp(-dt / TD)) * (e - this.filtered);
    } else this.d = 0;
    if (antiWindup === "reset" && e * this.lastError < 0) this.i = 0;
    this.lastError = e;
    const raw = bias + this.p + this.i + this.d;
    const y = Math.min(Math.max(raw, min), max);
    const growth = Number.isFinite(TN) ? (KP / TN) * e * dt : 0;
    if (!(antiWindup === "hold" && (raw - y) * growth > 0)) this.i += growth;
    if (antiWindup === "clamp") this.i = Math.min(Math.max(this.i, min - bias), max - bias);
    return y;
  }
}

/** On/off controller with the switching difference (hysteresis) `difference`. */
export class TwoPointController implements Controller {
  private on = false;
  constructor(public min: number, public max: number, public difference = 0) {}
  reset(): void { this.on = false; }
  update(e: number): number {
    if (e > this.difference / 2) this.on = true;
    else if (e < -this.difference / 2) this.on = false;
    return this.on ? this.max : this.min;
  }
}
