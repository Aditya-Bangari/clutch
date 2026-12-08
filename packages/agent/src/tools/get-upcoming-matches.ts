import { tool } from "ai";
import { z } from "zod";
import type { EsportsDataSource } from "../data/source";
import { DataSourceIdSchema, GameSchema, TeamSchema, TournamentSchema } from "../schemas";

export const getUpcomingMatchesInput = z.object({
  game: GameSchema.default("cs2").describe("Which game. Only cs2 has data right now."),
  team: z
    .string()
    .optional()
    .describe("Optional team name or acronym to filter by, e.g. 'Aurora Wolves' or 'AW'."),
  days: z
    .number()
    .int()
    .min(1)
    .max(30)
    .default(7)
    .describe("How many days ahead to look."),
  limit: z.number().int().min(1).max(20).default(10),
});

export const UpcomingMatchSchema = z.object({
  id: z.string(),
  startsAt: z.string(),
  bestOf: z.number(),
  teamA: TeamSchema,
  teamB: TeamSchema,
  tournament: TournamentSchema,
});

/** Output contract — the Day 5 MatchCard renders exactly this. */
export const UpcomingMatchesResultSchema = z.object({
  source: DataSourceIdSchema,
  isSampleData: z.boolean(),
  matches: z.array(UpcomingMatchSchema),
  /** Set when the query couldn't be satisfied (e.g. unknown team). */
  note: z.string().optional(),
});
export type UpcomingMatchesResult = z.infer<typeof UpcomingMatchesResultSchema>;

export async function runGetUpcomingMatches(
  source: EsportsDataSource,
  input: z.input<typeof getUpcomingMatchesInput>,
  now: Date = new Date(),
): Promise<UpcomingMatchesResult> {
  const { game, team, days, limit } = getUpcomingMatchesInput.parse(input);
  const base = { source: source.id, isSampleData: source.isSample };

  let teamId: string | undefined;
  if (team) {
    const found = await source.findTeams(game, team);
    if (found.length === 0) {
      return { ...base, matches: [], note: `No ${game} team found matching "${team}".` };
    }
    teamId = found[0]!.id;
  }

  const matches = await source.getMatches({
    game,
    status: "upcoming",
    teamId,
    from: now.toISOString(),
    to: new Date(now.getTime() + days * 86_400_000).toISOString(),
    limit,
  });

  const [teams, tournaments] = await Promise.all([
    source.getTeams([...new Set(matches.flatMap((m) => [m.teamAId, m.teamBId]))]),
    source.getTournaments([...new Set(matches.map((m) => m.tournamentId))]),
  ]);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const tournamentById = new Map(tournaments.map((t) => [t.id, t]));

  return UpcomingMatchesResultSchema.parse({
    ...base,
    matches: matches.map((m) => ({
      id: m.id,
      startsAt: m.startsAt,
      bestOf: m.bestOf,
      teamA: teamById.get(m.teamAId),
      teamB: teamById.get(m.teamBId),
      tournament: tournamentById.get(m.tournamentId),
    })),
    note: matches.length === 0 ? `No upcoming ${game} matches in the next ${days} days.` : undefined,
  });
}

export function createGetUpcomingMatchesTool(source: EsportsDataSource) {
  return tool({
    description:
      "List upcoming esports matches (schedule, teams, tournament, best-of). " +
      "Use for 'who plays next', 'what matches are coming up', or before analysing a specific upcoming match.",
    inputSchema: getUpcomingMatchesInput,
    execute: (input) => runGetUpcomingMatches(source, input),
  });
}
