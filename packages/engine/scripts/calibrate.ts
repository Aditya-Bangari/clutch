/**
 * Experiment: calibration layer (tier exposure + momentum) on top of Elo,
 * against regional-pool inflation and slow reaction to tier-1 form.
 *
 *   pnpm --filter @clutch/engine calibrate
 *
 * Same protocol as tier-k.ts, fixed before looking at results:
 * - Weights are fitted on the TUNE window only; variants are ranked by
 *   tune-window S/A-tier log loss.
 * - Accept only if the held-out TEST window improves on S/A and does not
 *   get worse overall versus plain Elo.
 * - Stage 3 replay is a sanity check only.
 */
import {
  BIG_EVENT,
  byTime,
  CalibratedElo,
  DEFAULT_ELO,
  EloModel,
  fitWeights,
  PLAIN_ELO_WEIGHTS,
  type FeatureRow,
  type MatchFeatures,
  type Tier,
  type Weights,
} from "../src";
import { loadHistory, stage3Replay } from "./lib/data";

const data = loadHistory();
const start = Date.parse(data.from);
const end = Date.parse(data.to);
const TUNE_FROM = start + (end - start) * (4 / 12);
const TEST_FROM = start + (end - start) * (9 / 12);

// One pass of plain Elo, recording each match's features BEFORE its result.
type Row = FeatureRow & { t: number; tier: Tier };
const rows: Row[] = [];
const elo = new EloModel(DEFAULT_ELO);
for (const m of byTime(data.matches)) {
  if (m.winnerId !== null) {
    rows.push({ f: elo.features(m.teamAId, m.teamBId, m.startsAt, m.tier), y: m.winnerId === m.teamAId ? 1 : 0, t: Date.parse(m.startsAt), tier: m.tier });
  }
  elo.update(m);
}
const tune = rows.filter((r) => r.t >= TUNE_FROM && r.t < TEST_FROM);
const test = rows.filter((r) => r.t >= TEST_FROM);
const big = (rs: Row[]) => rs.filter((r) => BIG_EVENT.has(r.tier));

const sig = (z: number) => 1 / (1 + Math.exp(-z));
const z = (w: Weights, f: MatchFeatures) => w.elo * f.eloLogit + w.exposure * f.exposure + w.momentum * f.momentum;
const logLoss = (w: Weights, rs: Row[]) =>
  rs.reduce((s, r) => {
    const p = Math.min(1 - 1e-6, Math.max(1e-6, sig(z(w, r.f))));
    return s - (r.y ? Math.log(p) : Math.log(1 - p));
  }, 0) / rs.length;
const acc = (w: Weights, rs: Row[]) => rs.filter((r) => (sig(z(w, r.f)) >= 0.5) === (r.y === 1)).length / rs.length;

const variants: { name: string; w: Weights }[] = [{ name: "plain Elo", w: PLAIN_ELO_WEIGHTS }];
const sets: [string, (keyof Weights)[]][] = [
  ["temperature", ["elo"]],
  ["+exposure", ["elo", "exposure"]],
  ["+momentum", ["elo", "momentum"]],
  ["+both", ["elo", "exposure", "momentum"]],
];
for (const [name, use] of sets) {
  variants.push({ name: `${name} (fit all)`, w: fitWeights(tune, use) });
  variants.push({ name: `${name} (fit S/A)`, w: fitWeights(big(tune), use) });
}
variants.sort((a, b) => (a.name === "plain Elo" ? -1 : b.name === "plain Elo" ? 1 : logLoss(a.w, big(tune)) - logLoss(b.w, big(tune))));

console.log(`\nRows: tune ${tune.length} (S/A ${big(tune).length}) · test ${test.length} (S/A ${big(test).length})\n`);
console.log("                          ── tune ──   ── held-out test ─────────────   ─ Stage 3 ─   weights");
console.log("                          S/A          S/A     all     S/A acc         series pk'em  elo / exposure / momentum");
for (const v of variants) {
  const s3 = stage3Replay(data.matches, () => new CalibratedElo(v.w));
  console.log(
    `${v.name.padEnd(24)}  ${logLoss(v.w, big(tune)).toFixed(4)}       ${logLoss(v.w, big(test)).toFixed(4)}  ${logLoss(v.w, test).toFixed(4)}  ${(acc(v.w, big(test)) * 100).toFixed(1)}%          ${s3.series.logLoss.toFixed(4)} ${s3.pickemCorrect}/10   ${v.w.elo.toFixed(2)} / ${v.w.exposure.toFixed(2)} / ${v.w.momentum.toFixed(2)}`,
  );
}

// Is any test-window gain bigger than noise? Paired bootstrap vs plain Elo.
import { pairedBootstrap } from "./lib/bootstrap";
const perRow = (w: Weights, r: Row) => {
  const p = Math.min(1 - 1e-6, Math.max(1e-6, sig(z(w, r.f))));
  return -(r.y ? Math.log(p) : Math.log(1 - p));
};
console.log("\nHeld-out test, log loss vs plain Elo (negative = better), 95% bootstrap interval:");
for (const v of variants.filter((x) => x.name !== "plain Elo")) {
  const fmt = (rs: Row[]) => {
    const b = pairedBootstrap(rs.map((r) => perRow(v.w, r) - perRow(PLAIN_ELO_WEIGHTS, r)));
    return `${b.mean >= 0 ? "+" : ""}${b.mean.toFixed(4)} [${b.lo.toFixed(4)}, ${b.hi.toFixed(4)}]`;
  };
  console.log(`  ${v.name.padEnd(24)} S/A ${fmt(big(test))}   all ${fmt(test)}`);
}
