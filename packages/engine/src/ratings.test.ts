import { describe, expect, it } from "vitest";
import { findRatedTeams, pastWinProb, rankedTeams, winProb, type RatingsSnapshot } from "./ratings";

const day = (iso: string) => Math.round(Date.parse(iso) / 864e5);
const team = (name: string, rating: number, rank: number | null, then: number) => ({
  name,
  rating,
  games: 40,
  lastPlayed: "2026-12-01",
  rank,
  history: [[day("2026-08-01"), then], [day("2026-12-01"), rating]] as [number, number][],
});
const s: RatingsSnapshot = {
  generatedAt: "",
  asOf: "2026-12-08T00:00:00Z",
  model: "test",
  teams: {
    "ps-1": team("Vitality", 2100, 1, 1900),
    "ps-2": team("Vitality Academy", 1700, null, 1650),
    "ps-3": team("MOUZ", 2050, 2, 2000),
  },
  probs: { "99": [1, 0.7] },
};

describe("ratings snapshot", () => {
  it("ranks and measures movement", () => {
    const r = rankedTeams(s);
    expect(r.map((t) => t.id)).toEqual(["ps-1", "ps-3"]);
    expect(r[0]!.moved).toBe(1); // was 2nd three months ago
    expect(r[1]!.moved).toBe(-1);
  });

  it("finds the main roster before the academy", () => {
    expect(findRatedTeams(s, "vitality")[0]!.id).toBe("ps-1");
    expect(findRatedTeams(s, "academy")[0]!.id).toBe("ps-2");
    expect(findRatedTeams(s, "Team Vitality")[0]!.id).toBe("ps-1");
    expect(findRatedTeams(s, "xyz")).toEqual([]);
  });

  it("win probabilities are symmetric and Bo1 is closer to a coin flip", () => {
    const p = winProb(s, "ps-1", "ps-3")!;
    expect(p).toBeGreaterThan(0.5);
    expect(p + winProb(s, "ps-3", "ps-1")!).toBeCloseTo(1);
    expect(winProb(s, "ps-1", "ps-3", 1)!).toBeLessThan(p);
    expect(winProb(s, "ps-1", "ps-3", 5)!).toBeGreaterThan(p);
    expect(winProb(s, "ps-1", "ps-404")).toBeNull();
    expect(pastWinProb(s, "ps-99", "ps-1")).toBe(0.7);
    expect(pastWinProb(s, "ps-99", "ps-3")).toBeCloseTo(0.3);
  });
});
