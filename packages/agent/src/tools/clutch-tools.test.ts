import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { RatingsSnapshot, SwissEventSnapshot } from "@clutch/engine";
import type { ClutchKnowledge } from "../knowledge";
import { SeedDataSource } from "../data/seed-source";
import { runBuildPickEm } from "./build-pickem";
import { runGetRankings, runGetWinProbability } from "./ratings";
import { runGetTeamProfile } from "./team-profile";

// The real snapshots the web app ships (derived numbers only, safe to read in tests)
const load = <T,>(rel: string) => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8")) as T;
const k: ClutchKnowledge = {
  ratings: load<RatingsSnapshot>("../../../../apps/web/data/ratings/cs2.json"),
  pickem: load<SwissEventSnapshot>("../../../../apps/web/data/events/pgl-singapore-2026-stage3.json"),
  env: {}, // no PandaScore token in tests
};

describe("rating tools", () => {
  it("rankings come back in order with movement", () => {
    const r = runGetRankings(k, { limit: 5 });
    expect(r.teams).toHaveLength(5);
    expect(r.teams.map((t) => t.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(r.source).toBe("Source: PandaScore");
  });

  it("win probability is symmetric and finds teams by loose name", () => {
    const ab = runGetWinProbability(k, { teamA: "vitality", teamB: "MOUZ" });
    const ba = runGetWinProbability(k, { teamA: "mouz", teamB: "Team Vitality" });
    expect(ab.found && ba.found).toBe(true);
    if (!ab.found || !ba.found) return;
    expect(ab.teamA.winPct + ab.teamB.winPct).toBeCloseTo(100, 0);
    expect(ab.teamA.winPct).toBeCloseTo(ba.teamB.winPct, 1);
  });

  it("unknown teams return a note, not a made-up number", () => {
    const r = runGetWinProbability(k, { teamA: "Vitality", teamB: "Definitely Not A Team" });
    expect(r.found).toBe(false);
  });
});

describe("buildPickEm", () => {
  it("safe = Clutch AI's own bracket: 10 picks, nothing bold", () => {
    const r = runBuildPickEm(k, { risk: "safe" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.picks).toHaveLength(10);
    expect(r.picks.filter((p) => p.boldVsClutchAI)).toHaveLength(0);
    expect(r.isReplay).toBe(true);
    // Results of the replay are never exposed to the model
    expect(JSON.stringify(r)).not.toMatch(/"results"/);
  });

  it("spicy has 4 bold picks and a lower expected score", () => {
    const safe = runBuildPickEm(k, { risk: "safe" });
    const spicy = runBuildPickEm(k, { risk: "spicy" });
    if (!safe.ok || !spicy.ok) throw new Error("build failed");
    expect(spicy.picks.filter((p) => p.boldVsClutchAI)).toHaveLength(4);
    expect(spicy.expectedCorrect).toBeLessThanOrEqual(safe.expectedCorrect);
  });

  it("honours locks and avoids, and reports their cost", () => {
    const team = k.pickem.teams[15]!.name; // an arbitrary team
    const r = runBuildPickEm(k, { lock: [{ team, pick: "3-0" }], avoid: [{ team: k.pickem.teams[0]!.name }] });
    if (!r.ok) throw new Error(r.note);
    expect(r.picks).toContainEqual(expect.objectContaining({ team, pick: "3-0", lockedByUser: true }));
    expect(r.picks.map((p) => p.team)).not.toContain(k.pickem.teams[0]!.name);
    expect(r.costOfConstraints).not.toBeNull();
  });

  it("rejects teams that aren't in the stage", () => {
    const r = runBuildPickEm(k, { lock: [{ team: "Nonexistent Esports", pick: "advance" }] });
    expect(r.ok).toBe(false);
  });
});

describe("getTeamProfile", () => {
  it("falls back to ratings only without PandaScore access", async () => {
    const r = await runGetTeamProfile(new SeedDataSource(), k, { team: "FURIA" });
    expect(r.found).toBe(true);
    expect(r).toMatchObject({ ranking: { rank: expect.any(Number) } });
  });
});
