/** Nonlinear plants and closed-form results used in teaching. */

export const GRAVITY = 9.81;

export interface TankPoint { h: number; pump: number; outlet: number }

/** Tank with free outlet (Torricelli). Lengths in m, outlet area in m², pump voltage in V. */
export class Tank {
  readonly c1: number;
  readonly c2: number;
  constructor(area = 30e-4, pumpFactor = 2e-3, density = 1000) {
    this.c1 = Math.sqrt(2 * GRAVITY) / area;
    this.c2 = pumpFactor / (density * area);
  }
  /** Rate of change of the level. */
  rate(h: number, pump: number, outlet: number): number {
    return this.c2 * pump - this.c1 * outlet * Math.sqrt(Math.max(h, 0));
  }
  /** The same, linearised around an operating point. */
  linearRate(h: number, pump: number, outlet: number, op: TankPoint): number {
    const root = Math.sqrt(op.h);
    return this.c2 * (pump - op.pump) - this.c1 * root * (outlet - op.outlet) - ((this.c1 * op.outlet) / (2 * root)) * (h - op.h);
  }
  steadyLevel(pump: number, outlet: number): number {
    return ((this.c2 * pump) / (this.c1 * outlet)) ** 2;
  }
}

/** Angular acceleration of a centrifugal governor; damping = d/(m l²). */
export function governorAcceleration(phi: number, dphi: number, omega: number, length: number, damping: number): number {
  return (omega ** 2 / 2) * Math.sin(2 * phi) - (GRAVITY / length) * Math.sin(phi) - damping * dphi;
}

/** Steady state of a P controller y = KR (w - x) + bias on a proportional plant x = KS (y + z). */
export function proportionalLoop(KS: number, KR: number, w: number, z: number, bias: number): { x: number; y: number } {
  const x = (KS * (KR * w + bias + z)) / (1 + KS * KR);
  return { x, y: KR * (w - x) + bias };
}

/** On and off time of a two-point controller with hysteresis on a first-order lag. */
export function twoPointTimes(T: number, xMax: number, xRest: number, xOn: number, xOff: number): { on: number; off: number } {
  return { on: T * Math.log((xMax - xOn) / (xMax - xOff)), off: T * Math.log((xOff - xRest) / (xOn - xRest)) };
}
