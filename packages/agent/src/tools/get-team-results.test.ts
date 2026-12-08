import { describe, expect, it } from "vitest";
import { createDataSource } from "../data/create-data-source";
import { SeedDataSource } from "../data/seed-source";
import { runGetTeamResults } from "./get-team-results";

const NOW = new Date("2026-12-08T12:00:00Z");
const source = new SeedDataSource(() => NOW);

describe("getTeamResults (seed)", () => {
  it("returns recent finished matches newest-first with a consistent record", async () => {
    const res = await runGetTeamResults(source, { team: "AW", limit: 20 });
    expect(res.team?.id).toBe("t-aurora-wolves");
    expect(res.isSampleData).toBe(true);
    expect(res.results.length).toBeGreaterThan(0);
    const times = res.results.map((r) => r.playedAt);
    expect([...times].sort().reverse()).toEqual(times);
    const { wins, losses, draws } = res.record;
    expect(wins + losses + draws).toBe(res.results.length);
    for (const r of res.results) {
      expect(r.opponent.id).not.toBe("t-aurora-wolves");
      expect(r.score).not.toBeNull();
      expect(r.result === "win").toBe(r.score!.team > r.score!.opponent);
    }
  });

  it("respects the limit", async () => {
    const res = await runGetTeamResults(source, { team: "Aurora Wolves", limit: 2 });
    expect(res.results).toHaveLength(2);
  });
});

describe("createDataSource", () => {
  it("falls back to seed data without a token", () => {
    expect(createDataSource({}).id).toBe("seed");
    expect(createDataSource({ PANDASCORE_TOKEN: "  " }).id).toBe("seed");
    expect(createDataSource({ PANDASCORE_TOKEN: "abc" }).id).toBe("pandascore");
  });
});
