import { describe, expect, it } from "vitest";
import { SeedDataSource } from "../data/seed-source";
import { runGetUpcomingMatches } from "./get-upcoming-matches";

const NOW = new Date("2026-12-08T12:00:00Z");
const source = new SeedDataSource(() => NOW);

describe("getUpcomingMatches", () => {
  it("returns upcoming matches soonest-first, enriched with teams and tournament", async () => {
    const res = await runGetUpcomingMatches(source, { game: "cs2" }, NOW);
    expect(res.source).toBe("seed");
    expect(res.isSampleData).toBe(true);
    expect(res.matches.length).toBe(8);
    const times = res.matches.map((m) => m.startsAt);
    expect([...times].sort()).toEqual(times);
    for (const m of res.matches) {
      expect(Date.parse(m.startsAt)).toBeGreaterThan(NOW.getTime());
      expect(m.teamA.name).toBeTruthy();
      expect(m.tournament.name).toBe("Sample Invitational");
    }
  });

  it("filters by team name or acronym", async () => {
    const byName = await runGetUpcomingMatches(source, { game: "cs2", team: "aurora" }, NOW);
    const byAcronym = await runGetUpcomingMatches(source, { game: "cs2", team: "AW" }, NOW);
    expect(byName.matches).toHaveLength(2);
    expect(byAcronym.matches).toEqual(byName.matches);
    for (const m of byName.matches) {
      expect([m.teamA.id, m.teamB.id]).toContain("t-aurora-wolves");
    }
  });

  it("explains an unknown team instead of returning silently empty", async () => {
    const res = await runGetUpcomingMatches(source, { game: "cs2", team: "Real Madrid" }, NOW);
    expect(res.matches).toHaveLength(0);
    expect(res.note).toMatch(/No cs2 team found/);
  });

  it("respects the days window and limit", async () => {
    const oneDay = await runGetUpcomingMatches(source, { game: "cs2", days: 1 }, NOW);
    expect(oneDay.matches.length).toBeLessThan(8);
    const limited = await runGetUpcomingMatches(source, { game: "cs2", limit: 3 }, NOW);
    expect(limited.matches).toHaveLength(3);
  });

  it("returns a note for games without data yet", async () => {
    const res = await runGetUpcomingMatches(source, { game: "dota2" }, NOW);
    expect(res.matches).toHaveLength(0);
    expect(res.note).toBeDefined();
  });
});
