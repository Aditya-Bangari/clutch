import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  byTime,
  metrics,
  pickSwiss,
  simulateSwiss,
  walkForwardModel,
  type Metrics,
  type Predictor,
  type RatedMatch,
} from "../../src";

export type HistoryMatch = RatedMatch & { tournamentId: string };

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

/**
 * The PandaScore history cache (pnpm --filter @clutch/agent fetch:history 12).
 * CLUTCH_HISTORY=cs2-history-24m.json picks another file in .cache/pandascore.
 */
export function loadHistory() {
  const file = process.env.CLUTCH_HISTORY ?? "cs2-history.json";
  return JSON.parse(readFileSync(resolve(ROOT, ".cache/pandascore", file), "utf8")) as {
    from: string;
    to: string;
    matches: HistoryMatch[];
    teams: Record<string, string>;
  };
}

/** PGL Major Singapore 2026, Stage 3 (main stage). */
export const STAGE3 = "ps-22475";

export interface Stage3Result {
  series: Metrics;
  pickemCorrect: number;
  expectedCorrect: number;
  picks: { threeZero: string[]; zeroThree: string[]; advance: string[] };
  actual: Map<string, string>;
}

/**
 * Honest replay of the Stage 3 Pick'Em: picks from data strictly before the
 * stage; series predicted one at a time (earlier Stage 3 results known).
 */
export function stage3Replay(matches: HistoryMatch[], make: () => Predictor, runs = 20_000): Stage3Result {
  const stage = matches.filter((m) => m.tournamentId === STAGE3).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const start = stage[0]!.startsAt;
  const before = matches.filter((m) => Date.parse(m.startsAt) < Date.parse(start));
  const round1 = stage.slice(0, 8).map((m) => [m.teamAId, m.teamBId] as [string, string]);
  const pre = make();
  for (const m of byTime(before)) pre.update(m);
  const odds = simulateSwiss(pre, round1, start, { runs });
  const picks = pickSwiss(odds);

  const rec = new Map<string, [number, number]>();
  for (const m of stage) {
    for (const t of [m.teamAId, m.teamBId]) if (!rec.has(t)) rec.set(t, [0, 0]);
    rec.get(m.winnerId!)![0]++;
    rec.get(m.winnerId === m.teamAId ? m.teamBId : m.teamAId)![1]++;
  }
  const actual = new Map([...rec].map(([t, r]) => [t, r.join("-")]));
  const r = (t: string) => actual.get(t)!;
  const pickemCorrect =
    picks.threeZero.filter((t) => r(t) === "3-0").length +
    picks.zeroThree.filter((t) => r(t) === "0-3").length +
    picks.advance.filter((t) => r(t) === "3-1" || r(t) === "3-2").length;

  const ids = new Set(stage.map((m) => m.id));
  const end = new Date(Date.parse(stage.at(-1)!.startsAt) + 86_400_000).toISOString();
  const series = metrics(walkForwardModel(matches, make(), start, end).scored.filter((s) => ids.has(s.match.id)));
  return { series, pickemCorrect, expectedCorrect: picks.expectedCorrect, picks, actual };
}
