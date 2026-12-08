import type { Game, Match, Team, Tournament } from "../../schemas";
import type { EsportsDataSource, MatchQuery } from "../source";
import type { PandaScoreClient } from "./client";
import { isCs2, mapMatch, mapTeam, mapTournament, parsePsId } from "./mapper";
import { lenientList, RawMatchSchema, RawTeamSchema, RawTournamentSchema } from "./raw";

const MIN = 60_000;
/** How long each kind of response is cached (free plan: 1,000 req/hour). */
const TTL = {
  live: 30_000,
  upcoming: 2 * MIN,
  any: 2 * MIN,
  finished: 10 * MIN,
  canceled: 10 * MIN,
  reference: 60 * MIN,
} as const;

const MatchList = lenientList(RawMatchSchema);
const TeamList = lenientList(RawTeamSchema);
const TournamentList = lenientList(RawTournamentSchema);

const PATH: Record<string, string> = {
  upcoming: "/csgo/matches/upcoming",
  live: "/csgo/matches/running",
  finished: "/csgo/matches/past",
};

/**
 * Filter status server-side. /past also returns canceled matches, whose
 * begin_at is null — and the live API sorts nulls FIRST on "-begin_at"
 * (the docs say last), so without this they fill the page.
 */
const STATUS_FILTER: Record<string, string> = {
  upcoming: "not_started,postponed",
  live: "running",
  finished: "finished",
  canceled: "canceled",
};

/**
 * Real CS2 data from PandaScore (free "Fixtures" plan: schedules, results,
 * rosters — no stats). Display requires "Source: PandaScore" attribution;
 * tool results carry source: "pandascore" so the UI can show it.
 */
export class PandaScoreDataSource implements EsportsDataSource {
  readonly id = "pandascore" as const;
  readonly isSample = false;

  // Matches embed their teams and tournament; remember them so the tools'
  // getTeams/getTournaments lookups rarely need another request.
  private readonly teams = new Map<string, Team>();
  private readonly tournaments = new Map<string, Tournament>();

  constructor(private readonly client: PandaScoreClient) {}

  async getMatches(q: MatchQuery): Promise<Match[]> {
    if (q.game !== "cs2") return [];
    const teamNum = q.teamId ? parsePsId(q.teamId) : undefined;
    if (teamNum === null) return [];

    const range =
      q.from || q.to
        ? `${q.from ?? "2012-01-01T00:00:00Z"},${q.to ?? "2100-01-01T00:00:00Z"}`
        : undefined;

    const raw = await this.client.get(
      (q.status && PATH[q.status]) ?? "/csgo/matches",
      {
        "filter[opponent_id]": teamNum,
        "filter[status]": q.status ? STATUS_FILTER[q.status] : undefined,
        "range[begin_at]": range,
        sort: q.status === "upcoming" ? "begin_at" : "-begin_at",
        // Over-fetch a little: TBD and CS:GO-era rows get dropped below.
        per_page: Math.min((q.limit ?? 50) + 10, 100),
      },
      MatchList,
      TTL[q.status ?? "any"],
    );

    const out: Match[] = [];
    for (const m of raw) {
      if (!isCs2(m)) continue;
      const match = mapMatch(m);
      if (!match || (q.status && match.status !== q.status)) continue;
      for (const o of m.opponents) {
        if (o.type === "Team") this.teams.set(`ps-${o.opponent.id}`, mapTeam(o.opponent));
      }
      this.tournaments.set(match.tournamentId, mapTournament(m.tournament, m.league, m.serie));
      out.push(match);
    }
    return q.limit ? out.slice(0, q.limit) : out;
  }

  async getTeams(ids: string[]): Promise<Team[]> {
    const missing = ids.filter((id) => !this.teams.has(id)).map(parsePsId);
    const nums = missing.filter((n): n is number => n !== null);
    if (nums.length) {
      const raw = await this.client.get(
        "/csgo/teams",
        { "filter[id]": nums.join(","), per_page: 100 },
        TeamList,
        TTL.reference,
      );
      for (const t of raw) this.teams.set(`ps-${t.id}`, mapTeam(t));
    }
    return ids.flatMap((id) => this.teams.get(id) ?? []);
  }

  async findTeams(game: Game, name: string): Promise<Team[]> {
    if (game !== "cs2") return [];
    const q = name.trim();
    if (!q) return [];
    let raw = await this.client.get(
      "/csgo/teams",
      { "search[name]": q, per_page: 20 },
      TeamList,
      TTL.reference,
    );
    if (raw.length === 0) {
      raw = await this.client.get(
        "/csgo/teams",
        { "search[acronym]": q, per_page: 20 },
        TeamList,
        TTL.reference,
      );
    }
    const teams = raw.map(mapTeam);
    for (const t of teams) this.teams.set(t.id, t);
    // Exact name/acronym first, then shorter names ("Vitality" before "Vitality Academy")
    const lq = q.toLowerCase();
    const exact = (t: Team) => t.name.toLowerCase() === lq || t.acronym.toLowerCase() === lq;
    return teams.sort((x, y) => Number(exact(y)) - Number(exact(x)) || x.name.length - y.name.length);
  }

  async getTournaments(ids: string[]): Promise<Tournament[]> {
    const nums = ids
      .filter((id) => !this.tournaments.has(id))
      .map(parsePsId)
      .filter((n): n is number => n !== null);
    if (nums.length) {
      const raw = await this.client.get(
        "/csgo/tournaments",
        { "filter[id]": nums.join(","), per_page: 100 },
        TournamentList,
        TTL.reference,
      );
      for (const t of raw) this.tournaments.set(`ps-${t.id}`, mapTournament(t, t.league, t.serie));
    }
    return ids.flatMap((id) => this.tournaments.get(id) ?? []);
  }
}
