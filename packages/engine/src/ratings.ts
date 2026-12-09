import { expectedScore } from "./elo";
import { mapProbFromBo3, seriesProb } from "./pickem";

/**
 * Clutch's frozen CS2 ratings (written by scripts/ratings.ts). Pure helpers
 * over it, shared by the web app (team pages, rankings) and the agent's tools,
 * so a number on the site and a number in chat always come from the same code.
 */
export interface RatedTeam {
  name: string;
  rating: number;
  /** Rated series played. */
  games: number;
  lastPlayed: string;
  /** Null when not ranked (too few games or inactive for 90+ days). */
  rank: number | null;
  /** [days since epoch, rating], weekly over the last year */
  history: [number, number][];
}

export interface RatingsSnapshot {
  generatedAt: string;
  asOf: string;
  model: string;
  /** Keyed by PandaScore team id ("ps-3240"). */
  teams: Record<string, RatedTeam>;
  /** match number → [team A number, P(team A wins)] */
  probs: Record<string, [number, number]>;
}

export type RankedTeam = RatedTeam & { id: string; rank: number; moved: number | null };

const num = (psId: string) => psId.replace(/^ps-/, "");

/**
 * Currently ranked teams, best first. `moved` = places gained since ~3 months
 * ago among today's ranked teams (rank movement is immune to Elo's upward
 * drift, unlike raw rating change). Null if the team had no rating then.
 */
export function rankedTeams(s: RatingsSnapshot): RankedTeam[] {
  const ranked = Object.entries(s.teams)
    .filter(([, t]) => t.rank !== null)
    .map(([id, t]) => ({ id, ...t, rank: t.rank! }))
    .sort((a, b) => a.rank - b.rank);
  const cutoff = Math.round(Date.parse(s.asOf) / 864e5) - 91;
  const then = ranked
    .map((t) => ({ id: t.id, r: t.history.filter(([d]) => d <= cutoff).at(-1)?.[1] }))
    .filter((x): x is { id: string; r: number } => x.r !== undefined)
    .sort((a, b) => b.r - a.r);
  const before = new Map(then.map((x, k) => [x.id, k + 1]));
  return ranked.map((t) => ({ ...t, moved: before.has(t.id) ? before.get(t.id)! - t.rank : null }));
}

/** Clutch's pre-match win probability for `teamPsId` in a past series, if it was rated. */
export function pastWinProb(s: RatingsSnapshot, matchPsId: string, teamPsId: string): number | null {
  const p = s.probs[num(matchPsId)];
  if (!p) return null;
  return String(p[0]) === num(teamPsId) ? p[1] : 1 - p[1];
}

/**
 * Current win probability for A over B in a best-of-N, from snapshot ratings.
 * Ratings are learned mostly from Bo3s, so other lengths are rescaled through
 * the per-map probability (a Bo1 is closer to a coin flip, a Bo5 less so).
 */
export function winProb(s: RatingsSnapshot, aPsId: string, bPsId: string, bestOf = 3): number | null {
  const a = s.teams[aPsId];
  const b = s.teams[bPsId];
  if (!a || !b) return null;
  const p = expectedScore(a.rating, b.rating);
  return bestOf === 3 ? p : seriesProb(mapProbFromBo3(p), bestOf);
}

const norm = (x: string) =>
  x
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Words fans add or drop ("Team Vitality", "Aurora Gaming"), ignored when matching. */
const FILLER = /\b(team|esports?|gaming|club)\b/g;
/** Common short names → the name in the data. */
const ALIASES: Record<string, string> = {
  navi: "natusvincere",
  vp: "virtuspro",
  ninjasinpyjamas: "nip",
  mongolz: "themongolz",
  c9: "cloud9",
  bb: "betboomteam",
  "100t": "100thieves",
};
const core = (x: string) => {
  const k = norm(x.toLowerCase().replace(FILLER, " ")) || norm(x);
  return ALIASES[k] ?? k;
};

/**
 * Find rated teams by name: exact match first, then prefix, then substring
 * (either way round). Filler words like "Team" are ignored and a few common
 * short names are understood. Within each tier, ranked and higher-rated teams
 * come first (so "Vitality" finds the main roster, not an academy side).
 */
export function findRatedTeams(s: RatingsSnapshot, query: string, limit = 5): (RatedTeam & { id: string })[] {
  const q = core(query);
  if (!q) return [];
  const all = Object.entries(s.teams).map(([id, t]) => ({ id, ...t, key: core(t.name) }));
  const score = (k: string) =>
    k === q ? 0 : k.startsWith(q) ? 1 : k.includes(q) ? 2 : k.length >= 4 && q.includes(k) ? 3 : -1;
  return all
    .map((t) => ({ t, sc: score(t.key) }))
    .filter((x) => x.sc >= 0)
    .sort((a, b) => a.sc - b.sc || Number(b.t.rank !== null) - Number(a.t.rank !== null) || b.t.rating - a.t.rating)
    .slice(0, limit)
    .map(({ t: { key: _key, ...t } }) => t);
}
