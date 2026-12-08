/** Heuristic tuning rules for P, PI and PID controllers. */

export type ControllerType = "P" | "PI" | "PID";
export interface Tuning { KP: number; TN: number; TV: number }
/** Plant as seen by the inflection tangent: gain, delay time, compensation time. */
export interface TangentModel { KS: number; Te: number; Tb: number }
export interface TuningGoal { overshoot: 0 | 20; goal: "reference" | "disturbance" }

const off = Infinity;

/** Ziegler-Nichols, oscillation method. */
export function zieglerNicholsOscillation(type: ControllerType, K: number, T: number): Tuning {
  return {
    P: { KP: 0.5 * K, TN: off, TV: 0 },
    PI: { KP: 0.46 * K, TN: 0.85 * T, TV: 0 },
    PID: { KP: 0.59 * K, TN: 0.5 * T, TV: 0.13 * T },
  }[type];
}

/** Ziegler-Nichols, step response method. */
export function zieglerNicholsStep(type: ControllerType, { KS, Te, Tb }: TangentModel): Tuning {
  const L = Tb / (Te * KS);
  return {
    P: { KP: L, TN: off, TV: 0 },
    PI: { KP: 0.9 * L, TN: 3.33 * Te, TV: 0 },
    PID: { KP: 1.2 * L, TN: 2 * Te, TV: 0.5 * Te },
  }[type];
}

const column = ({ overshoot, goal }: TuningGoal): 0 | 1 | 2 | 3 =>
  ((overshoot === 20 ? 2 : 0) + (goal === "reference" ? 1 : 0)) as 0 | 1 | 2 | 3;

/** Chien, Hrones and Reswick. Columns: aperiodic disturbance, aperiodic reference, 20 % disturbance, 20 % reference. */
export function chienHronesReswick(type: ControllerType, { KS, Te, Tb }: TangentModel, goal: TuningGoal): Tuning {
  const c = column(goal);
  const L = Tb / (Te * KS);
  return {
    P: { KP: [0.3, 0.3, 0.7, 0.7][c]! * L, TN: off, TV: 0 },
    PI: { KP: [0.6, 0.35, 0.7, 0.6][c]! * L, TN: [4 * Te, 1.2 * Tb, 2.3 * Te, 1.0 * Tb][c]!, TV: 0 },
    PID: { KP: [0.95, 0.6, 1.2, 0.95][c]! * L, TN: [2.4 * Te, 1.0 * Tb, 2.0 * Te, 1.35 * Tb][c]!, TV: [0.42, 0.5, 0.42, 0.47][c]! * Te },
  }[type];
}

/** Samal, columns as above. The PID row has a very large TV: only for plants without dead time. */
export function samal(type: ControllerType, { KS, Te, Tb }: TangentModel, goal: TuningGoal): Tuning {
  const c = column(goal);
  const L = Tb / (Te * KS);
  return {
    P: { KP: [0.11, 0.13, 0.22, 0.25][c]! * L, TN: off, TV: 0 },
    PI: { KP: [0.16, 0.1, 0.37, 0.18][c]! * L, TN: [0.51, 0.57, 0.41, 0.46][c]! * Tb, TV: 0 },
    PID: { KP: [0.68, 0.38, 0.7, 0.55][c]! * L, TN: [0.6, 0.51, 0.7, 0.65][c]! * Tb, TV: [0.68, 0.6, 0.81, 0.75][c]! * Tb },
  }[type];
}

/** T-sum rule; Tsum is the sum of all time constants of the plant. */
export function tSum(type: ControllerType, KS: number, Tsum: number, fast = false): Tuning {
  const [k, n, v] = (fast
    ? { P: [1, off, 0], PI: [1, 0.7, 0], PID: [2, 0.8, 0.194] }
    : { P: [1, off, 0], PI: [0.5, 0.5, 0], PID: [1, 0.66, 0.167] })[type] as [number, number, number];
  return { KP: k / KS, TN: n * Tsum, TV: v * Tsum };
}
