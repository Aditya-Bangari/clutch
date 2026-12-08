import type { DataSourceId, Game, Match, Team, Tournament } from "../schemas";

export interface MatchQuery {
  game: Game;
  status?: Match["status"];
  /** Only matches involving this team id. */
  teamId?: string;
  /** Inclusive ISO bounds on startsAt. */
  from?: string;
  to?: string;
  limit?: number;
}

/**
 * Every tool reads through this interface. Implementations: seed (now),
 * PandaScore (Day 2), OpenDota (Dota 2). The agent and UI never know
 * which one is behind it.
 */
export interface EsportsDataSource {
  readonly id: DataSourceId;
  /** True when the data is fictional sample data. */
  readonly isSample: boolean;
  getMatches(query: MatchQuery): Promise<Match[]>;
  getTeams(ids: string[]): Promise<Team[]>;
  findTeams(game: Game, name: string): Promise<Team[]>;
  getTournaments(ids: string[]): Promise<Tournament[]>;
}
