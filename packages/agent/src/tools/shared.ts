import type { EsportsDataSource } from "../data/source";
import type { Match } from "../schemas";

/** Fetch the teams and tournaments referenced by a set of matches, as lookups. */
export async function loadMatchRefs(source: EsportsDataSource, matches: Match[]) {
  const [teams, tournaments] = await Promise.all([
    source.getTeams([...new Set(matches.flatMap((m) => [m.teamAId, m.teamBId]))]),
    source.getTournaments([...new Set(matches.map((m) => m.tournamentId))]),
  ]);
  return {
    team: new Map(teams.map((t) => [t.id, t])),
    tournament: new Map(tournaments.map((t) => [t.id, t])),
  };
}
