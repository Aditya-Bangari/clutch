import { tool } from "ai";
import { z } from "zod";
import { findRatedTeams, rankedTeams, winProb } from "@clutch/engine";
import { pct, type ClutchKnowledge } from "../knowledge";

const SOURCE = "Source: PandaScore" as const;

export const getRankingsInput = z.object({
  limit: z.number().int().min(1).max(30).default(10).describe("How many teams from the top."),
});

export function runGetRankings(k: ClutchKnowledge, input: z.input<typeof getRankingsInput>) {
  const { limit } = getRankingsInput.parse(input);
  return {
    asOf: k.ratings.asOf,
    model: k.ratings.model,
    source: SOURCE,
    teams: rankedTeams(k.ratings)
      .slice(0, limit)
      .map((t) => ({ id: t.id, rank: t.rank, name: t.name, rating: t.rating, ranksGained3Months: t.moved, ratedSeries: t.games })),
  };
}

export const getWinProbabilityInput = z.object({
  teamA: z.string().min(1).describe("First team name, e.g. 'Vitality'."),
  teamB: z.string().min(1).describe("Second team name, e.g. 'MOUZ'."),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(3).describe("Series length."),
});

export function runGetWinProbability(k: ClutchKnowledge, input: z.input<typeof getWinProbabilityInput>) {
  const { teamA, teamB, bestOf } = getWinProbabilityInput.parse(input);
  const [a] = findRatedTeams(k.ratings, teamA, 1);
  const [b] = findRatedTeams(k.ratings, teamB, 1);
  const missing = [!a && teamA, !b && teamB].filter(Boolean);
  if (!a || !b) {
    return { found: false as const, note: `No Clutch rating for ${missing.join(" or ")}. Check the spelling, or the team has under 10 rated series.` };
  }
  if (a.id === b.id) return { found: false as const, note: `Both names matched ${a.name}.` };
  const p = winProb(k.ratings, a.id, b.id, bestOf)!;
  const team = (t: typeof a) => ({ id: t.id, name: t.name, rating: t.rating, rank: t.rank, ratedSeries: t.games, lastPlayed: t.lastPlayed });
  return {
    found: true as const,
    bestOf,
    teamA: { ...team(a), winPct: pct(p) },
    teamB: { ...team(b), winPct: pct(1 - p) },
    ratingGap: a.rating - b.rating,
    asOf: k.ratings.asOf,
    method: "Elo expected score from Clutch's ratings; Bo1/Bo5 rescaled through the per-map probability.",
    source: SOURCE,
  };
}

export function createRatingTools(k: ClutchKnowledge) {
  return {
    getRankings: tool({
      description:
        "Clutch's own CS2 team rankings (Elo ratings built from 24 months of results): rank, rating and places gained over 3 months. " +
        "Use for 'who is the best team', 'top 10', or to see where a team stands.",
      inputSchema: getRankingsInput,
      execute: async (input) => runGetRankings(k, input),
    }),
    getWinProbability: tool({
      description:
        "Clutch's win probability for a CS2 match between two teams, from the Elo ratings. Always use this for 'who wins', " +
        "'how likely' or 'X vs Y' questions; never estimate probabilities yourself.",
      inputSchema: getWinProbabilityInput,
      execute: async (input) => runGetWinProbability(k, input),
    }),
  };
}
