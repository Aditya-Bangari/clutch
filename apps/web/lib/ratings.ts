/*
 * Clutch's CS2 rating snapshot (made by `pnpm --filter @clutch/engine ratings`).
 * SERVER ONLY: the JSON is ~1 MB, never import this from a "use client" file.
 * The logic lives in @clutch/engine so the scout agent's tools share it.
 */
import * as R from "@clutch/engine";
import type { RatedTeam, RatingsSnapshot } from "@clutch/engine";
import ratingsJson from "@/data/ratings/cs2.json";

export const RATINGS = ratingsJson as unknown as RatingsSnapshot;
export const RATINGS_AS_OF = RATINGS.asOf;
export type { RatedTeam };

export const teamNum = (psId: string) => psId.replace(/^ps-/, "");
export { teamHref } from "./links";

export const getRated = (psId: string): RatedTeam | null => RATINGS.teams[psId] ?? null;
export const rankedTeams = () => R.rankedTeams(RATINGS);
export const topIds = (n: number) => new Set(rankedTeams().slice(0, n).map((t) => t.id));
export const pastWinProb = (matchPsId: string, teamPsId: string) => R.pastWinProb(RATINGS, matchPsId, teamPsId);
export const winProb = (aPsId: string, bPsId: string, bestOf = 3) => R.winProb(RATINGS, aPsId, bPsId, bestOf);
