import type { LiveMatch } from "@clutch/engine";
import { PandaScoreClient } from "./client";
import { psId } from "./mapper";
import { lenientList, RawMatchSchema, type RawMatch } from "./raw";

const STATUS: Record<string, LiveMatch["status"]> = {
  not_started: "upcoming",
  postponed: "upcoming",
  running: "live",
  finished: "finished",
  canceled: "canceled",
};

export function toLiveMatch(raw: RawMatch): LiveMatch {
  const teams = raw.opponents
    .filter((o) => o.type === "Team")
    .map(({ opponent: t }) => ({
      id: psId(t.id),
      name: t.name,
      acronym: t.acronym ?? t.name.slice(0, 4).toUpperCase(),
      country: t.location && /^[A-Z]{2}$/.test(t.location) ? t.location : null,
      score: raw.results.find((r) => r.team_id === t.id)?.score ?? 0,
    }));
  return {
    id: psId(raw.id),
    name: raw.name ?? "",
    startsAt: raw.begin_at ?? raw.scheduled_at ?? null,
    bestOf: raw.number_of_games && raw.number_of_games > 0 ? raw.number_of_games : 1,
    status: STATUS[raw.status] ?? "upcoming",
    teams,
    winnerId: raw.winner_id != null ? psId(raw.winner_id) : null,
  };
}

/**
 * Every match of one tournament (one request, ≤100 matches), including live
 * map scores. Returns null without a PandaScore token.
 */
export async function getTournamentMatches(
  tournamentId: number,
  env: Record<string, string | undefined> = process.env,
): Promise<LiveMatch[] | null> {
  const token = env.PANDASCORE_TOKEN?.trim();
  if (!token) return null;
  const client = new PandaScoreClient({ token });
  const raw = await client.get(
    "/csgo/matches",
    { "filter[tournament_id]": tournamentId, sort: "begin_at", per_page: 100 },
    lenientList(RawMatchSchema),
    30_000,
  );
  return raw.map(toLiveMatch);
}
