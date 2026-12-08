# @klaus-liebler/control-sim

Simulationskern für Regelungstechnik: reines TypeScript, ohne DOM und ohne Abhängigkeiten. Läuft im Browser und in Node.

```ts
import { lag, PidController, simulateLoop, linspace } from "@klaus-liebler/control-sim";

const t = linspace(0, 60, 3000);
const { x, y } = simulateLoop({
  plant: lag(1, [1, 5, 10]),                       // P-T3 mit K = 1
  controller: new PidController({ KP: 4, TN: 12, TV: 2, min: 0, max: 10, antiWindup: "hold" }),
  t, setpoint: 1, inputDisturbance: (s) => (s > 30 ? -0.2 : 0),
});
```

- `transfer-function.ts`: Reihen-, Parallel- und Kreisschaltung, Sprungantwort, Pole, Bode, Reserven, Hurwitz.
  `LtiStepper` rechnet ein Glied schrittweise für laufende Simulationen.
- `controllers.ts`, `loop.ts`: PID mit Begrenzung und Anti-Windup, Zweipunktregler, Regelkreis mit Totzeit, Störungen, Rauschen.
- `analysis.ts`: Wendetangente, Ormanns, Summenzeitkonstante, Gütemaße nach IEC 60050-351.
- `tuning.ts`: Ziegler-Nichols, Chien/Hrones/Reswick, Samal, T-Summe.
- `plants.ts`: Füllstandsstrecke, Fliehkraftpendel, geschlossene Formeln.

Wie bei den anderen Paketen werden die Quellen direkt importiert (Einbindung per `file:`-Link).

```
npm install
npm test
npm run typecheck
```
