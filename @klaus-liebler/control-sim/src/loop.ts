import type { Controller } from "./controllers.ts";
import { LtiStepper, type TransferFunction } from "./transfer-function.ts";

export type Signal = number | ((t: number) => number);
const at = (s: Signal | undefined, t: number): number => (typeof s === "function" ? s(t) : (s ?? 0));

export interface LoopOptions {
  plant: TransferFunction;
  controller: Controller;
  /** Evenly spaced time grid. */
  t: ArrayLike<number>;
  setpoint: Signal;
  /** Disturbance at the plant input (supply) and output (load), measurement noise. */
  inputDisturbance?: Signal;
  outputDisturbance?: Signal;
  noise?: Signal;
  deadTime?: number;
  /** Called after every controller update, e.g. to record the parts of a PID controller. */
  onStep?: (k: number) => void;
}

export interface LoopResult { x: Float64Array; y: Float64Array }

/** Closed loop in fixed time steps; handles limits, dead time, noise and switching controllers. */
export function simulateLoop(o: LoopOptions): LoopResult {
  const n = o.t.length;
  const dt = o.t[1]! - o.t[0]!;
  const system = new LtiStepper(o.plant, dt);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const delay = Math.round((o.deadTime ?? 0) / dt);
  o.controller.reset();
  for (let k = 0; k < n; k++) {
    const t = o.t[k]!;
    x[k] = system.read() + at(o.outputDisturbance, t);
    if (!(Math.abs(x[k]!) < 1e12)) {
      x.fill(x[k - 1]!, k);
      y.fill(y[k - 1]!, k);
      break;
    }
    y[k] = o.controller.update(at(o.setpoint, t) - x[k]! - at(o.noise, t), dt);
    o.onStep?.(k);
    system.step((k >= delay ? y[k - delay]! : 0) + at(o.inputDisturbance, t));
  }
  return { x, y };
}
