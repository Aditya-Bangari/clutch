import { describe, expect, it } from "vitest";
import { extractTeam, planDevModeReply } from "./dev-mode";

describe("dev mode router", () => {
  it.each([
    ["How has Vitality been doing lately?", "Vitality"],
    ["how is team Liquid playing", "Liquid"],
    ["When does Aurora Wolves play next?", "Aurora Wolves"],
    ["form of NAVI", "NAVI"],
    ["Spirit's recent results", "Spirit"],
  ])("extracts the team from %j", (text, team) => {
    expect(extractTeam(text)).toBe(team);
  });

  it("routes form questions to getTeamResults", () => {
    expect(planDevModeReply("How has Vitality been doing lately?")).toEqual({
      kind: "tool",
      tool: "getTeamResults",
      input: { team: "Vitality" },
    });
  });

  it("routes schedule questions to getUpcomingMatches", () => {
    expect(planDevModeReply("What CS2 matches are coming up?")).toEqual({
      kind: "tool",
      tool: "getUpcomingMatches",
      input: {},
    });
    expect(planDevModeReply("When does Aurora Wolves play next?")).toMatchObject({
      tool: "getUpcomingMatches",
      input: { team: "Aurora Wolves" },
    });
  });

  it("refuses betting, and explains itself for anything else", () => {
    expect(planDevModeReply("What are the odds on the next match?")).toMatchObject({ kind: "text" });
    expect(planDevModeReply("tell me a joke")).toMatchObject({ kind: "text" });
  });
});
