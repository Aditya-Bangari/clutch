/**
 * Experiment: tier-weighted K (damp low tiers, boost S/A) against regional-
 * pool inflation.
 *
 *   pnpm --filter @clutch/engine tier-k
 *
 * Protocol, fixed BEFORE looking at results:
 * - Select by TUNE-window S/A-tier log loss (big events are the product).
 * - Accept only if the held-out TEST window improves on S/A and does not get
 *   worse overall versus the current default.
 * - Stage 3 replay is a sanity check only (33 series), never a selector.
 */
import { BIG_EVENT, DEFAULT_ELO, EloModel, grid, metrics, walkForward, type EloConfig, type Metrics, type Scored } from "../src";
import { loadHistory, stage3Replay } from "./lib/data";

const data = loadHistory();
const start = Date.parse(data.from);
const end = Date.parse(data.to);
const at = (f: number) => new Date(start + (end - start) * f).toISOString();
const TUNE_FROM = at(4 / 12);
const TEST_FROM = at(9 / 12);

const tierK = (low: number, high: number) => ({ s: high, a: high, b: 1, c: low, d: low, unranked: low });
const profiles = [1, 0.75, 0.5, 0.3].flatMap((low) => [1, 1.5, 2].map((high) => ({ low, high, k: tierK(low, high) })));

const configs = grid(DEFAULT_ELO, {
  k: [24, 32, 40, 48],
  marginWeight: [0.25, 0.5, 0.75],
  regressPerMonth: [0, 0.1],
  tierK: profiles.map((p) => p.k),
});

const big = (s: Scored[]) => s.filter((x) => BIG_EVENT.has(x.match.tier));
const evalWindow = (c: EloConfig, from: string, to?: string) => {
  const { scored } = walkForward(data.matches, c, from, to);
  return { all: metrics(scored), big: metrics(big(scored)) };
};
const label = (c: EloConfig) => {
  const p = profiles.find((x) => x.k === c.tierK);
  return `k=${c.k} m=${c.marginWeight} reg=${c.regressPerMonth} low=${p?.low ?? "?"} high=${p?.high ?? "?"}`;
};
const ll = (m: Metrics) => m.logLoss.toFixed(4);

const t0 = Date.now();
const tuned = configs
  .map((c) => ({ c, tune: evalWindow(c, TUNE_FROM, TEST_FROM) }))
  .sort((x, y) => x.tune.big.logLoss - y.tune.big.logLoss);
console.log(`\n${configs.length} configs in ${((Date.now() - t0) / 1000).toFixed(1)}s. Tune S/A n=${tuned[0]!.tune.big.n}\n`);

const baseline = { c: DEFAULT_ELO, tune: evalWindow(DEFAULT_ELO, TUNE_FROM, TEST_FROM) };
const rows = [{ name: "current default", ...baseline }, ...tuned.slice(0, 5).map((t, i) => ({ name: `#${i + 1}`, ...t }))];

console.log("                   ── tune ──────────   ── held-out test ──   ── Stage 3 replay ──");
console.log("                   S/A      all         S/A      all          series  pick'em");
for (const r of rows) {
  const test = evalWindow(r.c, TEST_FROM);
  const s3 = stage3Replay(data.matches, () => new EloModel(r.c));
  console.log(
    `${r.name.padEnd(17)}  ${ll(r.tune.big)}   ${ll(r.tune.all)}      ${ll(test.big)}   ${ll(test.all)}       ${ll(s3.series)}  ${s3.pickemCorrect}/10   ${label(r.c)}`,
  );
}
