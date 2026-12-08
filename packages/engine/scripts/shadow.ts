/**
 * Shadow model for the PGL Major playoffs: CalibratedElo with tier exposure
 * (weights fitted on the 24-month tune window, S/A only — see calibrate.ts).
 * Recorded BEFORE the playoffs as a forward test. Not part of the locked picks.
 *
 *   CLUTCH_HISTORY=cs2-history-24m.json pnpm --filter @clutch/engine shadow
 */
import { CalibratedElo, EloModel, byTime, simulateBracket, type Predictor } from "../src";
import { loadHistory } from "./lib/data";

const SHADOW_WEIGHTS = { elo: 0.75, exposure: 0.49, momentum: 0 }; // calibrate.ts, 24m, "+exposure (fit S/A)"

const data = loadHistory();
const name = (id: string) => data.teams[id] ?? id;
const train = (m: Predictor) => {
  for (const x of byTime(data.matches)) m.update(x);
  return m;
};
const models = { "plain Elo (24m)": train(new EloModel()), "shadow: +exposure": train(new CalibratedElo(SHADOW_WEIGHTS)) };

const QF: [string, string][] = [
  ["ps-124530", "ps-124523"], // FURIA vs Spirit
  ["ps-139563", "ps-3455"], //   THE ONE vs Vitality
  ["ps-3210", "ps-3218"], //     G2 vs NIP
  ["ps-136955", "ps-3216"], //   FUT vs NAVI
];
const AT = "2026-12-10T09:00:00Z";
const pct = (p: number) => `${Math.round(p * 100)}%`;
for (const [label, model] of Object.entries(models)) {
  console.log(`\n${label}`);
  for (const [a, b] of QF) {
    const p = model.predict(a, b, AT, "s").pA;
    console.log(`  ${name(a).padEnd(14)} ${pct(p).padStart(4)}  vs  ${pct(1 - p).padStart(4)} ${name(b)}`);
  }
  const champ = simulateBracket(model, QF, AT, { finalBestOf: 5 }).sort((x, y) => y.reach[2]! - x.reach[2]!);
  console.log(`  champion: ${champ.map((t) => `${name(t.teamId)} ${pct(t.reach[2]!)}`).join(", ")}`);
}
