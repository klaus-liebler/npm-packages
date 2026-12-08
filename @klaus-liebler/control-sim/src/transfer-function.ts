import { type Complex, complex, expm, logspace, naturalFrequency, polyAdd, polyEval, polyMul, polyRoots, type Polynomial, polyTrim } from "./math.ts";

/** Rational transfer function num(s)/den(s), coefficients in descending powers of s. */
export interface TransferFunction { num: Polynomial; den: Polynomial }

export const tf = (num: Polynomial, den: Polynomial = [1]): TransferFunction => ({ num, den });

/** First-order lags in series with the overall gain K (P-Tn). */
export function lag(K: number, timeConstants: readonly number[]): TransferFunction {
  return tf([K], timeConstants.reduce<number[]>((den, T) => polyMul(den, [T, 1]), [1]));
}

export const series = (...blocks: TransferFunction[]): TransferFunction =>
  blocks.reduce((a, b) => tf(polyMul(a.num, b.num), polyMul(a.den, b.den)));

export const parallel = (a: TransferFunction, b: TransferFunction): TransferFunction =>
  tf(polyAdd(polyMul(a.num, b.den), polyMul(b.num, a.den)), polyMul(a.den, b.den));

/** Negative feedback: forward / (1 + forward * back). */
export const feedback = (forward: TransferFunction, back: TransferFunction = tf([1])): TransferFunction =>
  tf(polyMul(forward.num, back.den), polyAdd(polyMul(forward.den, back.den), polyMul(forward.num, back.num)));

export interface PidParameters {
  KP: number;
  /** Reset time; Infinity switches the integral part off. */
  TN?: number;
  /** Derivative time; 0 switches the derivative part off. */
  TV?: number;
  /** Filter time constant of the derivative part, default 0.2 * TV. */
  TD?: number;
}

/** PID controller KP * (1 + 1/(TN s) + TV s/(TD s + 1)). */
export function pidTf({ KP, TN = Infinity, TV = 0, TD = 0.2 * TV }: PidParameters): TransferFunction {
  let g = tf([1]);
  if (Number.isFinite(TN)) g = parallel(g, tf([1], [TN, 0]));
  if (TV > 0) g = parallel(g, tf([TV, 0], [TD, 1]));
  return tf(g.num.map((c) => KP * c), g.den);
}

interface StateSpace { A: Float64Array[]; B: Float64Array; C: Float64Array; D: number; scale: number }

/** Controllable canonical form in scaled time, so that widely spread time constants stay accurate. */
function stateSpace(g: TransferFunction): StateSpace {
  const den = polyTrim(g.den);
  const num = polyTrim(g.num);
  const n = den.length - 1;
  if (n < 0) throw new Error("denominator is zero");
  if (num.length > den.length) throw new Error("transfer function is improper");
  const scale = naturalFrequency(den);
  const a = den.map((c, k) => c / den[0]! / scale ** k);
  const b = [...new Array<number>(den.length - num.length).fill(0), ...num].map((c, k) => c / den[0]! / scale ** k);
  const D = b[0]!;
  return {
    A: Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => (i === 0 ? -a[j + 1]! : i === j + 1 ? 1 : 0))),
    B: Float64Array.from({ length: n }, (_, i) => (i === 0 ? 1 : 0)),
    C: Float64Array.from({ length: n }, (_, i) => b[i + 1]! - a[i + 1]! * D),
    D,
    scale,
  };
}

/**
 * Time-stepped LTI system, exact for an input that is piecewise constant (hold) or piecewise linear (ramp).
 * Use it directly for live simulations.
 */
export class LtiStepper {
  output: number;
  private q: Float64Array;
  private readonly next: Float64Array;
  private readonly phi: Float64Array[];
  private readonly gamma: Float64Array;
  private readonly gammaRamp: Float64Array;
  private readonly C: Float64Array;
  private readonly D: number;

  constructor(g: TransferFunction, dt: number) {
    const { A, B, C, D, scale } = stateSpace(g);
    const n = B.length;
    const h = dt * scale;
    const block = Array.from({ length: n + 2 }, (_, i) => {
      const row = new Float64Array(n + 2);
      if (i < n) {
        A[i]!.forEach((v, j) => { row[j] = v * h; });
        row[n] = B[i]! * h;
      } else if (i === n) row[n + 1] = 1;
      return row;
    });
    const e = expm(block);
    this.phi = e.slice(0, n).map((r) => r.slice(0, n));
    this.gamma = Float64Array.from({ length: n }, (_, i) => e[i]![n]!);
    this.gammaRamp = Float64Array.from({ length: n }, (_, i) => e[i]![n + 1]!);
    this.C = C;
    this.D = D;
    this.q = new Float64Array(n);
    this.next = new Float64Array(n);
    this.output = 0;
  }

  /** Output for the current state and the input u acting right now. */
  read(u = 0): number {
    let y = this.D * u;
    for (let i = 0; i < this.q.length; i++) y += this.C[i]! * this.q[i]!;
    return (this.output = y);
  }

  /** Advances by dt while the input moves from u to uEnd (default: stays constant). */
  step(u: number, uEnd = u): void {
    const n = this.q.length;
    for (let i = 0; i < n; i++) {
      let v = this.gamma[i]! * u + this.gammaRamp[i]! * (uEnd - u);
      const row = this.phi[i]!;
      for (let j = 0; j < n; j++) v += row[j]! * this.q[j]!;
      this.next[i] = v;
    }
    this.q.set(this.next);
  }
}

