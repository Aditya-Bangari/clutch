import { describe, expect, it } from "vitest";
import { normaliseStage, placementOf, summariseTeam, winRate, type TeamMatch } from "./team";

const opp = (id: string) => ({ id, name: id.toUpperCase(), acronym: id.toUpperCase(), country: null, logo: null });
let n = 0;
function m(p: Partial<TeamMatch> & { won: boolean | null; score: [number, number] }): TeamMatch {
  n++;
  const [f, a] = p.score;
  return {
    id: `m${n}`,
    startsAt: new Date(Date.UTC(2026, 0, n)).toISOString(),
    opponent: opp("x"),
    scoreFor: f,
    scoreAgainst: a,
    bestOf: 3,
    tier: "s",
    stage: "",
    event: { id: "e1", name: "Event One" },
    maps: [],
    forfeit: false,
    pWin: null,
    ...p,
  };
}

describe("team summary", () => {
  it("counts series, maps, deciders, sweeps and form (newest first)", () => {
    const ms = [
      m({ won: true, score: [2, 0] }),
      m({ won: false, score: [1, 2] }),
      m({ won: true, score: [2, 1] }),
      m({ won: true, score: [2, 1], tier: "b", bestOf: 3 }),
      m({ won: false, score: [0, 1], bestOf: 1 }),
      m({ won: null, score: [0, 0] }),
    ];
    const s = summariseTeam(ms);
    expect(s.series).toEqual({ w: 3, l: 2 });
    expect(s.maps).toEqual({ w: 7, l: 5 });
    expect(s.deciders).toEqual({ w: 2, l: 1 });
    expect(s.sweeps).toEqual({ for: 1, against: 0 });
    expect(s.form).toEqual(["L", "W", "W", "L", "W"]);
    expect(s.streak).toEqual({ kind: "L", n: 1 });
    expect(s.byFormat.map((f) => f.bestOf)).toEqual([1, 3]);
    expect(s.byTier.find((t) => t.tier === "b")!.record).toEqual({ w: 1, l: 0 });
    expect(winRate(s.series)).toBeCloseTo(0.6);
  });

  it("upsets use the pre-match win probability", () => {
    const ms = [
      m({ won: true, score: [2, 0], pWin: 0.3 }),
      m({ won: true, score: [2, 0], pWin: 0.2, opponent: opp("big") }),
      m({ won: false, score: [0, 2], pWin: 0.7 }),
      m({ won: true, score: [2, 0], pWin: 0.6 }),
    ];
    const s = summariseTeam(ms, { top: new Set(["big"]) });
    expect(s.upsets.underdog).toEqual({ w: 2, l: 0 });
    expect(s.upsets.favourite).toEqual({ w: 1, l: 1 });
    expect(s.upsets.biggest!.pWin).toBe(0.2);
    expect(s.vsTop).toEqual({ w: 1, l: 0 });
  });

  it("event placement comes from the last match of the event", () => {
    expect(placementOf(m({ won: true, score: [3, 1], stage: "Grand Final" }))).toBe("Champion");
    expect(placementOf(m({ won: false, score: [1, 3], stage: "Grand final" }))).toBe("Runner-up");
    expect(placementOf(m({ won: false, score: [0, 2], stage: "Semifinal 2" }))).toBe("Out in Semifinal");
    expect(placementOf(m({ won: true, score: [2, 0], stage: "Quarterfinal 1" }))).toBeNull();
    expect(normaliseStage("Lower Bracket Round 1 Match 1")).toBe("Lower Bracket Round 1");
    expect(normaliseStage("Upper bracket semifinal 1")).toBe("Upper bracket semifinal");
  });
});
