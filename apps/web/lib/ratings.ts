/*
 * Clutch's CS2 rating snapshot (made by `pnpm --filter @clutch/engine ratings`).
 * SERVER ONLY: the JSON is ~1 MB, never import this from a "use client" file.
 */
import { expectedScore } from "@clutch/engine";
import ratingsJson from "@/data/ratings/cs2.json";

export interface RatedTeam {
  name: string;
  rating: number;
  games: number;
  lastPlayed: string;
  rank: number | null;
  /** [days since epoch, rating], weekly over the last year */
  history: [number, number][];
}

const R = ratingsJson as unknown as {
  generatedAt: string;
  asOf: string;
  model: string;
  teams: Record<string, RatedTeam>;
  /** match number → [team A number, P(team A wins)] */
  probs: Record<string, [number, number]>;
};

export const RATINGS_AS_OF = R.asOf;

export const teamNum = (psId: string) => psId.replace(/^ps-/, "");
export { teamHref } from "./links";

export const getRated = (psId: string): RatedTeam | null => R.teams[psId] ?? null;

/**
 * Currently ranked teams, best first. `moved` = places gained since ~3 months
 * ago, among today's ranked teams (rank movement is immune to rating drift,
 * unlike raw rating change). null if the team had no rating back then.
 */
export function rankedTeams(): (RatedTeam & { id: string; moved: number | null })[] {
  const ranked = Object.entries(R.teams)
    .filter(([, t]) => t.rank !== null)
    .map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => a.rank! - b.rank!);
  const cutoff = Math.round(Date.parse(R.asOf) / 864e5) - 91;
  const then = ranked
    .map((t) => ({ id: t.id, r: t.history.filter(([d]) => d <= cutoff).at(-1)?.[1] }))
    .filter((x): x is { id: string; r: number } => x.r !== undefined)
    .sort((a, b) => b.r - a.r);
  const before = new Map(then.map((x, k) => [x.id, k + 1]));
  return ranked.map((t) => ({ ...t, moved: before.has(t.id) ? before.get(t.id)! - t.rank! : null }));
}

export const topIds = (n: number) => new Set(rankedTeams().slice(0, n).map((t) => t.id));

/** Clutch's pre-match win probability for `teamPsId` in a past series, if it was rated. */
export function pastWinProb(matchPsId: string, teamPsId: string): number | null {
  const p = R.probs[teamNum(matchPsId)];
  if (!p) return null;
  return String(p[0]) === teamNum(teamPsId) ? p[1] : 1 - p[1];
}

/** Current win probability A vs B from the snapshot ratings (null if either is unrated). */
export function winProb(aPsId: string, bPsId: string): number | null {
  const a = getRated(aPsId);
  const b = getRated(bPsId);
  return a && b ? expectedScore(a.rating, b.rating) : null;
}
