import type { Predictor } from "./calibrated";
import type { Prediction, Tier } from "./elo";
import { pSeries, rng } from "./pickem";

/**
 * Swiss Pick'Em builder: keep every simulated outcome, score any pick set
 * against all of them, and search for the picks that best serve a goal
 * (most correct on average, best shot at the 5/10 coin, best shot at 7+).
 */

/** Final Swiss records, encoded 0..5. */
export const RECORDS = ["3-0", "3-1", "3-2", "2-3", "1-3", "0-3"] as const;
export type Record3 = (typeof RECORDS)[number];
const code = (w: number, l: number) => (w === 3 ? l : 3 + (2 - w)); // 3-0→0 … 0-3→5

export interface SwissOutcomes {
  teams: string[];
  runs: number;
  /** records[run * teams.length + teamIndex] = RECORDS index */
  records: Uint8Array;
}

type Model = Pick<Predictor, "predict">;

/**
 * 16-team Swiss to 3 wins / 3 losses. Round 1 pairings are given; later
 * rounds pair same-record teams, avoiding rematches (approximates Buchholz).
 */
export function simulateSwissOutcomes(
  model: Model,
  round1: readonly [string, string][],
  at: string,
  opts: { runs?: number; seed?: number; bestOf?: (wins: number, losses: number) => number } = {},
): SwissOutcomes {
  const runs = opts.runs ?? 20_000;
  const bestOf = opts.bestOf ?? (() => 3);
  const rand = rng(opts.seed ?? 1);
  const teams = round1.flat();
  const n = teams.length;
  const index = new Map(teams.map((t, i) => [t, i]));
  // Pairwise probabilities, cached per series length
  const cache = new Map<number, Float64Array>();
  const prob = (a: number, b: number, bo: number) => {
    let m = cache.get(bo);
    if (!m) cache.set(bo, (m = new Float64Array(n * n).fill(NaN)));
    let p = m[a * n + b]!;
    if (Number.isNaN(p)) m[a * n + b] = p = pSeries(model, teams[a]!, teams[b]!, at, bo);
    return p;
  };
  const r1 = round1.map(([a, b]) => [index.get(a)!, index.get(b)!] as [number, number]);
  const records = new Uint8Array(runs * n);
  const w = new Uint8Array(n);
  const l = new Uint8Array(n);
  const met = new Uint8Array(n * n);

  for (let r = 0; r < runs; r++) {
    w.fill(0);
    l.fill(0);
    met.fill(0);
    let pairs = r1;
    while (pairs.length) {
      for (const [a, b] of pairs) {
        met[a * n + b] = met[b * n + a] = 1;
        const aWins = rand() < prob(a, b, bestOf(w[a]!, l[a]!));
        const [win, lose] = aWins ? [a, b] : [b, a];
        w[win]!++;
        l[lose]!++;
      }
      const groups = new Map<number, number[]>();
      for (let t = 0; t < n; t++) {
        if (w[t]! < 3 && l[t]! < 3) {
          const k = w[t]! * 4 + l[t]!;
          const g = groups.get(k);
          if (g) g.push(t);
          else groups.set(k, [t]);
        }
      }
      const next: [number, number][] = [];
      for (const g of groups.values()) {
        for (let i = g.length - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          [g[i], g[j]] = [g[j]!, g[i]!];
        }
        while (g.length >= 2) {
          const a = g.shift()!;
          const idx = g.findIndex((b) => !met[a * n + b]);
          next.push([a, g.splice(idx === -1 ? 0 : idx, 1)[0]!]);
        }
      }
      pairs = next;
    }
    for (let t = 0; t < n; t++) records[r * n + t] = code(w[t]!, l[t]!);
  }
  return { teams, runs, records };
}

/** P(each final record) per team. */
export function recordOdds(o: SwissOutcomes): { teamId: string; records: Record<Record3, number> }[] {
  const n = o.teams.length;
  return o.teams.map((teamId, t) => {
    const c = new Array<number>(6).fill(0);
    for (let r = 0; r < o.runs; r++) c[o.records[r * n + t]!]!++;
    return { teamId, records: Object.fromEntries(RECORDS.map((k, i) => [k, c[i]! / o.runs])) as Record<Record3, number> };
  });
}

export interface SwissPickSet {
  threeZero: string[];
  zeroThree: string[];
  /** Advance with 3-1 or 3-2 (a 3-0 team doesn't score an advance pick). */
  advance: string[];
}

export const SWISS_SLOTS = { threeZero: 2, zeroThree: 2, advance: 6 } as const;
export type SwissCategory = keyof typeof SWISS_SLOTS;

