/**
 * PGL Major Singapore 2026 — live test of the engine against the real Pick'Em.
 *
 *   pnpm --filter @clutch/agent fetch:history 12
 *   pnpm --filter @clutch/engine major
 *
 * Part 1 (honest replay): Stage 3 picks using ONLY data from before Stage 3
 *   started, then graded against what happened.
 * Part 2 (live): playoff bracket picks from all data up to now, to be locked
 *   in (committed) before the quarterfinals.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  calibration,
  metrics,
  pickSwiss,
  rateMatches,
  simulateBracket,
  simulateSwiss,
  walkForward,
  type RatedMatch,
} from "../src";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const data = JSON.parse(readFileSync(resolve(ROOT, ".cache/pandascore/cs2-history.json"), "utf8")) as {
  matches: (RatedMatch & { tournamentId: string })[];
  teams: Record<string, string>;
};
const name = (id: string) => data.teams[id] ?? id;
const pct = (p: number) => `${(p * 100).toFixed(0)}%`.padStart(4);

// PandaScore ids for this Major (tournament 22475 = Stage 3)
const STAGE3 = "ps-22475";
const stage3 = data.matches
  .filter((m) => m.tournamentId === STAGE3)
  .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
const STAGE3_START = stage3[0]!.startsAt;
const before = data.matches.filter((m) => Date.parse(m.startsAt) < Date.parse(STAGE3_START));

// ── Part 1: Stage 3 replay ──────────────────────────────────────────────────
const round1 = stage3.slice(0, 8).map((m) => [m.teamAId, m.teamBId] as [string, string]);
const preModel = rateMatches(before);
const odds = simulateSwiss(preModel, round1, STAGE3_START);
const picks = pickSwiss(odds);

// Actual records
const rec = new Map<string, [number, number]>();
for (const m of stage3) {
  for (const t of [m.teamAId, m.teamBId]) if (!rec.has(t)) rec.set(t, [0, 0]);
  const loser = m.winnerId === m.teamAId ? m.teamBId : m.teamAId;
  rec.get(m.winnerId!)![0]++;
  rec.get(loser)![1]++;
}
const actual = (t: string) => rec.get(t)!.join("-");

console.log(`\nPGL MAJOR SINGAPORE 2026 — STAGE 3 (main stage) REPLAY`);
console.log(`Trained only on ${before.length} series before ${STAGE3_START.slice(0, 16)}Z. (Source: PandaScore)\n`);
console.log("Team                 P(3-0) P(adv) P(0-3)  actual");
for (const o of [...odds].sort((a, b) => b.pAdvance - a.pAdvance)) {
  console.log(`  ${name(o.teamId).padEnd(18)} ${pct(o.p30)}   ${pct(o.pAdvance)}   ${pct(o.p03)}    ${actual(o.teamId)}`);
}

const hit = (t: string, kind: "30" | "03" | "adv") => {
  const r = actual(t);
  return kind === "30" ? r === "3-0" : kind === "03" ? r === "0-3" : r === "3-1" || r === "3-2";
};
const line = (label: string, ts: string[], kind: "30" | "03" | "adv") =>
  `  ${label.padEnd(8)} ${ts.map((t) => `${name(t)} ${hit(t, kind) ? "✅" : "❌"}(${actual(t)})`).join(", ")}`;
const correct =
  picks.threeZero.filter((t) => hit(t, "30")).length +
  picks.zeroThree.filter((t) => hit(t, "03")).length +
  picks.advance.filter((t) => hit(t, "adv")).length;
console.log(`\nClutch's Stage 3 Pick'Em (expected ${picks.expectedCorrect.toFixed(1)}/10 under the model):`);
console.log(line("3-0", picks.threeZero, "30"));
console.log(line("0-3", picks.zeroThree, "03"));
console.log(line("Advance", picks.advance, "adv"));
console.log(`  → ${correct}/10 correct ${correct >= 5 ? "— passes the 5/10 needed for the coin upgrade ✅" : "— short of the 5/10 needed ❌"}`);

// Per-series: predicted before each match, with earlier Stage 3 results known (as a user would)
const { scored } = walkForward(data.matches, rateMatches([]).config, STAGE3_START, "2026-12-07T00:00:00Z");
const s3Ids = new Set(stage3.map((m) => m.id));
const s3 = scored.filter((s) => s3Ids.has(s.match.id));
const m3 = metrics(s3);
console.log(`\nStage 3 series, predicted one at a time: ${m3.n} series, favourite won ${(m3.accuracy * 100).toFixed(0)}%, log loss ${m3.logLoss.toFixed(3)} (coin 0.693)`);
for (const b of calibration(s3)) console.log(`  ${b.bucket.padEnd(8)} n=${String(b.n).padStart(2)} predicted ${pct(b.predicted)} actual ${pct(b.actual)}`);

// ── Part 2: playoffs, live ──────────────────────────────────────────────────
const NOW_MODEL = rateMatches(data.matches);
const QF: [string, string][] = [
  ["ps-124530", "ps-124523"], // QF1 FURIA vs Spirit        Dec 11 12:00 UTC
  ["ps-139563", "ps-3455"], //   QF2 THE ONE vs Vitality     Dec 11 09:00 UTC
  ["ps-3210", "ps-3218"], //     QF3 G2 vs NIP               Dec 10 09:00 UTC
  ["ps-136955", "ps-3216"], //   QF4 FUT Esports vs NAVI     Dec 10 12:00 UTC
];
const AT = "2026-12-10T09:00:00Z";
const bracket = simulateBracket(NOW_MODEL, QF, AT, { finalBestOf: 5 });
console.log(`\nPLAYOFFS — LIVE PICKS (trained on all ${data.matches.length} series to ${data.matches.at(-1)!.startsAt.slice(0, 10)})`);
console.log("Quarterfinals (Bo3):");
for (const [a, b] of QF) {
  const p = NOW_MODEL.predict(a, b, AT, "s");
  const [fav, pf] = p.pA >= 0.5 ? [a, p.pA] : [b, p.pB];
  console.log(`  ${name(a).padEnd(14)} vs ${name(b).padEnd(14)} → ${name(fav)} ${pct(pf)}   (ratings ${p.ratingA.toFixed(0)} / ${p.ratingB.toFixed(0)})`);
}
console.log("\nTeam            semis  final  champion");
for (const o of [...bracket].sort((x, y) => y.reach[2]! - x.reach[2]!)) {
  console.log(`  ${name(o.teamId).padEnd(14)} ${pct(o.reach[0]!)}   ${pct(o.reach[1]!)}   ${pct(o.reach[2]!)}`);
}
