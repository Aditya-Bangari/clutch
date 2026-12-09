import { describe, expect, it } from "vitest";
import {
  MatrixPredictor,
  optimizeSwissPicks,
  pickStats,
  recordOdds,
  boldPicks,
  buildRiskBrackets,
  RISK_LEVELS,
  simulateSwissOutcomes,
  versus,
  type SwissPickSet,
} from "./swiss";

// 16 teams with strengths 16..1: team 0 strongest
const teams = Array.from({ length: 16 }, (_, i) => `t${i}`);
const strength = (i: number) => 16 - i;
const pBo3 = teams.map((_, i) => teams.map((_, j) => (i === j ? 0.5 : 1 / (1 + Math.exp(-(strength(i) - strength(j)) * 0.25)))));
const model = new MatrixPredictor(teams, pBo3);
const round1: [string, string][] = Array.from({ length: 8 }, (_, i) => [`t${i}`, `t${i + 8}`]);
const o = simulateSwissOutcomes(model, round1, "2026-01-01T00:00:00Z", { runs: 4000, seed: 3 });

describe("swiss builder", () => {
  it("every run ends with exactly 8 advancing teams and valid record counts", () => {
    const n = teams.length;
    for (let r = 0; r < 50; r++) {
      const recs = Array.from(o.records.slice(r * n, r * n + n));
      expect(recs.filter((x) => x <= 2).length).toBe(8);
      expect(recs.filter((x) => x === 0).length).toBe(2); // two 3-0s
      expect(recs.filter((x) => x === 5).length).toBe(2); // two 0-3s
    }
  });

  it("record odds sum to 1 and favour the strong team", () => {
    const odds = recordOdds(o);
    for (const t of odds) expect(Object.values(t.records).reduce((s, p) => s + p, 0)).toBeCloseTo(1);
    expect(odds[0]!.records["3-0"]).toBeGreaterThan(odds[15]!.records["3-0"]);
  });

  it("stats are consistent", () => {
    const picks: SwissPickSet = { threeZero: ["t0", "t1"], zeroThree: ["t14", "t15"], advance: ["t2", "t3", "t4", "t5", "t6", "t7"] };
    const s = pickStats(picks, o);
    expect(s.distribution.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(s.atLeast[0]).toBeCloseTo(1);
    expect(s.expected).toBeGreaterThan(3);
  });

  it("safe is best on average; balanced/spicy make exactly their bold picks and can beat safe", () => {
    const b = buildRiskBrackets(o);
    const stats = { safe: pickStats(b.safe, o), balanced: pickStats(b.balanced, o), spicy: pickStats(b.spicy, o) };
    expect(stats.safe.expected).toBeGreaterThanOrEqual(stats.balanced.expected - 1e-9);
    expect(stats.balanced.expected).toBeGreaterThanOrEqual(stats.spicy.expected - 1e-9);
    expect(boldPicks(b.balanced, b.safe)).toHaveLength(RISK_LEVELS.balanced.boldPicks);
    expect(boldPicks(b.spicy, b.safe)).toHaveLength(RISK_LEVELS.spicy.boldPicks);
    expect(versus(b.balanced, b.safe, o).win).toBeGreaterThan(0.05);
    const v = versus(b.spicy, b.safe, o);
    expect(v.win + v.tie + v.loss).toBeCloseTo(1);
  });

  it("optimised picks are 10 distinct teams in the right slot counts", () => {
    const p = optimizeSwissPicks(o, { kind: "expected" });
    expect(p.threeZero).toHaveLength(2);
    expect(p.zeroThree).toHaveLength(2);
    expect(p.advance).toHaveLength(6);
    expect(new Set([...p.threeZero, ...p.zeroThree, ...p.advance]).size).toBe(10);
  });

  it("respects locked and banned picks", () => {
    const safe = optimizeSwissPicks(o, { kind: "expected" });
    const p = optimizeSwissPicks(o, { kind: "expected" }, {
      fixed: [{ cat: "zeroThree", teamId: "t0" }],
      banned: [{ teamId: "t1" }, { cat: "advance", teamId: "t2" }],
    });
    expect(p.zeroThree).toContain("t0");
    expect([...p.threeZero, ...p.zeroThree, ...p.advance]).not.toContain("t1");
    expect(p.advance).not.toContain("t2");
    expect(new Set([...p.threeZero, ...p.zeroThree, ...p.advance]).size).toBe(10);
    // A silly lock costs expected score
    expect(pickStats(p, o).expected).toBeLessThan(pickStats(safe, o).expected);
  });

  it("rejects impossible constraints", () => {
    const g = { kind: "expected" } as const;
    expect(() => optimizeSwissPicks(o, g, { fixed: ["t0", "t1", "t2"].map((teamId) => ({ cat: "threeZero" as const, teamId })) })).toThrow(/too many/);
    expect(() => optimizeSwissPicks(o, g, { fixed: [{ cat: "advance", teamId: "nope" }] })).toThrow(/unknown team/);
  });
});
