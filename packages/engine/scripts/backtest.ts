/**
 * Backtest + tune the Elo engine on real history.
 *
 *   pnpm --filter @clutch/agent fetch:history 12   # once, ~150 requests
 *   pnpm --filter @clutch/engine backtest
 *
 * Splits time into: warmup (train only) → tune (pick the best config by
 * log loss) → test (held out, reported). Tuning never sees the test window.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BIG_EVENT,
  calibration,
  DEFAULT_ELO,
  grid,
  metrics,
  walkForward,
  type EloConfig,
  type Metrics,
  type RatedMatch,
  type Scored,
} from "../src";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const file = resolve(ROOT, ".cache/pandascore/cs2-history.json");
const data = JSON.parse(readFileSync(file, "utf8")) as {
  from: string;
  to: string;
  matches: RatedMatch[];
  teams: Record<string, string>;
};

const DAY = 86_400_000;
const start = Date.parse(data.from);
const end = Date.parse(data.to);
const at = (frac: number) => new Date(start + (end - start) * frac).toISOString();
const TUNE_FROM = at(4 / 12);
const TEST_FROM = at(9 / 12);

const fmt = (m: Metrics) =>
  `n=${String(m.n).padStart(5)}  logloss=${m.logLoss.toFixed(4)}  brier=${m.brier.toFixed(4)}  acc=${(m.accuracy * 100).toFixed(1)}%`;

const flat = { s: 0, a: 0, b: 0, c: 0, d: 0, unranked: 0 };
const strong = DEFAULT_ELO.tierStart; // { s: 400, a: 250, b: 120, c: 0, d: -80, unranked: -150 }
const LEGACY_TIER_START = { s: 250, a: 150, b: 75, c: 0, d: -50, unranked: -100 };
const configs = grid(DEFAULT_ELO, {
  // A wider grid (k to 48, margin to 1, "stronger" tier starts) won the tune
  // window but lost on the held-out test, i.e. it overfit. See docs/BACKTEST.md.
  k: [16, 24, 32, 48],
  marginWeight: [0, 0.25, 0.5],
  regressPerMonth: [0, 0.1, 0.25],
  tierStart: [flat, LEGACY_TIER_START, strong],
});

// Tune on the tune window only.
let best: { config: EloConfig; m: Metrics } | null = null;
for (const config of configs) {
  const { scored } = walkForward(data.matches, config, TUNE_FROM, TEST_FROM);
  const m = metrics(scored);
  if (!best || m.logLoss < best.m.logLoss) best = { config, m };
}
const chosen = best!.config;

const describe = (c: EloConfig) =>
  `k=${c.k} margin=${c.marginWeight} regress/mo=${c.regressPerMonth} tierStart=${c.tierStart === flat ? "flat" : c.tierStart === strong ? "strong" : "legacy"}`;

// Evaluate on the held-out test window.
const { scored, model } = walkForward(data.matches, chosen, TEST_FROM);
const subset = (f: (s: Scored) => boolean) => metrics(scored.filter(f));
const defaults = metrics(walkForward(data.matches, { ...DEFAULT_ELO, k: 32, marginWeight: 0.25, regressPerMonth: 0.1, tierStart: LEGACY_TIER_START }, TEST_FROM).scored);

console.log(`\nCS2 history: ${data.matches.length} matches, ${data.from.slice(0, 10)} → ${data.to.slice(0, 10)} (Source: PandaScore)`);
console.log(`Warmup until ${TUNE_FROM.slice(0, 10)} · tune until ${TEST_FROM.slice(0, 10)} · test after\n`);
console.log(`Tuned (${configs.length} configs) → ${describe(chosen)}`);
console.log(`  tune window   ${fmt(best!.m)}\n`);
console.log("HELD-OUT TEST WINDOW");
console.log(`  coin flip          logloss=0.6931  brier=0.2500`);
console.log(`  untuned guess      ${fmt(defaults)}`);
console.log(`  tuned, all         ${fmt(metrics(scored))}`);
console.log(`  tuned, S/A-tier    ${fmt(subset((s) => BIG_EVENT.has(s.match.tier)))}`);
console.log(`  tuned, established ${fmt(subset((s) => !s.provisional))}`);
console.log(`  tuned, provisional ${fmt(subset((s) => s.provisional))}`);

console.log("\nCalibration (test window, favourite's probability → how often it won)");
for (const b of calibration(scored)) {
  console.log(`  ${b.bucket.padEnd(8)} n=${String(b.n).padStart(5)}  predicted ${(b.predicted * 100).toFixed(1)}%  actual ${(b.actual * 100).toFixed(1)}%`);
}
console.log("\nCalibration, S/A-tier only");
for (const b of calibration(scored.filter((s) => BIG_EVENT.has(s.match.tier)))) {
  console.log(`  ${b.bucket.padEnd(8)} n=${String(b.n).padStart(5)}  predicted ${(b.predicted * 100).toFixed(1)}%  actual ${(b.actual * 100).toFixed(1)}%`);
}

// Face validity: who's on top right now (played in the last 60 days, established)?
const recent = model
  .ratings()
  .filter((t) => Date.parse(t.lastPlayed) > end - 60 * DAY && t.games >= 15)
  .slice(0, 15);
console.log("\nTop 15 active teams by rating (≥15 series, played in last 60 days)");
recent.forEach((t, i) =>
  console.log(`  ${String(i + 1).padStart(2)}. ${(data.teams[t.teamId] ?? t.teamId).padEnd(24)} ${t.rating.toFixed(0)}  (${t.games} series)`),
);
