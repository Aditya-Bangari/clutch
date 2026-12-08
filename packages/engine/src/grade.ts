/**
 * Grade locked Pick'Em brackets against live results. Pure: callers fetch
 * the matches (PandaScore) and pass them in.
 */

export type Round = "qf" | "sf" | "final";

export interface LiveTeam {
  id: string;
  name: string;
  acronym: string;
  /** ISO 3166-1 alpha-2, e.g. "FR"; null if unknown or international. */
  country: string | null;
  /** Maps won so far (live) or final score. */
  score: number;
}

export interface LiveMatch {
  id: string;
  name: string;
  /** ISO 8601, null if not scheduled. */
  startsAt: string | null;
  bestOf: number;
  status: "upcoming" | "live" | "finished" | "canceled";
  /** Empty while TBD. */
  teams: LiveTeam[];
  winnerId: string | null;
}

export interface Pick {
  round: Round;
  /** Match ids this pick can be decided in (semis: either semi). */
  matchIds: string[];
  teamId: string;
}

export interface Picker {
  id: string;
  label: string;
  picks: Pick[];
}

export type PickStatus = "correct" | "wrong" | "live" | "pending";

export interface GradedPick extends Pick {
  status: PickStatus;
  /** The match that decided (or is deciding) it, if known. */
  matchId: string | null;
}

export interface RoundGoal {
  round: Round;
  /** Correct picks needed in this round for the in-game coin goal. */
  need: number;
}

/** Valve's playoff goals: 2 correct quarterfinals, 1 semifinal, the grand final. */
export const VALVE_PLAYOFF_GOALS: RoundGoal[] = [
  { round: "qf", need: 2 },
  { round: "sf", need: 1 },
  { round: "final", need: 1 },
];

export interface GradedPicker {
  id: string;
  label: string;
  picks: GradedPick[];
  correct: number;
  decided: number;
  goals: { round: Round; need: number; correct: number; possible: number; met: boolean; dead: boolean }[];
}

export function gradePick(pick: Pick, matches: readonly LiveMatch[]): GradedPick {
  const has = (m: LiveMatch) => m.teams.some((t) => t.id === pick.teamId);
  const m = matches.find((x) => pick.matchIds.includes(x.id) && has(x));
  if (m?.status === "finished" && m.winnerId) {
    return { ...pick, status: m.winnerId === pick.teamId ? "correct" : "wrong", matchId: m.id };
  }
  if (m?.status === "live") return { ...pick, status: "live", matchId: m.id };
  // Knocked out earlier → this pick can't come true
  const out = matches.some((x) => x.status === "finished" && x.winnerId && has(x) && x.winnerId !== pick.teamId);
  return { ...pick, status: out ? "wrong" : "pending", matchId: m?.id ?? null };
}

export function gradePicker(picker: Picker, matches: readonly LiveMatch[], goals = VALVE_PLAYOFF_GOALS): GradedPicker {
  const picks = picker.picks.map((p) => gradePick(p, matches));
  return {
    id: picker.id,
    label: picker.label,
    picks,
    correct: picks.filter((p) => p.status === "correct").length,
    decided: picks.filter((p) => p.status === "correct" || p.status === "wrong").length,
    goals: goals.map(({ round, need }) => {
      const inRound = picks.filter((p) => p.round === round);
      const correct = inRound.filter((p) => p.status === "correct").length;
      const possible = inRound.filter((p) => p.status !== "wrong").length;
      return { round, need, correct, possible, met: correct >= need, dead: possible < need };
    }),
  };
}
