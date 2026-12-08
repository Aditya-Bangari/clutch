import type { Predictor } from "./calibrated";
import type { Tier } from "./elo";

/** Plain Elo or the calibrated model: anything that predicts a series. */
type Model = Pick<Predictor, "predict">;

/**
 * Monte Carlo for Pick'Em formats. Uses the Elo model's series probabilities;
 * deterministic for a given seed so picks are reproducible.
 */

/** Small seeded PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** P(win one map) that makes a Bo3 series probability equal `pBo3`. */
export function mapProbFromBo3(pBo3: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 50; i++) {
    const p = (lo + hi) / 2;
    if (p * p * (3 - 2 * p) < pBo3) lo = p;
    else hi = p;
  }
  return (lo + hi) / 2;
}

/** Series win probability for a best-of-N given a per-map probability. */
export function seriesProb(pMap: number, bestOf: number): number {
  const need = Math.ceil(bestOf / 2);
  // P(win `need` maps before losing `need`): sum over losses k < need
  let total = 0;
  for (let k = 0; k < need; k++) total += binom(need - 1 + k, k) * pMap ** need * (1 - pMap) ** k;
  return total;
}

function binom(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/**
 * Engine probabilities are learned mostly from Bo3s; rescale to the series
 * length actually played (a Bo5 favours the favourite more, a Bo1 less).
 */
export function pSeries(model: Model, a: string, b: string, at: string, bestOf: number, tier: Tier = "s"): number {
  const p = model.predict(a, b, at, tier).pA;
  return bestOf === 3 ? p : seriesProb(mapProbFromBo3(p), bestOf);
}

export type SwissRecord = `${number}-${number}`;

export interface SwissOdds {
  teamId: string;
  /** Probability of each final record, e.g. "3-0", "3-1", "0-3". */
  records: Record<string, number>;
  p30: number;
  p03: number;
  /** Advances with 3-1 or 3-2 (what Valve's "advance" picks score). */
  pAdvanceNot30: number;
  pAdvance: number;
}

/**
 * 16-team Swiss to 3 wins / 3 losses. Round 1 pairings are given (they're
 * public before the stage); later rounds pair teams with the same record,
 * avoiding rematches where possible (an approximation of Buchholz seeding).
 */
export function simulateSwiss(
  model: Model,
  round1: readonly [string, string][],
  at: string,
  opts: { runs?: number; seed?: number; bestOf?: (wins: number, losses: number) => number } = {},
): SwissOdds[] {
  const runs = opts.runs ?? 20_000;
  const bestOf = opts.bestOf ?? (() => 3);
  const rand = rng(opts.seed ?? 1);
  const teams = round1.flat();
  const cache = new Map<string, number>();
  const prob = (a: string, b: string, bo: number) => {
    const key = `${a}|${b}|${bo}`;
    let p = cache.get(key);
    if (p === undefined) cache.set(key, (p = pSeries(model, a, b, at, bo)));
    return p;
  };
  const tally = new Map(teams.map((t) => [t, new Map<string, number>()]));

  for (let r = 0; r < runs; r++) {
    const w = new Map(teams.map((t) => [t, 0]));
    const l = new Map(teams.map((t) => [t, 0]));
    const met = new Set<string>();
    let pairs: [string, string][] = round1.map(([a, b]) => [a, b]);
    while (pairs.length) {
      for (const [a, b] of pairs) {
        met.add(`${a}|${b}`).add(`${b}|${a}`);
        const aWins = rand() < prob(a, b, bestOf(w.get(a)!, l.get(a)!));
        const [win, lose] = aWins ? [a, b] : [b, a];
        w.set(win, w.get(win)! + 1);
        l.set(lose, l.get(lose)! + 1);
      }
      // Next round: group alive teams by record, shuffle, pair avoiding rematches
      const alive = teams.filter((t) => w.get(t)! < 3 && l.get(t)! < 3);
      const groups = new Map<string, string[]>();
      for (const t of alive) {
        const k = `${w.get(t)}-${l.get(t)}`;
        groups.set(k, [...(groups.get(k) ?? []), t]);
      }
      pairs = [];
      for (const g of groups.values()) {
        for (let i = g.length - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          [g[i], g[j]] = [g[j]!, g[i]!];
        }
        while (g.length >= 2) {
          const a = g.shift()!;
          const idx = g.findIndex((b) => !met.has(`${a}|${b}`));
          pairs.push([a, g.splice(idx === -1 ? 0 : idx, 1)[0]!]);
        }
      }
    }
    for (const t of teams) {
      const rec = `${w.get(t)}-${l.get(t)}`;
      const m = tally.get(t)!;
      m.set(rec, (m.get(rec) ?? 0) + 1);
    }
  }

  return teams.map((teamId) => {
    const m = tally.get(teamId)!;
    const records = Object.fromEntries([...m].map(([k, v]) => [k, v / runs]));
    const p = (k: string) => records[k] ?? 0;
    return {
      teamId,
      records,
      p30: p("3-0"),
      p03: p("0-3"),
      pAdvanceNot30: p("3-1") + p("3-2"),
      pAdvance: p("3-0") + p("3-1") + p("3-2"),
    };
  });
}

export interface SwissPicks {
  threeZero: string[];
  zeroThree: string[];
  advance: string[];
  /** Expected number of correct picks (of 10) under the model. */
  expectedCorrect: number;
}

/** Valve's Swiss Pick'Em: 2× 3-0, 2× 0-3, 6× advance (3-1/3-2). Greedy by probability. */
export function pickSwiss(odds: readonly SwissOdds[]): SwissPicks {
  const used = new Set<string>();
  const take = (n: number, key: (o: SwissOdds) => number) => {
    const chosen = [...odds].filter((o) => !used.has(o.teamId)).sort((x, y) => key(y) - key(x)).slice(0, n);
    for (const o of chosen) used.add(o.teamId);
    return chosen;
  };
  const z = take(2, (o) => o.p03);
  const t = take(2, (o) => o.p30);
  const adv = take(6, (o) => o.pAdvanceNot30);
  const expectedCorrect =
    t.reduce((s, o) => s + o.p30, 0) + z.reduce((s, o) => s + o.p03, 0) + adv.reduce((s, o) => s + o.pAdvanceNot30, 0);
  return { threeZero: t.map((o) => o.teamId), zeroThree: z.map((o) => o.teamId), advance: adv.map((o) => o.teamId), expectedCorrect };
}

export interface BracketOdds {
  teamId: string;
  /** P(reaching each round), index 0 = semifinal, 1 = final, 2 = champion. */
  reach: number[];
}

/**
 * Single-elimination 8-team bracket. `quarters` in bracket order: winners of
 * QF[0]/QF[1] meet in SF1, QF[2]/QF[3] in SF2.
 */
export function simulateBracket(
  model: Model,
  quarters: readonly [string, string][],
  at: string,
  opts: { runs?: number; seed?: number; finalBestOf?: number } = {},
): BracketOdds[] {
  const runs = opts.runs ?? 50_000;
  const rand = rng(opts.seed ?? 1);
  const play = (a: string, b: string, bo: number) => (rand() < pSeries(model, a, b, at, bo) ? a : b);
  const teams = quarters.flat();
  const count = new Map(teams.map((t) => [t, [0, 0, 0]]));
  for (let r = 0; r < runs; r++) {
    const sf = quarters.map(([a, b]) => play(a, b, 3));
    const fin = [play(sf[0]!, sf[1]!, 3), play(sf[2]!, sf[3]!, 3)];
    const champ = play(fin[0]!, fin[1]!, opts.finalBestOf ?? 5);
    for (const t of sf) count.get(t)![0]!++;
    for (const t of fin) count.get(t)![1]!++;
    count.get(champ)![2]!++;
  }
  return teams.map((teamId) => ({ teamId, reach: count.get(teamId)!.map((c) => c / runs) }));
}