const HITS: Record<SwissCategory, (rec: number) => boolean> = {
  threeZero: (rec) => rec === 0,
  zeroThree: (rec) => rec === 5,
  advance: (rec) => rec === 1 || rec === 2,
};

export interface PickStats {
  /** Expected correct picks (of 10). */
  expected: number;
  /** distribution[k] = P(exactly k correct) */
  distribution: number[];
  /** atLeast[k] = P(k or more correct) */
  atLeast: number[];
}

/** Correct-pick count in every simulated run. */
export function scoreRuns(picks: SwissPickSet, o: SwissOutcomes): Uint8Array {
  const n = o.teams.length;
  const idx = new Map(o.teams.map((t, i) => [t, i]));
  const scores = new Uint8Array(o.runs);
  for (const cat of Object.keys(SWISS_SLOTS) as SwissCategory[]) {
    for (const team of picks[cat]) {
      const t = idx.get(team);
      if (t === undefined) continue;
      const hit = HITS[cat];
      for (let r = 0; r < o.runs; r++) if (hit(o.records[r * n + t]!)) scores[r]!++;
    }
  }
  return scores;
}

export function pickStats(picks: SwissPickSet, o: SwissOutcomes): PickStats {
  return statsOf(scoreRuns(picks, o), o.runs);
}

function statsOf(scores: Uint8Array, runs: number): PickStats {
  const distribution = new Array<number>(11).fill(0);
  let sum = 0;
  for (let r = 0; r < runs; r++) {
    distribution[scores[r]!]!++;
    sum += scores[r]!;
  }
  for (let k = 0; k <= 10; k++) distribution[k]! /= runs;
  const atLeast = distribution.map((_, k) => distribution.slice(k).reduce((s, p) => s + p, 0));
  return { expected: sum / runs, distribution, atLeast };
}

/**
 * What a pick set optimises.
 * - expected: most correct picks on average
 * - atLeast: best chance of n or more correct
 * - beat: best chance of strictly more correct than a reference bracket
 *
 * Finding (Stage 3, 2026-12-08): on a Swiss stage the favourites' bracket
 * maximises expected, P(≥5) and P(≥7) at once, so "risk" can't mean a
 * different score goal. It means standing out: beating the crowd's bracket
 * (here: Clutch AI's) with a fixed number of bold picks.
 */
export type RiskGoal = { kind: "expected" } | { kind: "atLeast"; n: number } | { kind: "beat" };

export const RISK_LEVELS = {
  safe: {
    label: "Safe",
    goal: { kind: "expected" } as RiskGoal,
    boldPicks: 0,
    blurb: "The favourites: Clutch AI's own bracket. Best average score and best shot at the coin.",
  },
  balanced: {
    label: "Balanced",
    goal: { kind: "beat" } as RiskGoal,
    boldPicks: 2,
    blurb: "Two bold picks, chosen to cost the least, for a real shot at beating Clutch AI.",
  },
  spicy: {
    label: "Spicy",
    goal: { kind: "beat" } as RiskGoal,
    boldPicks: 4,
    blurb: "Four bold picks. For leaderboards, where matching everyone else can't win.",
  },
} as const;
export type RiskLevel = keyof typeof RISK_LEVELS;

/** Picks (category + team) in `picks` that aren't in `reference`. */
export function boldPicks(picks: SwissPickSet, reference: SwissPickSet): { cat: SwissCategory; teamId: string }[] {
  return (Object.keys(SWISS_SLOTS) as SwissCategory[]).flatMap((cat) =>
    picks[cat].filter((t) => !reference[cat].includes(t)).map((teamId) => ({ cat, teamId })),
  );
}

/** P(picks score strictly more / exactly the same as reference). */
export function versus(picks: SwissPickSet, reference: SwissPickSet, o: SwissOutcomes): { win: number; tie: number; loss: number } {
  const a = scoreRuns(picks, o);
  const b = scoreRuns(reference, o);
  let win = 0;
  let tie = 0;
  for (let r = 0; r < o.runs; r++) {
    if (a[r]! > b[r]!) win++;
    else if (a[r] === b[r]) tie++;
  }
  return { win: win / o.runs, tie: tie / o.runs, loss: (o.runs - win - tie) / o.runs };
}

/** The three risk levels' brackets (safe first; it is the reference for the others). */
export function buildRiskBrackets(o: SwissOutcomes): Record<RiskLevel, SwissPickSet> {
  const safe = optimizeSwissPicks(o, RISK_LEVELS.safe.goal);
  return {
    safe,
    balanced: optimizeSwissPicks(o, RISK_LEVELS.balanced.goal, { reference: safe, minBold: RISK_LEVELS.balanced.boldPicks }),
    spicy: optimizeSwissPicks(o, RISK_LEVELS.spicy.goal, { reference: safe, minBold: RISK_LEVELS.spicy.boldPicks }),
  };
}

