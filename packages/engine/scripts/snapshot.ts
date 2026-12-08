/**
 * Freeze a Swiss stage into an event snapshot for the web builder:
 * team list, round-1 pairings, the model's head-to-head Bo3 matrix as of
 * the stage start, and (for replays) the actual final records.
 *
 *   CLUTCH_HISTORY=cs2-history-24m.json pnpm --filter @clutch/engine snapshot
 *
 * The snapshot holds only Clutch's own derived probabilities plus public
 * facts (team names, final records) — no raw PandaScore payloads.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  byTime,
  EloModel,
  MatrixPredictor,
  boldPicks,
  buildRiskBrackets,
  pickStats,
  RECORDS,
  RISK_LEVELS,
  simulateSwissOutcomes,
  type Record3,
  type RiskLevel,
  type SwissEventSnapshot,
  versus,
} from "../src";
import { loadHistory, STAGE3 } from "./lib/data";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const COUNTRY: Record<string, string> = {};

const data = loadHistory();
const stage = data.matches.filter((m) => m.tournamentId === STAGE3).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
const startsAt = stage[0]!.startsAt;
const before = data.matches.filter((m) => Date.parse(m.startsAt) < Date.parse(startsAt));
const elo = new EloModel();
for (const m of byTime(before)) elo.update(m);

const round1 = stage.slice(0, 8).map((m) => [m.teamAId, m.teamBId] as [string, string]);
const teams = round1.flat();
const pBo3 = teams.map((a) => teams.map((b) => (a === b ? 0.5 : Math.round(elo.predict(a, b, startsAt, "s").pA * 1e4) / 1e4)));

// Actual records
const wl = new Map(teams.map((t) => [t, [0, 0]]));
for (const m of stage) {
  wl.get(m.winnerId!)![0]!++;
  wl.get(m.winnerId === m.teamAId ? m.teamBId : m.teamAId)![1]!++;
}
const results = Object.fromEntries([...wl].map(([t, [w, l]]) => [t, `${w}-${l}` as Record3]));

// Team countries (PandaScore team location, fetched once for this stage; public facts)
Object.assign(COUNTRY, {
  "ps-124522": "BY", "ps-130564": "SA", "ps-126452": "US", "ps-3240": "DE", "ps-136955": "TR", "ps-124523": "RU",
  "ps-3209": "DK", "ps-133708": "BR", "ps-3216": "UA", "ps-3455": "FR", "ps-3210": "DE", "ps-131505": "RU",
  "ps-139563": "RU", "ps-124530": "BR", "ps-3218": "SE",
});

const snapshot: SwissEventSnapshot = {
  id: "pgl-singapore-2026-stage3",
  name: "PGL Major Singapore 2026",
  stage: "Stage 3 (replay)",
  startsAt,
  generatedAt: new Date().toISOString(),
  model: "Plain Elo, trained on 24 months of CS2 series before the stage (Source: PandaScore)",
  teams: teams.map((id) => ({ id, name: data.teams[id] ?? id, country: COUNTRY[id] ?? null })),
  round1,
  pBo3,
  results,
};

const out = resolve(ROOT, "apps/web/data/events", `${snapshot.id}.json`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(snapshot, null, 1) + "\n");
console.log(`Wrote ${out}\n`);

// How would each risk level have done on the real stage?
const model = new MatrixPredictor(teams, pBo3);
const outcomes = simulateSwissOutcomes(model, round1, startsAt, { runs: 20_000 });
const name = (id: string) => data.teams[id] ?? id;
const ok = (id: string, cat: "threeZero" | "zeroThree" | "advance") => {
  const r = results[id];
  return cat === "threeZero" ? r === "3-0" : cat === "zeroThree" ? r === "0-3" : r === "3-1" || r === "3-2";
};
const brackets = buildRiskBrackets(outcomes);
for (const level of Object.keys(RISK_LEVELS) as RiskLevel[]) {
  const picks = brackets[level];
  const st = pickStats(picks, outcomes);
  const vs = versus(picks, brackets.safe, outcomes);
  const actual = (["threeZero", "zeroThree", "advance"] as const).reduce((n, c) => n + picks[c].filter((t) => ok(t, c)).length, 0);
  const bold = boldPicks(picks, brackets.safe).map((b) => `${name(b.teamId)} (${b.cat})`).join(", ");
  console.log(
    `${RISK_LEVELS[level].label.padEnd(9)} expected ${st.expected.toFixed(2)}  P(≥5) ${(st.atLeast[5]! * 100).toFixed(0)}%  beat AI ${(vs.win * 100).toFixed(0)}% / tie ${(vs.tie * 100).toFixed(0)}%  → actual ${actual}/10`,
  );
  console.log(`  3-0: ${picks.threeZero.map(name).join(", ")} · 0-3: ${picks.zeroThree.map(name).join(", ")}`);
  console.log(`  advance: ${picks.advance.map(name).join(", ")}`);
  if (bold) console.log(`  bold: ${bold}`);
}

