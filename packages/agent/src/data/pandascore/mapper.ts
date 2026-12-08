import type { Match, MatchStatus, Team, Tournament } from "../../schemas";
import type { RawMatch, RawTeam, RawTournament } from "./raw";

/** Our ids are strings, prefixed so they never collide with other sources. */
export const psId = (id: number) => `ps-${id}`;

export function parsePsId(id: string): number | null {
  const m = /^ps-(\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
}

/** /csgo/ also holds old CS:GO matches; Clutch is CS2 only. */
export function isCs2(raw: RawMatch): boolean {
  const t = raw.videogame_title;
  if (!t) return true;
  return t.slug !== "cs-go" && !t.name?.includes("Global Offensive");
}

export function mapTeam(raw: RawTeam): Team {
  return {
    id: psId(raw.id),
    game: "cs2",
    name: raw.name,
    acronym: raw.acronym || raw.name.slice(0, 4).toUpperCase(),
    region: raw.location || "",
  };
}

const TIERS = new Set(["s", "a", "b", "c", "d"]);

export function mapTournament(
  raw: Omit<RawTournament, "league" | "serie">,
  league?: RawTournament["league"],
  serie?: RawTournament["serie"],
): Tournament {
  const tier = raw.tier?.toLowerCase() ?? "";
  return {
    id: psId(raw.id),
    game: "cs2",
    // e.g. "IEM — Cologne 2026 — Playoffs"
    name: [league?.name, serie?.full_name || serie?.name, raw.name].filter(Boolean).join(" — "),
    tier: TIERS.has(tier) ? (tier as Tournament["tier"]) : "unranked",
    stage: raw.name.toLowerCase(),
    lan: raw.type === "offline",
  };
}

const STATUS: Record<string, MatchStatus> = {
  not_started: "upcoming",
  postponed: "upcoming",
  running: "live",
  finished: "finished",
  canceled: "canceled",
};

/** Returns null for matches we can't represent yet (teams TBD, no date). */
export function mapMatch(raw: RawMatch): Match | null {
  const teams = raw.opponents.filter((o) => o.type === "Team").map((o) => o.opponent);
  const startsAt = raw.begin_at ?? raw.scheduled_at;
  const status = STATUS[raw.status];
  if (teams.length < 2 || !startsAt || !status) return null;
  const [a, b] = teams as [RawTeam, RawTeam];

  const scoreOf = (teamId: number) => raw.results.find((r) => r.team_id === teamId)?.score ?? 0;
  const hasScore = status === "finished" && raw.results.length > 0;

  return {
    id: psId(raw.id),
    game: "cs2",
    tournamentId: psId(raw.tournament.id),
    teamAId: psId(a.id),
    teamBId: psId(b.id),
    startsAt,
    bestOf: raw.number_of_games && raw.number_of_games > 0 ? raw.number_of_games : 1,
    status,
    winnerId: raw.winner_id != null ? psId(raw.winner_id) : null,
    score: hasScore ? { a: scoreOf(a.id), b: scoreOf(b.id) } : null,
  };
}