/**
 * Local search over pick sets: start from the most likely pick per slot,
 * then keep the best single change (replace a team, or swap two teams'
 * categories) until nothing improves the goal.
 */
export function optimizeSwissPicks(
  o: SwissOutcomes,
  goal: RiskGoal,
  opts: {
    reference?: SwissPickSet;
    minBold?: number;
    maxIter?: number;
    /** Picks that must stay as given (the user's locks). */
    fixed?: readonly { cat: SwissCategory; teamId: string }[];
    /** Picks that must not be made; no `cat` = don't pick the team at all. */
    banned?: readonly { cat?: SwissCategory; teamId: string }[];
  } = {},
): SwissPickSet {
  const maxIter = opts.maxIter ?? 100;
  const minBold = opts.minBold ?? 0;
  if ((goal.kind === "beat" || minBold > 0) && !opts.reference) throw new Error("reference bracket required");
  const n = o.teams.length;
  const runs = o.runs;
  // hit[cat][team] = Uint8Array over runs
  const cats = Object.keys(SWISS_SLOTS) as SwissCategory[];
  const hit = Object.fromEntries(
    cats.map((cat) => [
      cat,
      o.teams.map((_, t) => {
        const a = new Uint8Array(runs);
        for (let r = 0; r < runs; r++) a[r] = HITS[cat](o.records[r * n + t]!) ? 1 : 0;
        return a;
      }),
    ]),
  ) as Record<SwissCategory, Uint8Array[]>;
  const prob = (cat: SwissCategory, t: number) => hit[cat][t]!.reduce((s, v) => s + v, 0) / runs;

  const idx = new Map(o.teams.map((t, i) => [t, i]));
  const indexOf = (id: string) => {
    const t = idx.get(id);
    if (t === undefined) throw new Error(`unknown team ${id}`);
    return t;
  };
  const bannedSet = new Set((opts.banned ?? []).flatMap((b) => (b.cat ? [`${b.cat}|${indexOf(b.teamId)}`] : cats.map((c) => `${c}|${indexOf(b.teamId)}`))));
  const canPlace = (cat: SwissCategory, t: number) => !bannedSet.has(`${cat}|${t}`);

  // Locked picks first, then a greedy start: 0-3 and 3-0 (scarcest), then advance
  const slots: { cat: SwissCategory; team: number; pinned?: boolean }[] = [];
  const used = new Set<number>();
  for (const f of opts.fixed ?? []) {
    const t = indexOf(f.teamId);
    if (used.has(t)) throw new Error(`${f.teamId} is locked into two categories`);
    if (!canPlace(f.cat, t)) throw new Error(`${f.teamId} is both locked and banned in ${f.cat}`);
    slots.push({ cat: f.cat, team: t, pinned: true });
    used.add(t);
  }
  for (const cat of ["zeroThree", "threeZero", "advance"] as SwissCategory[]) {
    const free = SWISS_SLOTS[cat] - slots.filter((s) => s.cat === cat).length;
    if (free < 0) throw new Error(`too many locked ${cat} picks (max ${SWISS_SLOTS[cat]})`);
    const order = [...Array(n).keys()].filter((t) => !used.has(t) && canPlace(cat, t)).sort((a, b) => prob(cat, b) - prob(cat, a));
    if (order.length < free) throw new Error(`not enough eligible teams for ${cat}`);
    for (const t of order.slice(0, free)) {
      slots.push({ cat, team: t });
      used.add(t);
    }
  }

  const ref = opts.reference;
  const refSets = ref
    ? (Object.fromEntries(cats.map((c) => [c, new Set(ref[c].map((t) => idx.get(t)!))])) as Record<SwissCategory, Set<number>>)
    : null;
  const refScores = ref ? scoreRuns(ref, o) : null;
  const isBold = (cat: SwissCategory, t: number) => (refSets ? !refSets[cat].has(t) : false);
  const boldCount = () => slots.filter((s) => isBold(s.cat, s.team)).length;

  const scores = new Int16Array(runs);
  for (const s of slots) for (let r = 0; r < runs; r++) scores[r]! += hit[s.cat][s.team]![r]!;
  const value = (sc: Int16Array) => {
    let sum = 0;
    let over = 0;
    for (let r = 0; r < runs; r++) {
      sum += sc[r]!;
      if (goal.kind === "atLeast" && sc[r]! >= goal.n) over++;
      else if (goal.kind === "beat" && sc[r]! > refScores![r]!) over++;
    }
    const expected = sum / runs;
    // Tie-break on expected so plateaus still move toward better picks
    return goal.kind === "expected" ? expected : over / runs + expected * 1e-4;
  };

  // Phase 1: if bold picks are required, add them one at a time (best value each step)
  // Without a reference there's no bold-pick constraint at all
  let phase: "grow" | "climb" = refSets && boldCount() < minBold ? "grow" : "climb";
  let best = value(scores);
  const trial = new Int16Array(runs);
  for (let iter = 0; iter < maxIter + minBold; iter++) {
    let move: (() => void) | null = null;
    let moveValue = phase === "grow" ? -Infinity : best;
    const before = boldCount();
    // Bold count is held at exactly minBold: grow toward it without overshooting, then only
    // moves that keep it unchanged (otherwise "beat" keeps adding boldness forever)
    const allowed = (delta: number) =>
      phase === "grow" ? delta > 0 && before + delta <= minBold : delta === 0;
    // 1) Replace a slot's team with an unused team
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]!;
      if (s.pinned) continue;
      for (let t = 0; t < n; t++) {
        if (used.has(t) || !canPlace(s.cat, t)) continue;
        if (refSets && !allowed(Number(isBold(s.cat, t)) - Number(isBold(s.cat, s.team)))) continue;
        const out = hit[s.cat][s.team]!;
        const inn = hit[s.cat][t]!;
        for (let r = 0; r < runs; r++) trial[r] = scores[r]! - out[r]! + inn[r]!;
        const v = value(trial);
        if (v > moveValue + 1e-12) {
          moveValue = v;
          move = () => {
            used.delete(s.team);
            used.add(t);
            s.team = t;
          };
        }
      }
    }
    // 2) Swap the teams of two slots in different categories
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i]!;
        const b = slots[j]!;
        if (a.cat === b.cat || a.pinned || b.pinned) continue;
        if (!canPlace(a.cat, b.team) || !canPlace(b.cat, a.team)) continue;
        const delta =
          Number(isBold(a.cat, b.team)) + Number(isBold(b.cat, a.team)) - Number(isBold(a.cat, a.team)) - Number(isBold(b.cat, b.team));
        if (refSets && !allowed(delta)) continue;
        const ha = hit[a.cat];
        const hb = hit[b.cat];
        for (let r = 0; r < runs; r++)
          trial[r] = scores[r]! - ha[a.team]![r]! - hb[b.team]![r]! + ha[b.team]![r]! + hb[a.team]![r]!;
        const v = value(trial);
        if (v > moveValue + 1e-12) {
          moveValue = v;
          move = () => {
            [a.team, b.team] = [b.team, a.team];
          };
        }
      }
    }
    if (!move) {
      if (phase === "grow") throw new Error("cannot reach the required bold picks");
      break;
    }
    move();
    scores.fill(0);
    for (const s of slots) for (let r = 0; r < runs; r++) scores[r]! += hit[s.cat][s.team]![r]!;
    best = value(scores);
    if (phase === "grow" && boldCount() >= minBold) phase = "climb";
  }

  const of = (cat: SwissCategory) => slots.filter((s) => s.cat === cat).map((s) => o.teams[s.team]!);
  return { threeZero: of("threeZero"), zeroThree: of("zeroThree"), advance: of("advance") };
}

