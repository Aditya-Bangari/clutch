import { describe, expect, it } from "vitest";
import { gradePicker, type LiveMatch, type Picker } from "./grade";

const team = (id: string, score = 0) => ({ id, name: id, acronym: id, country: null, score });
const m = (id: string, a: string, b: string, status: LiveMatch["status"], winnerId: string | null = null): LiveMatch => ({
  id,
  name: id,
  startsAt: "2026-12-10T09:00:00Z",
  bestOf: 3,
  status,
  teams: a ? [team(a), team(b)] : [],
  winnerId,
});

const picker: Picker = {
  id: "p",
  label: "P",
  picks: [
    { round: "qf", matchIds: ["q1"], teamId: "A" },
    { round: "qf", matchIds: ["q2"], teamId: "C" },
    { round: "sf", matchIds: ["s1", "s2"], teamId: "A" },
    { round: "sf", matchIds: ["s1", "s2"], teamId: "C" },
    { round: "final", matchIds: ["f"], teamId: "A" },
  ],
};

describe("grade", () => {
  it("before anything is played, everything is pending", () => {
    const g = gradePicker(picker, [m("q1", "A", "B", "upcoming"), m("q2", "C", "D", "upcoming"), m("s1", "", "", "upcoming")]);
    expect(g.picks.every((p) => p.status === "pending")).toBe(true);
    expect(g.correct).toBe(0);
  });

  it("grades finished matches, marks live ones, and busts picks for eliminated teams", () => {
    const g = gradePicker(picker, [
      m("q1", "A", "B", "finished", "A"),
      m("q2", "C", "D", "finished", "D"),
      m("s1", "A", "D", "live"),
      m("f", "", "", "upcoming"),
    ]);
    expect(g.picks.map((p) => p.status)).toEqual(["correct", "wrong", "live", "wrong", "pending"]);
    expect(g.correct).toBe(1);
    expect(g.decided).toBe(3);
    const qf = g.goals.find((x) => x.round === "qf")!;
    expect(qf).toMatchObject({ correct: 1, possible: 1, met: false, dead: true });
    const sf = g.goals.find((x) => x.round === "sf")!;
    expect(sf).toMatchObject({ possible: 1, dead: false });
  });
});
