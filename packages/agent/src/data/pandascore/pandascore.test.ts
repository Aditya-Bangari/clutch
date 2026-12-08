import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { runGetTeamResults } from "../../tools/get-team-results";
import { runGetUpcomingMatches } from "../../tools/get-upcoming-matches";
import { PandaScoreClient, PandaScoreError } from "./client";
import { rawMatch, rawTeam } from "./fixtures";
import { isCs2, mapMatch, mapTournament } from "./mapper";
import { RawMatchSchema } from "./raw";
import { PandaScoreDataSource } from "./source";

const parse = (over: Record<string, unknown> = {}) => RawMatchSchema.parse(rawMatch(over));

describe("mapper", () => {
  it("maps a finished match with score and winner", () => {
    expect(mapMatch(parse())).toEqual({
      id: "ps-9001",
      game: "cs2",
      tournamentId: "ps-30",
      teamAId: "ps-1",
      teamBId: "ps-2",
      startsAt: "2026-12-01T15:00:00Z",
      bestOf: 3,
      status: "finished",
      winnerId: "ps-1",
      score: { a: 2, b: 1 },
    });
  });

  it("maps statuses and leaves score null until finished", () => {
    const up = mapMatch(parse({ status: "not_started", results: [], winner_id: null }))!;
    expect(up.status).toBe("upcoming");
    expect(up.score).toBeNull();
    expect(mapMatch(parse({ status: "running" }))!.status).toBe("live");
    expect(mapMatch(parse({ status: "postponed" }))!.status).toBe("upcoming");
  });

  it("skips matches whose teams are still TBD", () => {
    expect(mapMatch(parse({ opponents: [], results: [] }))).toBeNull();
  });

  it("names tournaments league — serie — stage, and normalises tier", () => {
    const m = parse();
    const t = mapTournament(m.tournament, m.league, m.serie);
    expect(t).toMatchObject({ name: "Test League — Winter 2026 — Playoffs", tier: "a", stage: "playoffs", lan: true });
    expect(mapTournament({ ...m.tournament, tier: "weird" }).tier).toBe("unranked");
  });

  it("tells CS2 apart from old CS:GO matches", () => {
    expect(isCs2(parse())).toBe(true);
    expect(isCs2(parse({ videogame_title: { name: "Counter-Strike: Global Offensive", slug: "cs-go" } }))).toBe(false);
  });
});

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

describe("PandaScoreClient", () => {
  const schema = z.array(z.number());

  it("sends the token as a Bearer header and builds query params", async () => {
    const fetch = vi.fn(async () => jsonResponse([1]));
    const client = new PandaScoreClient({ token: "tok", fetch });
    await client.get("/csgo/matches/past", { "filter[opponent_id]": 7, sort: "-begin_at", skip: undefined }, schema, 1000);
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.pathname).toBe("/csgo/matches/past");
    expect(url.searchParams.get("filter[opponent_id]")).toBe("7");
    expect(url.searchParams.has("skip")).toBe(false);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("caches responses until the TTL expires", async () => {
    let now = 0;
    const fetch = vi.fn(async () => jsonResponse([1]));
    const client = new PandaScoreClient({ token: "t", fetch, now: () => now });
    await client.get("/x", {}, schema, 1000);
    await client.get("/x", {}, schema, 1000);
    expect(fetch).toHaveBeenCalledTimes(1);
    now = 1001;
    await client.get("/x", {}, schema, 1000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("throws a typed error on 429 with Retry-After, and doesn't cache it", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: "slow down" }, 429, { "retry-after": "12" }))
      .mockResolvedValueOnce(jsonResponse([1]));
    const client = new PandaScoreClient({ token: "t", fetch });
    const err = await client.get("/x", {}, schema, 1000).catch((e) => e);
    expect(err).toBeInstanceOf(PandaScoreError);
    expect(err).toMatchObject({ status: 429, retryAfterSeconds: 12 });
    expect(err.message).toContain("retry in 12s");
    await expect(client.get("/x", {}, schema, 1000)).resolves.toEqual([1]);
  });
});

/** Fake PandaScore API that answers by path. */
function fakeApi(routes: Record<string, unknown>) {
  const calls: URL[] = [];
  const fetch = vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    calls.push(url);
    const body = routes[url.pathname];
    return body === undefined ? jsonResponse({ error: "not found" }, 404) : jsonResponse(body);
  });
  return { source: new PandaScoreDataSource(new PandaScoreClient({ token: "t", fetch })), calls };
}

describe("PandaScoreDataSource + tools", () => {
  it("getTeamResults: real-shaped data → record computed in code, with attribution source", async () => {
    const { source, calls } = fakeApi({
      "/csgo/teams": [rawTeam(1, "Alpha Squad", "ALP")],
      "/csgo/matches/past": [
        rawMatch(),
        rawMatch({ id: 9002, winner_id: 2, results: [{ team_id: 1, score: 0 }, { team_id: 2, score: 2 }] }),
        rawMatch({ id: 9003, opponents: [], results: [] }), // TBD → dropped
        rawMatch({ id: 9004, videogame_title: { name: "Counter-Strike: Global Offensive", slug: "cs-go" } }), // CS:GO → dropped
      ],
    });
    const res = await runGetTeamResults(source, { team: "alpha" });
    expect(res.source).toBe("pandascore");
    expect(res.isSampleData).toBe(false);
    expect(res.team?.name).toBe("Alpha Squad");
    expect(res.record).toEqual({ wins: 1, losses: 1, draws: 0 });
    expect(res.results.map((r) => [r.result, r.score])).toEqual([
      ["win", { team: 2, opponent: 1 }],
      ["loss", { team: 0, opponent: 2 }],
    ]);
    expect(res.results[0]!.opponent.name).toBe("Beta Unit");
    const past = calls.find((u) => u.pathname === "/csgo/matches/past")!;
    expect(past.searchParams.get("filter[opponent_id]")).toBe("1");
    // canceled rows (null begin_at) must be filtered server-side, not after paging
    expect(past.searchParams.get("filter[status]")).toBe("finished");
    // teams + tournament came embedded in the matches: no extra lookups
    expect(calls.map((u) => u.pathname)).toEqual(["/csgo/teams", "/csgo/matches/past"]);
  });

  it("getUpcomingMatches: uses the upcoming endpoint with a begin_at range", async () => {
    const NOW = new Date("2026-12-08T12:00:00Z");
    const { source, calls } = fakeApi({
      "/csgo/matches/upcoming": [rawMatch({ status: "not_started", results: [], winner_id: null, begin_at: "2026-12-09T15:00:00Z" })],
    });
    const res = await runGetUpcomingMatches(source, { days: 3 }, NOW);
    expect(res.matches).toHaveLength(1);
    expect(res.matches[0]!.tournament.name).toContain("Playoffs");
    const url = calls[0]!;
    expect(url.searchParams.get("range[begin_at]")).toBe("2026-12-08T12:00:00.000Z,2026-12-11T12:00:00.000Z");
    expect(url.searchParams.get("sort")).toBe("begin_at");
  });

  it("unknown team → a note, not an exception", async () => {
    const { source } = fakeApi({ "/csgo/teams": [] });
    const res = await runGetTeamResults(source, { team: "nobody" });
    expect(res.team).toBeNull();
    expect(res.note).toMatch(/No cs2 team/);
  });
});
