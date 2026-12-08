import type { Game, Match } from "../schemas";
import { buildCs2SeedMatches, CS2_SEED_TEAMS, CS2_SEED_TOURNAMENTS } from "./seed/cs2";
import type { EsportsDataSource, MatchQuery } from "./source";

/** In-memory data source over the fictional seed dataset (CS2 only for now). */
export class SeedDataSource implements EsportsDataSource {
  readonly id = "seed" as const;
  readonly isSample = true;

  constructor(private readonly now: () => Date = () => new Date()) {}

  private matches(game: Game): Match[] {
    return game === "cs2" ? buildCs2SeedMatches(this.now()) : [];
  }

  async getMatches({ game, status, teamId, from, to, limit }: MatchQuery): Promise<Match[]> {
    const fromMs = from ? Date.parse(from) : -Infinity;
    const toMs = to ? Date.parse(to) : Infinity;
    const result = this.matches(game)
      .filter((m) => !status || m.status === status)
      .filter((m) => !teamId || m.teamAId === teamId || m.teamBId === teamId)
      .filter((m) => {
        const t = Date.parse(m.startsAt);
        return t >= fromMs && t <= toMs;
      })
      .sort((x, y) =>
        // upcoming: soonest first; everything else: most recent first
        status === "upcoming"
          ? x.startsAt.localeCompare(y.startsAt)
          : y.startsAt.localeCompare(x.startsAt),
      );
    return limit ? result.slice(0, limit) : result;
  }

  async getTeams(ids: string[]) {
    return CS2_SEED_TEAMS.filter((t) => ids.includes(t.id));
  }

  async findTeams(game: Game, name: string) {
    const q = name.trim().toLowerCase();
    return CS2_SEED_TEAMS.filter(
      (t) =>
        t.game === game &&
        (t.name.toLowerCase().includes(q) || t.acronym.toLowerCase() === q),
    );
  }

  async getTournaments(ids: string[]) {
    return CS2_SEED_TOURNAMENTS.filter((t) => ids.includes(t.id));
  }
}
