import { tool } from "ai";
import { z } from "zod";
import type { EsportsDataSource } from "../data/source";
import { DataSourceIdSchema, GameSchema, TeamSchema, TournamentSchema } from "../schemas";
import { loadMatchRefs } from "./shared";

export const getTeamResultsInput = z.object({
  game: GameSchema.default("cs2").describe("Which game. Only cs2 has data right now."),
  team: z.string().min(1).describe("Team name or acronym, e.g. 'Aurora Wolves' or 'AW'."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(20)
    .default(10)
    .describe("How many of the most recent finished matches to return."),
});

export const TeamResultSchema = z.object({
  matchId: z.string(),
  playedAt: z.string(),
  bestOf: z.number(),
  opponent: TeamSchema,
  tournament: TournamentSchema,
  result: z.enum(["win", "loss", "draw"]),
  /** Maps won, from this team's point of view. Null if the source has no score. */
  score: z.object({ team: z.number(), opponent: z.number() }).nullable(),
});

/** Output contract — the Day 5 form chart renders exactly this. */
export const TeamResultsSchema = z.object({
  source: DataSourceIdSchema,
  isSampleData: z.boolean(),
  team: TeamSchema.nullable(),
  /** Computed in code over `results` — the model never counts. */
  record: z.object({ wins: z.number(), losses: z.number(), draws: z.number() }),
  /** Most recent first. */
  results: z.array(TeamResultSchema),
  note: z.string().optional(),
});
export type TeamResults = z.infer<typeof TeamResultsSchema>;

export async function runGetTeamResults(
  source: EsportsDataSource,
  input: z.input<typeof getTeamResultsInput>,
): Promise<TeamResults> {
  const { game, team: query, limit } = getTeamResultsInput.parse(input);
  const base = { source: source.id, isSampleData: source.isSample };
  const empty = { wins: 0, losses: 0, draws: 0 };

  const [team] = await source.findTeams(game, query);
  if (!team) {
    return { ...base, team: null, record: empty, results: [], note: `No ${game} team found matching "${query}".` };
  }

  const matches = await source.getMatches({ game, status: "finished", teamId: team.id, limit });
  const refs = await loadMatchRefs(source, matches);

  const results = matches.flatMap((m) => {
    const isA = m.teamAId === team.id;
    const opponent = refs.team.get(isA ? m.teamBId : m.teamAId);
    const tournament = refs.tournament.get(m.tournamentId);
    if (!opponent || !tournament) return [];
    return [
      {
        matchId: m.id,
        playedAt: m.startsAt,
        bestOf: m.bestOf,
        opponent,
        tournament,
        result: m.winnerId === null ? "draw" : m.winnerId === team.id ? "win" : "loss",
        score: m.score
          ? { team: isA ? m.score.a : m.score.b, opponent: isA ? m.score.b : m.score.a }
          : null,
      } as const,
    ];
  });

  const record = {
    wins: results.filter((r) => r.result === "win").length,
    losses: results.filter((r) => r.result === "loss").length,
    draws: results.filter((r) => r.result === "draw").length,
  };

  return TeamResultsSchema.parse({
    ...base,
    team,
    record,
    results,
    note: results.length === 0 ? `No finished ${game} matches found for ${team.name}.` : undefined,
  });
}

export function createGetTeamResultsTool(source: EsportsDataSource) {
  return tool({
    description:
      "A team's most recent finished matches: opponent, tournament, map score and win/loss, plus the " +
      "win-loss record over those matches. Use for form, 'how has X been doing', or comparing two teams' recent results.",
    inputSchema: getTeamResultsInput,
    execute: (input) => runGetTeamResults(source, input),
  });
}