const LIMIT = 1e12;

/** Response to an arbitrary input on an evenly spaced time grid, starting at rest. */
export function response(g: TransferFunction, u: ArrayLike<number>, t: ArrayLike<number>): Float64Array {
  const v = new Float64Array(t.length);
  if (polyTrim(g.num).length === 0) return v;
  const system = new LtiStepper(g, t[1]! - t[0]!);
  for (let k = 0; k < t.length; k++) {
    const y = system.read(u[k]!);
    if (!(Math.abs(y) < LIMIT)) {
      v.fill(Math.sign(v[k - 1] ?? 1) * LIMIT, k);
      break;
    }
    v[k] = y;
    if (k + 1 < t.length) system.step(u[k]!, u[k + 1]!);
  }
  return v;
}

export const stepResponse = (g: TransferFunction, t: ArrayLike<number>): Float64Array =>
  response(g, new Float64Array(t.length).fill(1), t);

export const poles = (g: TransferFunction): Complex[] => polyRoots(g.den);
export const zeros = (g: TransferFunction): Complex[] => polyRoots(g.num);
export const isStable = (g: TransferFunction): boolean => poles(g).every((p) => p.re < 0);

/** Value for t -> infinity after a unit step (final value theorem); undefined if there is none. */
export function finalValue(g: TransferFunction): number | undefined {
  return isStable(g) ? (g.num.at(-1) ?? 0) / g.den.at(-1)! : undefined;
}

export interface Bode { magnitude: Float64Array; phase: Float64Array }

/**
 * Magnitude in dB and phase in degrees. The phase is summed over poles and zeros instead of being
 * unwrapped, so it is on the right branch no matter where the frequency grid starts.
 */
export function bode(g: TransferFunction, w: ArrayLike<number>, deadTime = 0): Bode {
  const num = polyTrim(g.num);
  const den = polyTrim(g.den);
  const z = polyRoots(num);
  const p = polyRoots(den);
  const offset = num[0]! / den[0]! > 0 ? 0 : -Math.PI;
  const magnitude = new Float64Array(w.length);
  const phase = new Float64Array(w.length);
  for (let i = 0; i < w.length; i++) {
    const s = { re: 0, im: w[i]! };
    magnitude[i] = 20 * Math.log10(complex.abs(polyEval(num, s)) / complex.abs(polyEval(den, s)));
    let angle = offset - w[i]! * deadTime;
    for (const r of z) angle += Math.atan2(w[i]! - r.im, -r.re);
    for (const r of p) angle -= Math.atan2(w[i]! - r.im, -r.re);
    phase[i] = (angle * 180) / Math.PI;
  }
  return { magnitude, phase };
}

export interface Margins {
  /** Distance of the magnitude below 0 dB where the phase crosses -180 degrees. */
  gainMargin?: number;
  /** Distance of the phase above -180 degrees at the crossover frequency. */
  phaseMargin?: number;
  w180?: number;
  wCrossover?: number;
}

/** Stability margins of the open loop. */
export function margins(open: TransferFunction, deadTime = 0): Margins {
  const w = logspace(1e-5, 1e5, 6000);
  const b = bode(open, w, deadTime);
  const crossing = (y: (i: number) => number): number | undefined => {
    for (let i = 0; i + 1 < w.length; i++) {
      if (y(i) > 0 && y(i + 1) <= 0) {
        const a = y(i) / (y(i) - y(i + 1));
        return w[i]! * (w[i + 1]! / w[i]!) ** a;
      }
    }
    return undefined;
  };
  const w180 = crossing((i) => b.phase[i]! + 180);
  const wCrossover = crossing((i) => b.magnitude[i]!);
  return {
    w180,
    wCrossover,
    gainMargin: w180 === undefined ? undefined : -bode(open, [w180], deadTime).magnitude[0]!,
    phaseMargin: wCrossover === undefined ? undefined : 180 + bode(open, [wCrossover], deadTime).phase[0]!,
  };
}

/** Gain and period of the sustained oscillation under pure P control. */
export function ultimateGain(plant: TransferFunction, deadTime = 0): { K: number; T: number } | undefined {
  const { gainMargin, w180 } = margins(plant, deadTime);
  return gainMargin === undefined || w180 === undefined ? undefined : { K: 10 ** (gainMargin / 20), T: (2 * Math.PI) / w180 };
}

export interface HurwitzResult { stable: boolean; checks: { condition: string; ok: boolean }[] }

/** Hurwitz test up to order 4 for a = [a0, a1, ..., an] (ascending powers). */
export function hurwitz(a: readonly number[]): HurwitzResult {
  const n = a.length - 1;
  if (n < 1 || n > 4) throw new Error("order must be 1 to 4");
  const [a0, a1, a2, a3, a4] = a as [number, number, number, number, number];
  const checks = [{ condition: "a_i > 0", ok: a.every((c) => c > 0) }];
  if (n === 3) checks.push({ condition: "a_1 a_2 - a_0 a_3 > 0", ok: a1 * a2 - a0 * a3 > 0 });
  if (n === 4) checks.push({ condition: "a_1 a_2 a_3 - a_0 a_3² - a_4 a_1² > 0", ok: a1 * a2 * a3 - a0 * a3 ** 2 - a4 * a1 ** 2 > 0 });
  return { stable: checks.every((c) => c.ok), checks };
}
