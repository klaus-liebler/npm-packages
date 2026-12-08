import { describe, expect, it } from "vitest";
import * as c from "../src/index.ts";

const maxDiff = (a: ArrayLike<number>, f: (i: number) => number): number =>
  Array.from(a).reduce((m, v, i) => Math.max(m, Math.abs(v - f(i))), 0);

describe("transfer functions", () => {
  it("matches the analytic P-T1 and P-T2 step response", () => {
    const t = c.linspace(0, 10, 501);
    expect(maxDiff(c.stepResponse(c.lag(3, [2]), t), (i) => 3 * (1 - Math.exp(-t[i]! / 2)))).toBeLessThan(1e-10);
    const d = 0.3, w = Math.sqrt(1 - d * d);
    expect(maxDiff(c.stepResponse(c.tf([1], [1, 2 * d, 1]), t), (i) =>
      1 - Math.exp(-d * t[i]!) * (Math.cos(w * t[i]!) + (d / w) * Math.sin(w * t[i]!)))).toBeLessThan(1e-9);
  });

  it("stays accurate for ten equal short lags", () => {
    const t = c.linspace(0, 4, 401);
    const v = c.stepResponse(c.lag(1, new Array(10).fill(0.1)), t);
    const exact = (x: number) => { let s = 0, q = 1; for (let k = 0; k < 10; k++) { s += q; q *= x / (k + 1); } return 1 - Math.exp(-x) * s; };
    expect(maxDiff(v, (i) => exact(t[i]! / 0.1))).toBeLessThan(1e-7);
  });

  it("handles feedthrough and integrators", () => {
    const t = c.linspace(0, 5, 501);
    expect(maxDiff(c.stepResponse(c.pidTf({ KP: 2, TN: 4 }), t), (i) => 2 * (1 + t[i]! / 4))).toBeLessThan(1e-9);
  });

  it("finds roots and stability", () => {
    const r = c.polyRoots([1, 6, 11, 6]).map((z) => z.re).sort((a, b) => a - b);
    [-3, -2, -1].forEach((v, i) => expect(r[i]).toBeCloseTo(v, 9));
  });

  it("agrees with the poles in the Hurwitz test", () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 5 + 0.05;
    for (const n of [2, 3, 4]) for (let k = 0; k < 400; k++) {
      const a = Array.from({ length: n + 1 }, random);
      expect(c.hurwitz(a).stable).toBe(c.isStable(c.tf([1], [...a].reverse())));
    }
  });

  it("computes Bode values with dead time and integrators", () => {
    const b = c.bode(c.lag(1, [1]), [1], 1);
    expect(b.magnitude[0]).toBeCloseTo(-3.0103, 3);
    expect(b.phase[0]).toBeCloseTo(-45 - 180 / Math.PI, 6);
    expect(c.bode(c.tf([1], [1, 0, 0]), [1]).phase[0]).toBeCloseTo(-180, 6);
  });

  it("finds the critical gain 19.8 of the lecture example", () => {
    const u = c.ultimateGain(c.lag(1, [1, 5, 10]))!;
    expect(u.K).toBeCloseTo(19.8, 3);
    expect(u.T).toBeCloseTo((2 * Math.PI) / Math.sqrt(16 / 50), 3);
  });
});

