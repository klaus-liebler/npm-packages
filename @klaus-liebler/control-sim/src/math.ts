/** Polynomials (descending powers), complex numbers and small dense matrices. */

export interface Complex { re: number; im: number }

export const complex = {
  mul: (a: Complex, b: Complex): Complex => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }),
  div(a: Complex, b: Complex): Complex {
    const n = b.re * b.re + b.im * b.im;
    return { re: (a.re * b.re + a.im * b.im) / n, im: (a.im * b.re - a.re * b.im) / n };
  },
  sub: (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im }),
  abs: (a: Complex): number => Math.hypot(a.re, a.im),
};

/** n evenly spaced values including both ends. */
export function linspace(from: number, to: number, n: number): Float64Array {
  return Float64Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));
}

export function logspace(from: number, to: number, n: number): Float64Array {
  return linspace(Math.log(from), Math.log(to), n).map(Math.exp);
}

/** Linear interpolation in ascending x, clamped at both ends. */
export function interp(x: number, xs: ArrayLike<number>, ys: ArrayLike<number>): number {
  let lo = 0;
  let hi = xs.length - 1;
  if (x <= xs[0]!) return ys[0]!;
  if (x >= xs[hi]!) return ys[hi]!;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid]! <= x) lo = mid;
    else hi = mid;
  }
  return ys[lo]! + ((ys[hi]! - ys[lo]!) * (x - xs[lo]!)) / (xs[hi]! - xs[lo]!);
}

export type Polynomial = readonly number[];

/** Removes leading zeros; the zero polynomial becomes []. */
export function polyTrim(p: Polynomial): number[] {
  const first = p.findIndex((c) => c !== 0);
  return first < 0 ? [] : p.slice(first);
}

export function polyMul(a: Polynomial, b: Polynomial): number[] {
  const r = new Array<number>(Math.max(a.length + b.length - 1, 0)).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => { r[i + j]! += x * y; }));
  return r;
}

export function polyAdd(a: Polynomial, b: Polynomial): number[] {
  const n = Math.max(a.length, b.length);
  return Array.from({ length: n }, (_, i) => (a[i - n + a.length] ?? 0) + (b[i - n + b.length] ?? 0));
}

export function polyEval(p: Polynomial, s: Complex): Complex {
  return p.reduce<Complex>((r, c) => ({ re: r.re * s.re - r.im * s.im + c, im: r.re * s.im + r.im * s.re }), { re: 0, im: 0 });
}

/** All complex roots (Aberth iteration on a scaled polynomial). */
export function polyRoots(p: Polynomial): Complex[] {
  let c = polyTrim(p);
  const zeros: Complex[] = [];
  while (c.length > 1 && c[c.length - 1] === 0) {
    zeros.push({ re: 0, im: 0 });
    c = c.slice(0, -1);
  }
  const n = c.length - 1;
  if (n < 1) return zeros;
  if (n === 1) return [...zeros, { re: -c[1]! / c[0]!, im: 0 }];
  if (n === 2) {
    const [a, b, d] = c as [number, number, number];
    const disc = b * b - 4 * a * d;
    if (disc < 0) {
      const im = Math.sqrt(-disc) / (2 * Math.abs(a));
      return [...zeros, { re: -b / (2 * a), im }, { re: -b / (2 * a), im: -im }];
    }
    const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(disc)) / 2;
    return [...zeros, { re: q / a, im: 0 }, { re: q === 0 ? 0 : d / q, im: 0 }];
  }
  const scale = naturalFrequency(c);
  const m = c.map((v, k) => v / c[0]! / scale ** k);
  const dm = m.slice(0, -1).map((v, k) => v * (n - k));
  const z = Array.from({ length: n }, (_, k): Complex => {
    const angle = (2 * Math.PI * k) / n + 0.4;
    return { re: 0.8 * Math.cos(angle), im: 0.8 * Math.sin(angle) };
  });
  for (let iteration = 0; iteration < 200; iteration++) {
    let change = 0;
    for (let i = 0; i < n; i++) {
      const value = polyEval(m, z[i]!);
      const slope = polyEval(dm, z[i]!);
      if (complex.abs(value) === 0 || complex.abs(slope) === 0) continue;
      const newton = complex.div(value, slope);
      let sum: Complex = { re: 0, im: 0 };
      for (let j = 0; j < n; j++) {
        const d = complex.sub(z[i]!, z[j]!);
        if (j === i || complex.abs(d) < 1e-14) continue;
        const r = complex.div({ re: 1, im: 0 }, d);
        sum = { re: sum.re + r.re, im: sum.im + r.im };
      }
      const t = complex.mul(newton, sum);
      const step = complex.div(newton, { re: 1 - t.re, im: -t.im });
      z[i] = complex.sub(z[i]!, step);
      change = Math.max(change, complex.abs(step));
    }
    if (change < 1e-13) break;
  }
  return [...zeros, ...z.map((r) => ({ re: r.re * scale, im: Math.abs(r.im) < 1e-9 ? 0 : r.im * scale }))];
}

/** Upper estimate of the root magnitude; used to scale polynomials to coefficients near 1. */
export function naturalFrequency(p: Polynomial): number {
  let w = 0;
  for (let k = 1; k < p.length; k++) w = Math.max(w, Math.abs(p[k]! / p[0]!) ** (1 / k));
  return w || 1;
}

type Matrix = Float64Array[];

function matMul(a: Matrix, b: Matrix): Matrix {
  const n = a.length;
  return a.map((row) => {
    const r = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const v = row[k]!;
      if (v !== 0) for (let j = 0; j < n; j++) r[j]! += v * b[k]![j]!;
    }
    return r;
  });
}

/** Matrix exponential: Taylor series with scaling and squaring. */
export function expm(a: Matrix): Matrix {
  const n = a.length;
  const norm = Math.max(...a.map((r) => r.reduce((s, v) => s + Math.abs(v), 0)));
  const squarings = Math.max(0, Math.ceil(Math.log2(norm || 1)) + 2);
  const scaled = a.map((r) => r.map((v) => v / 2 ** squarings));
  const unit = (): Matrix => Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  let result = unit();
  let term = unit();
  for (let k = 1; k <= 14; k++) {
    term = matMul(term, scaled).map((r) => r.map((v) => v / k));
    result = result.map((r, i) => r.map((v, j) => v + term[i]![j]!));
  }
  for (let i = 0; i < squarings; i++) result = matMul(result, result);
  return result;
}
