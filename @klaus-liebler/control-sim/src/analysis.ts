/** Evaluation of recorded step responses. */

type Data = ArrayLike<number>;

/** Inflection tangent: delay time Te and compensation time Tb, step at t = 0. */
export function inflectionTangent(t: Data, v: Data, v0: number, vEnd: number): { Te: number; Tb: number } {
  let best = 1;
  let slope = 0;
  for (let i = 1; i + 1 < t.length; i++) {
    const s = (v[i + 1]! - v[i - 1]!) / (t[i + 1]! - t[i - 1]!);
    if (s * Math.sign(vEnd - v0) > slope * Math.sign(vEnd - v0)) { slope = s; best = i; }
  }
  return { Te: t[best]! - (v[best]! - v0) / slope, Tb: (vEnd - v0) / slope };
}

/** P-T2 time constants after Ormanns from the times at 30 % and 70 %; undefined if the plant is no P-T2. */
export function ormanns(t30: number, t70: number): [number, number] | undefined {
  const r = 0.45 - t30 / t70;
  if (!(r >= 0)) return undefined;
  const T1 = 0.5 * (t70 / 1.2 + ((t30 + t70) / 0.6) * Math.sqrt(r));
  return [T1, t70 / 1.2 - T1];
}

/** Sum of all time constants: area between final value and response, divided by the final value. */
export function sumTimeConstant(t: Data, v: Data, vEnd: number): number {
  let area = 0;
  for (let i = 1; i < t.length; i++) area += (vEnd - (v[i]! + v[i - 1]!) / 2) * (t[i]! - t[i - 1]!);
  return area / vEnd;
}

export interface ControlQuality {
  /** Largest transient deviation beyond the setpoint (or in either direction after a disturbance). */
  overshoot: number;
  /** Rise time: until x reaches the tolerance band again. */
  riseTime?: number;
  /** Settling time: until x stays inside the tolerance band. */
  settlingTime?: number;
  steadyError: number;
  /** Start of the time measurement. */
  start: number;
}

/** Control quality after IEC 60050-351. tolerance is half the width of the tolerance band. */
export function controlQuality(t: Data, x: Data, setpoint: number, xStart: number, tolerance: number): ControlQuality {
  const n = t.length;
  const inside = (i: number) => Math.abs(x[i]! - setpoint) <= tolerance;
  const isReference = Math.abs(xStart - setpoint) > tolerance;
  let i0 = 0;
  if (!isReference) while (i0 < n && inside(i0)) i0++;       // disturbance: clock starts when x leaves the band
  let overshoot = 0;
  for (let i = 0; i < n; i++) {
    const d = x[i]! - setpoint;
    overshoot = Math.max(overshoot, isReference ? d * Math.sign(setpoint - xStart) : Math.abs(d));
  }
  const steadyError = setpoint - x[n - 1]!;
  if (i0 === n) return { overshoot, riseTime: 0, settlingTime: 0, steadyError, start: t[0]! };
  const start = t[i0]!;
  let rise = i0;
  while (rise < n && !inside(rise)) rise++;
  let last = n - 1;
  while (last >= 0 && inside(last)) last--;
  return {
    overshoot,
    riseTime: rise < n ? t[rise]! - start : undefined,
    settlingTime: last < n - 1 ? t[last + 1]! - start : undefined,
    steadyError,
    start,
  };
}
