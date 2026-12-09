import { tool } from "ai";
import { z } from "zod";
import {
  boldPicks,
  buildRiskBrackets,
  MatrixPredictor,
  optimizeSwissPicks,
  pickStats,
  recordOdds,
  RISK_LEVELS,
  simulateSwissOutcomes,
  versus,
  type RiskLevel,
  type SwissCategory,
  type SwissEventSnapshot,
  type SwissOutcomes,
  type SwissPickSet,
} from "@clutch/engine";
import { pct, type ClutchKnowledge } from "../knowledge";

const PICK = z.enum(["3-0", "advance", "0-3"]);
type Pick = z.infer<typeof PICK>;
const CAT: Record<Pick, SwissCategory> = { "3-0": "threeZero", advance: "advance", "0-3": "zeroThree" };
const LABEL: Record<SwissCategory, Pick> = { threeZero: "3-0", advance: "advance", zeroThree: "0-3" };

export const buildPickEmInput = z.object({
  risk: z
    .enum(["safe", "balanced", "spicy"])
    .default("safe")
    .describe("safe = the favourites (Clutch AI's own bracket); balanced = 2 bold picks; spicy = 4 bold picks."),
  lock: z
    .array(z.object({ team: z.string(), pick: PICK }))
    .max(10)
    .default([])
    .describe("Picks the user insists on, e.g. [{team:'Vitality', pick:'3-0'}]. The rest is optimised around them."),
  avoid: z
    .array(z.object({ team: z.string(), pick: PICK.optional() }))
    .max(16)
    .default([])
    .describe("Picks to rule out. Omit `pick` to keep the team out of the bracket entirely."),
});

/** Simulating 10,000 Swiss stages is ~100 ms: do it once per snapshot. */
const cache = new WeakMap<SwissEventSnapshot, { o: SwissOutcomes; brackets: Record<RiskLevel, SwissPickSet>; odds: Map<string, Record<string, number>> }>();
function simulate(e: SwissEventSnapshot) {
  let c = cache.get(e);
  if (!c) {
    const ids = e.teams.map((t) => t.id);
    const o = simulateSwissOutcomes(new MatrixPredictor(ids, e.pBo3), e.round1, e.startsAt, { runs: 10_000, seed: 1 });
    c = { o, brackets: buildRiskBrackets(o), odds: new Map(recordOdds(o).map((r) => [r.teamId, r.records])) };
    cache.set(e, c);
  }
  return c;
}

const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");

export function runBuildPickEm(k: ClutchKnowledge, input: z.input<typeof buildPickEmInput>) {
  const { risk, lock, avoid } = buildPickEmInput.parse(input);
  const e = k.pickem;
  const { o, brackets, odds } = simulate(e);
  const name = new Map(e.teams.map((t) => [t.id, t.name]));

  // Resolve names against the 16 teams in this stage only
  const unknown: string[] = [];
  const resolve = (q: string) => {
    const n = norm(q);
    const t = e.teams.find((t) => norm(t.name) === n) ?? e.teams.find((t) => norm(t.name).includes(n) || (n.length > 2 && n.includes(norm(t.name))));
    if (!t) unknown.push(q);
    return t?.id;
  };
  const fixed = lock.flatMap((l) => {
    const id = resolve(l.team);
    return id ? [{ cat: CAT[l.pick], teamId: id }] : [];
  });
  const banned = avoid.flatMap((a) => {
    const id = resolve(a.team);
    return id ? [{ cat: a.pick && CAT[a.pick], teamId: id }] : [];
  });
  const event = { name: e.name, stage: e.stage, teams: e.teams.map((t) => t.name) };
  if (unknown.length) {
    return { ok: false as const, event, note: `Not in this stage: ${unknown.join(", ")}. Only the 16 teams listed can be picked.` };
  }

  const level = RISK_LEVELS[risk];
  const reference = brackets.safe;
  let picks: SwissPickSet;
  try {
    picks =
      fixed.length || banned.length
        ? optimizeSwissPicks(o, level.goal, { reference, minBold: level.boldPicks, fixed, banned })
        : brackets[risk];
  } catch (err) {
    return { ok: false as const, event, note: `Can't build that bracket: ${err instanceof Error ? err.message : String(err)}.` };
  }

  const chanceOf = (cat: SwissCategory, id: string) => {
    const r = odds.get(id)!;
    return cat === "threeZero" ? r["3-0"]! : cat === "zeroThree" ? r["0-3"]! : r["3-1"]! + r["3-2"]!;
  };
  const bold = new Set(boldPicks(picks, reference).map((b) => `${b.cat}|${b.teamId}`));
  const locked = new Set(fixed.map((f) => `${f.cat}|${f.teamId}`));
  const row = (cat: SwissCategory) => (id: string) => {
    const r = odds.get(id)!;
    return {
      id,
      team: name.get(id)!,
      pick: LABEL[cat],
      chancePct: pct(chanceOf(cat, id)),
      boldVsClutchAI: bold.has(`${cat}|${id}`),
      lockedByUser: locked.has(`${cat}|${id}`),
      // Full record distribution: the "why" behind the pick
      recordChancesPct: Object.fromEntries(Object.entries(r).map(([rec, p]) => [rec, pct(p)])),
    };
  };
  const stats = pickStats(picks, o);
  const base = pickStats(brackets[risk], o);
  const vs = versus(picks, reference, o);

  return {
    ok: true as const,
    event,
    risk: { level: risk, meaning: level.blurb },
    picks: [...picks.threeZero.map(row("threeZero")), ...picks.advance.map(row("advance")), ...picks.zeroThree.map(row("zeroThree"))],
    expectedCorrect: Math.round(stats.expected * 100) / 100,
    chanceOf5PlusPct: pct(stats.atLeast[5]!),
    chanceOf7PlusPct: pct(stats.atLeast[7]!),
    vsClutchAI: { beatPct: pct(vs.win), tiePct: pct(vs.tie), losePct: pct(vs.loss) },
    costOfConstraints:
      fixed.length || banned.length ? { expectedCorrectLost: Math.round((base.expected - stats.expected) * 100) / 100 } : null,
    method: "10,000 simulations of the stage from win probabilities frozen before it started.",
    isReplay: Boolean(e.results),
    builderUrl: "/builder",
    source: "Source: PandaScore",
  };
}

export function createBuildPickEmTool(k: ClutchKnowledge) {
  return tool({
    description:
      `Build or adjust a Pick'Em bracket for ${k.pickem.name} ${k.pickem.stage} (Swiss: two 3-0 picks, six advance picks, two 0-3 picks). ` +
      "Runs Clutch's simulator and optimiser, honouring the user's locked and avoided picks, and returns every pick with its " +
      "chance, expected correct picks, chance of 5+ (the coin) and 7+, and chance of beating Clutch AI's own bracket. " +
      "Call it again with new locks/avoids whenever the user wants changes.",
    inputSchema: buildPickEmInput,
    execute: async (input) => runBuildPickEm(k, input),
  });
}