/**
 * Predictor backed by a frozen head-to-head matrix (an event snapshot), so
 * the web app can simulate without the rating history.
 */
export class MatrixPredictor implements Model {
  private readonly index: Map<string, number>;

  constructor(
    readonly teams: readonly string[],
    /** pBo3[i][j] = P(team i beats team j in a Bo3) */
    readonly pBo3: readonly (readonly number[])[],
  ) {
    this.index = new Map(teams.map((t, i) => [t, i]));
  }

  predict(teamAId: string, teamBId: string, _at?: string, _tier?: Tier): Prediction {
    const i = this.index.get(teamAId);
    const j = this.index.get(teamBId);
    const pA = i === undefined || j === undefined ? 0.5 : this.pBo3[i]![j]!;
    return { pA, pB: 1 - pA, ratingA: 0, ratingB: 0, gamesA: 0, gamesB: 0, provisional: false };
  }
}

/** A frozen Swiss stage, generated by scripts/snapshot.ts. */
export interface SwissEventSnapshot {
  id: string;
  name: string;
  stage: string;
  startsAt: string;
  generatedAt: string;
  /** Which model produced pBo3, e.g. "plain Elo, 24 months (Source: PandaScore)". */
  model: string;
  teams: { id: string; name: string; country: string | null }[];
  round1: [string, string][];
  pBo3: number[][];
  /** Actual final records, for replays (absent for live events). */
  results?: Record<string, Record3>;
}
