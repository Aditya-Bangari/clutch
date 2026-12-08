/**
 * Clutch win-probability engine: Elo over series results.
 *
 * Pure and deterministic — no I/O, no framework. The LLM never computes a
 * probability; it explains what this returns.
 *
 * Model choices (all tunable via EloConfig, chosen by the backtest):
 * - We rate SERIES outcomes (who won the Bo1/Bo3/Bo5), which is exactly what
 *   a Pick'Em asks, so no map→series conversion is needed.
 * - Margin: a 2-0 moves ratings more than a 2-1.
 * - Tier-aware start: a team first seen at an S-tier event starts higher than
 *   one first seen in an unranked cup. Elo pools that rarely meet otherwise
 *   take months to separate.
 * - Inactivity: ratings regress toward the mean for teams that stop playing
 *   (roster changes, breaks).
 */

export type Tier = "s" | "a" | "b" | "c" | "d" | "unranked";

/** The minimal match shape the engine needs. */
export interface RatedMatch {
  id: string;
  /** ISO 8601 */
  startsAt: string;
  teamAId: string;
  teamBId: string;
  /** Null = draw / no winner (ignored by the engine). */
  winnerId: string | null;
  score: { a: number; b: number } | null;
  bestOf: number;
  tier: Tier;
}

export interface EloConfig {
  /** Base learning rate. */
  k: number;
  /** Extra K per map of margin beyond 1 (2-0 in a Bo3 → ×(1 + marginWeight)). */
  marginWeight: number;
  /** Starting rating offset by the tier a team is first seen at. */
  tierStart: Record<Tier, number>;
  /** Fraction of the distance to 1500 lost per 30 days without a match. */
  regressPerMonth: number;
  /** Below this many rated series, a team's rating is "provisional". */
  provisionalGames: number;
}

export const BASE_RATING = 1500;

/**
 * Tuned on 12 months of CS2 history (Dec 2025 – Dec 2026, Source: PandaScore):
 * best tune-window log loss of a 108-config grid, confirmed on a held-out
 * test window. See docs/BACKTEST.md; re-run with `pnpm --filter @clutch/engine backtest`.
 */
export const DEFAULT_ELO: EloConfig = {
  k: 32,
  marginWeight: 0.5,
  tierStart: { s: 400, a: 250, b: 120, c: 0, d: -80, unranked: -150 },
  regressPerMonth: 0,
  provisionalGames: 5,
};

export interface TeamRating {
  teamId: string;
  rating: number;
  games: number;
  /** ISO 8601 of the last rated series. */
  lastPlayed: string;
}

export interface Prediction {
  /** Probability team A wins the series, 0..1. */
  pA: number;
  pB: number;
  ratingA: number;
  ratingB: number;
  gamesA: number;
  gamesB: number;
  /** True if either team has fewer than provisionalGames rated series. */
  provisional: boolean;
}

/** Standard Elo expectation: P(A beats B). */
export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

const MONTH_MS = 30 * 86_400_000;

export class EloModel {
  private readonly teams = new Map<string, TeamRating>();

  constructor(readonly config: EloConfig = DEFAULT_ELO) {}

  /** Rating as of `at` (applies inactivity regression without mutating). */
  private current(teamId: string, at: string, tier: Tier): { rating: number; games: number } {
    const t = this.teams.get(teamId);
    if (!t) return { rating: BASE_RATING + this.config.tierStart[tier], games: 0 };
    const idleMonths = Math.max(0, (Date.parse(at) - Date.parse(t.lastPlayed)) / MONTH_MS);
    const keep = (1 - this.config.regressPerMonth) ** idleMonths;
    return { rating: BASE_RATING + (t.rating - BASE_RATING) * keep, games: t.games };
  }

  /**
   * Win probability for a series between A and B at time `at`.
   * `tier` only matters for teams we've never seen (their starting rating).
   */
  predict(teamAId: string, teamBId: string, at: string, tier: Tier = "unranked"): Prediction {
    const a = this.current(teamAId, at, tier);
    const b = this.current(teamBId, at, tier);
    const pA = expectedScore(a.rating, b.rating);
    return {
      pA,
      pB: 1 - pA,
      ratingA: a.rating,
      ratingB: b.rating,
      gamesA: a.games,
      gamesB: b.games,
      provisional: Math.min(a.games, b.games) < this.config.provisionalGames,
    };
  }

  /** Apply a finished series. Matches must be fed in chronological order. */
  update(m: RatedMatch): void {
    if (m.winnerId === null || m.teamAId === m.teamBId) return;
    const p = this.predict(m.teamAId, m.teamBId, m.startsAt, m.tier);
    const aWon = m.winnerId === m.teamAId ? 1 : 0;
    const margin = m.score ? Math.abs(m.score.a - m.score.b) : 1;
    const k = this.config.k * (1 + this.config.marginWeight * Math.max(0, margin - 1));
    const delta = k * (aWon - p.pA);
    this.teams.set(m.teamAId, { teamId: m.teamAId, rating: p.ratingA + delta, games: p.gamesA + 1, lastPlayed: m.startsAt });
    this.teams.set(m.teamBId, { teamId: m.teamBId, rating: p.ratingB - delta, games: p.gamesB + 1, lastPlayed: m.startsAt });
  }

  ratings(): TeamRating[] {
    return [...this.teams.values()].sort((x, y) => y.rating - x.rating);
  }

  get(teamId: string): TeamRating | undefined {
    return this.teams.get(teamId);
  }
}

export function byTime(matches: readonly RatedMatch[]): RatedMatch[] {
  // Compare instants, not strings: ISO text with/without milliseconds misorders.
  return [...matches].sort(
    (x, y) => Date.parse(x.startsAt) - Date.parse(y.startsAt) || x.id.localeCompare(y.id),
  );
}

/** Build a model from history (sorted for you). */
export function rateMatches(matches: readonly RatedMatch[], config: EloConfig = DEFAULT_ELO): EloModel {
  const model = new EloModel(config);
  for (const m of byTime(matches)) model.update(m);
  return model;
}
