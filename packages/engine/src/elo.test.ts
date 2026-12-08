import { describe, expect, it } from "vitest";
import { calibration, metrics, walkForward } from "./backtest";
import { BASE_RATING, DEFAULT_ELO, EloModel, expectedScore, rateMatches, type RatedMatch } from "./elo";

const cfg = { ...DEFAULT_ELO, tierStart: { s: 0, a: 0, b: 0, c: 0, d: 0, unranked: 0 }, regressPerMonth: 0 };

let n = 0;
const match = (a: string, b: string, winner: string, day: number, score = { a: 2, b: 1 }, over: Partial<RatedMatch> = {}): RatedMatch => ({
  id: `m${++n}`,
  startsAt: new Date(Date.UTC(2026, 0, 1) + day * 86_400_000).toISOString(),
  teamAId: a,
  teamBId: b,
  winnerId: winner,
  score,
  bestOf: 3,
  tier: "b",
  ...over,
});

describe("elo", () => {
  it("expected score is symmetric and 50% for equal ratings", () => {
    expect(expectedScore(1500, 1500)).toBe(0.5);
    expect(expectedScore(1600, 1500) + expectedScore(1500, 1600)).toBeCloseTo(1);
    expect(expectedScore(1900, 1500)).toBeCloseTo(10 / 11);
  });

  it("winner gains exactly what the loser drops (zero-sum)", () => {
    const m = new EloModel(cfg);
    m.update(match("A", "B", "A", 0));
    expect(m.get("A")!.rating - BASE_RATING).toBeCloseTo(BASE_RATING - m.get("B")!.rating);
    expect(m.get("A")!.rating).toBeGreaterThan(BASE_RATING);
  });

  it("a 2-0 moves ratings more than a 2-1", () => {
    const sweep = new EloModel(cfg);
    sweep.update(match("A", "B", "A", 0, { a: 2, b: 0 }));
    const close = new EloModel(cfg);
    close.update(match("A", "B", "A", 0, { a: 2, b: 1 }));
    expect(sweep.get("A")!.rating).toBeGreaterThan(close.get("A")!.rating);
  });

  it("the stronger history becomes the favourite, and order doesn't matter", () => {
    const history = [match("A", "B", "A", 0), match("A", "C", "A", 1), match("B", "C", "B", 2)];
    const m1 = rateMatches(history, cfg);
    const m2 = rateMatches([...history].reverse(), cfg);
    const p = m1.predict("A", "C", "2026-02-01T00:00:00Z");
    expect(p.pA).toBeGreaterThan(0.5);
    expect(p.pA + p.pB).toBeCloseTo(1);
    expect(m2.predict("A", "C", "2026-02-01T00:00:00Z").pA).toBeCloseTo(p.pA);
  });

  it("new teams start by tier, and few games are flagged provisional", () => {
    const m = new EloModel(DEFAULT_ELO);
    const p = m.predict("major-team", "cup-team", "2026-01-01T00:00:00Z", "s");
    expect(p.provisional).toBe(true);
    expect(p.pA).toBe(0.5); // same unseen tier → same start
    m.update(match("major-team", "x", "major-team", 0, undefined, { tier: "s" }));
    m.update(match("cup-team", "y", "cup-team", 0, undefined, { tier: "unranked" }));
    expect(m.predict("major-team", "cup-team", "2026-01-02T00:00:00Z").pA).toBeGreaterThan(0.8);
  });

  it("inactive teams regress toward 1500", () => {
    const m = new EloModel({ ...cfg, regressPerMonth: 0.5 });
    for (let d = 0; d < 10; d++) m.update(match("A", `opp${d}`, "A", d));
    const soon = m.predict("A", "Z", "2026-01-12T00:00:00Z").ratingA;
    const later = m.predict("A", "Z", "2026-04-12T00:00:00Z").ratingA;
    expect(soon).toBeGreaterThan(later);
    expect(later).toBeGreaterThan(BASE_RATING);
  });
});

describe("backtest", () => {
  it("scores predictions made before each result (no look-ahead)", () => {
    const history = Array.from({ length: 40 }, (_, i) => match("A", "B", "A", i));
    const { scored } = walkForward(history, cfg, "2026-01-01T00:00:00Z");
    expect(scored[0]!.pA).toBe(0.5); // first prediction knows nothing
    expect(scored.at(-1)!.pA).toBeGreaterThan(0.9); // A always wins → learned
    const m = metrics(scored);
    expect(m.n).toBe(40);
    expect(m.logLoss).toBeLessThan(Math.log(2));
    expect(m.accuracy).toBeGreaterThan(0.9);
  });

  it("calibration buckets cover every scored match", () => {
    const history = Array.from({ length: 30 }, (_, i) => match(i % 2 ? "A" : "B", "C", i % 3 ? "C" : i % 2 ? "A" : "B", i));
    const { scored } = walkForward(history, cfg, "2026-01-01T00:00:00Z");
    const buckets = calibration(scored);
    expect(buckets.reduce((s, b) => s + b.n, 0)).toBe(scored.length);
    for (const b of buckets) expect(b.predicted).toBeGreaterThanOrEqual(0.5);
  });
});