describe("closed loop", () => {
  it("soldering iron: P controller on P-T1 is again a P-T1", () => {
    const t = c.linspace(0, 5, 5001);
    const { x } = c.simulateLoop({ plant: c.lag(10, [15]), controller: new c.PidController({ KP: 5 }), t, setpoint: 300 });
    expect(maxDiff(x, (i) => 300 * (50 / 51) * (1 - Math.exp((-t[i]! * 51) / 15)))).toBeLessThan(1);
  });

  it("time stepping agrees with the linear solution for PID", () => {
    const t = c.linspace(0, 60, 12001);
    const pid = { KP: 4, TN: 12, TV: 2 };
    const plant = c.lag(1, [1, 5, 10]);
    const { x } = c.simulateLoop({ plant, controller: new c.PidController(pid), t, setpoint: 1 });
    const exact = c.stepResponse(c.feedback(c.series(c.pidTf(pid), plant)), t);
    expect(maxDiff(x, (i) => exact[i]!)).toBeLessThan(0.01);
  });

  it("two-point controller switches as the formula predicts", () => {
    const t = c.linspace(0, 20, 40001);
    const { y } = c.simulateLoop({ plant: c.lag(1, [2]), controller: new c.TwoPointController(0, 2, 0.5), t, setpoint: 1 });
    const edges = Array.from(t).filter((_, i) => i > 0 && y[i] !== y[i - 1]);
    const { on, off } = c.twoPointTimes(2, 2, 0, 0.75, 1.25);
    expect(edges[1]! - edges[0]!).toBeCloseTo(off, 1);
    expect(edges[2]! - edges[1]!).toBeCloseTo(on, 1);
  });

  it("every anti-windup method reduces the overshoot after saturation", () => {
    const t = c.linspace(0, 200, 8001);
    const peak = (antiWindup: c.AntiWindup) => {
      const { x } = c.simulateLoop({ plant: c.lag(1, [10]), t, setpoint: 1, controller: new c.PidController({ KP: 3, TN: 8, min: 0, max: 2, antiWindup }),
        inputDisturbance: (s) => (s > 40 && s < 100 ? -1.5 : 0) });
      return Math.max(...x.filter((_, i) => t[i]! > 100));
    };
    for (const m of ["clamp", "hold", "reset"] as const) expect(peak(m)).toBeLessThan(peak("none") - 0.1);
  });
});

describe("identification, quality and tuning", () => {
  const t = c.linspace(0, 60, 30001);
  it("inflection tangent of two equal lags", () => {
    const v = c.stepResponse(c.lag(1, [2, 2]), t);
    const { Te, Tb } = c.inflectionTangent(t, v, 0, 1);
    expect(Te).toBeCloseTo(2 * (3 - Math.E), 2);
    expect(Tb).toBeCloseTo(2 * Math.E, 2);
    expect(c.sumTimeConstant(t, v, 1)).toBeCloseTo(4, 3);
  });
  it("Ormanns recovers both time constants", () => {
    const v = c.stepResponse(c.lag(1, [5, 2]), t);
    const T = c.ormanns(c.interp(0.3, v, t), c.interp(0.7, v, t))!;
    expect(Math.abs(T[0] - 5)).toBeLessThan(0.5);
    expect(Math.abs(T[1] - 2)).toBeLessThan(0.5);
  });
  it("quality of a P-T1 reference step", () => {
    const x = c.stepResponse(c.lag(1, [1]), t);
    const q = c.controlQuality(t, x, 1, 0, 0.05);
    expect(q.overshoot).toBe(0);
    expect(q.settlingTime).toBeCloseTo(-Math.log(0.05), 2);
  });
  it("all rules stabilise a third-order lag", () => {
    const plant = c.lag(1, [3, 3, 3]);
    const m = { KS: 1, ...c.inflectionTangent(t, c.stepResponse(plant, t), 0, 1) };
    for (const type of ["P", "PI", "PID"] as const)
      for (const p of [c.zieglerNicholsStep(type, m), c.tSum(type, 1, 9), c.tSum(type, 1, 9, true),
        ...([0, 20] as const).flatMap((overshoot) => (["reference", "disturbance"] as const).flatMap((goal) =>
          [c.chienHronesReswick(type, m, { overshoot, goal }), c.samal(type, m, { overshoot, goal })]))])
        expect(c.isStable(c.feedback(c.series(c.pidTf(p), plant)))).toBe(true);
  });
});

describe("plants", () => {
  it("light control example of the lecture", () => {
    expect(c.proportionalLoop(0.5, 1.5, 500, 500, 1000).x).toBeCloseTo(642.857, 2);
  });
  it("tank: steady levels and linearisation", () => {
    const tank = new c.Tank();
    expect(tank.steadyLevel(4, 6e-6)).toBeCloseTo(0.09, 2);
    const h = tank.steadyLevel(4, 6e-6);
    const op = { h, pump: 4, outlet: 6e-6 };
    expect(tank.linearRate(h + 1e-6, 4, 6e-6, op) / tank.rate(h + 1e-6, 4, 6e-6)).toBeCloseTo(1, 4);
  });
});
