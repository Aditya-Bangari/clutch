import type { TeamMatch, TeamRef, Tier } from "@clutch/engine";
import { PandaScoreClient } from "./client";
import { isCs2, psId } from "./mapper";
import { lenientList, RawMatchSchema, RawTeamProfileSchema, type RawMatch, type RawTeam } from "./raw";

export interface Player {
  id: string;
  nickname: string;
  realName: string | null;
  country: string | null;
  age: number | null;
  role: string | null;
  photo: string | null;
}

export interface TeamProfile {
  team: TeamRef & { players: Player[] };
  /** Last 12 months, newest first. pWin is null here; the web app fills it from Clutch's ratings. */
  past: TeamMatch[];
  upcoming: { id: string; startsAt: string | null; opponent: TeamRef | null; bestOf: number; event: string; stage: string; tier: Tier }[];
  fetchedAt: string;
}

const TIERS = new Set(["s", "a", "b", "c", "d"]);
const HOUR = 3_600_000;
const country = (loc: string | null | undefined) => (loc && /^[A-Z]{2}$/.test(loc) ? loc : null);

export const teamRef = (t: RawTeam): TeamRef => ({
  id: psId(t.id),
  name: t.name,
  acronym: t.acronym || t.name.slice(0, 4).toUpperCase(),
  country: country(t.location),
  logo: t.image_url ?? null,
});

const tierOf = (raw: RawMatch): Tier => {
  const t = raw.tournament.tier?.toLowerCase() ?? "";
  return TIERS.has(t) ? (t as Tier) : "unranked";
};
/** "Grand Final: FURIA vs Vitality" → "Grand Final"; "MOUZ vs G2" → "". */
const stageOf = (raw: RawMatch) => (raw.name?.includes(":") ? raw.name.split(":")[0]!.trim() : "");
const eventOf = (raw: RawMatch) => ({
  id: psId(raw.serie?.id ?? raw.tournament.id),
  name: [raw.league?.name, raw.serie?.full_name || raw.serie?.name].filter(Boolean).join(" ") || raw.tournament.name,
});

export function toTeamMatch(raw: RawMatch, teamId: number): TeamMatch | null {
  const opp = raw.opponents.find((o) => o.type === "Team" && o.opponent.id !== teamId)?.opponent;
  const startsAt = raw.begin_at ?? raw.scheduled_at;
  if (!opp || !startsAt) return null;
  const score = (id: number) => raw.results.find((r) => r.team_id === id)?.score ?? 0;
  return {
    id: psId(raw.id),
    startsAt,
    opponent: teamRef(opp),
    won: raw.winner_id == null || raw.draw ? null : raw.winner_id === teamId,
    scoreFor: score(teamId),
    scoreAgainst: score(opp.id),
    bestOf: raw.number_of_games && raw.number_of_games > 0 ? raw.number_of_games : 1,
    tier: tierOf(raw),
    stage: stageOf(raw),
    event: eventOf(raw),
    maps: raw.games
      .filter((g) => g.status === "finished" && !g.forfeit && g.winner?.id != null)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((g) => ({ won: g.winner!.id === teamId, lengthSec: g.length ?? null })),
    forfeit: Boolean(raw.forfeit),
    pWin: null,
  };
}

/**
 * Everything the free plan has on one team: profile + roster, last 12 months
 * of series (≤2 pages) and upcoming series. ≤4 requests; callers cache hourly.
 * Returns null without a token, or if the team doesn't exist.
 */
export async function getTeamProfile(
  teamId: number,
  env: Record<string, string | undefined> = process.env,
  now = Date.now(),
): Promise<TeamProfile | null> {
  const token = env.PANDASCORE_TOKEN?.trim();
  if (!token) return null;
  const client = new PandaScoreClient({ token });
  const list = lenientList(RawMatchSchema);

  let raw;
  try {
    raw = await client.get(`/teams/${teamId}`, {}, RawTeamProfileSchema, HOUR);
  } catch {
    return null;
  }
  const range = `${new Date(now - 365 * 86_400_000).toISOString()},${new Date(now).toISOString()}`;
  const page = (n: number) =>
    client.get("/csgo/matches/past", { "filter[opponent_id]": teamId, "range[begin_at]": range, sort: "-begin_at", per_page: 100, page: n }, list, HOUR);
  const [p1, upcoming] = await Promise.all([
    page(1),
    client.get("/csgo/matches/upcoming", { "filter[opponent_id]": teamId, sort: "begin_at", per_page: 10 }, list, HOUR),
  ]);
  const past = p1.length === 100 ? [...p1, ...(await page(2))] : p1;

  return {
    team: {
      ...teamRef(raw),
      players: raw.players
        .filter((p) => p.active !== false)
        .map((p) => ({
          id: psId(p.id),
          nickname: p.name,
          realName: [p.first_name, p.last_name].filter(Boolean).join(" ") || null,
          country: country(p.nationality),
          age: p.age ?? null,
          role: p.role ?? null,
          photo: p.image_url ?? null,
        })),
    },
    past: past.filter(isCs2).flatMap((m) => toTeamMatch(m, teamId) ?? []),
    upcoming: upcoming.filter(isCs2).map((m) => {
      const opp = m.opponents.find((o) => o.type === "Team" && o.opponent.id !== teamId)?.opponent;
      return {
        id: psId(m.id),
        startsAt: m.begin_at ?? m.scheduled_at ?? null,
        opponent: opp ? teamRef(opp) : null,
        bestOf: m.number_of_games && m.number_of_games > 0 ? m.number_of_games : 1,
        event: eventOf(m).name,
        stage: stageOf(m),
        tier: tierOf(m),
      };
    }),
    fetchedAt: new Date(now).toISOString(),
  };
}
