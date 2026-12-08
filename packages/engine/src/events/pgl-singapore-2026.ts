import type { Picker, Round } from "../grade";

/**
 * PGL Major Singapore 2026 playoffs — picks LOCKED on 2026-12-08, before
 * QF1 (2026-12-10 09:00 UTC). Never edit after lock: this is the record.
 * See docs/MAJOR-SINGAPORE-2026.md and commits 816acc1 / 0605c84.
 * Ids are PandaScore's (tournament 22476).
 */

const T = {
  FURIA: "ps-124530",
  SPIRIT: "ps-124523",
  THE_ONE: "ps-139563",
  VITALITY: "ps-3455",
  G2: "ps-3210",
  NIP: "ps-3218",
  FUT: "ps-136955",
  NAVI: "ps-3216",
} as const;

const M = {
  QF1: "ps-1817174", // FURIA vs Spirit
  QF2: "ps-1817175", // THE ONE vs Vitality
  QF3: "ps-1817176", // G2 vs NIP
  QF4: "ps-1817177", // FUT vs NAVI
  SF_A: "ps-1817178",
  SF_B: "ps-1817179",
  THIRD: "ps-1817180",
  FINAL: "ps-1817185",
} as const;

const SEMIS = [M.SF_A, M.SF_B];

/** Bracket layout for display: semis are fed by QF3/QF4 and QF1/QF2. */
export const BRACKET = {
  quarters: [M.QF3, M.QF4, M.QF2, M.QF1],
  semis: SEMIS,
  final: M.FINAL,
  /** Which quarterfinals feed each semi slot (for TBD display). */
  semiFeeds: [
    [M.QF3, M.QF4],
    [M.QF2, M.QF1],
  ],
} as const;

const bracket = (qf: [string, string, string, string], sf: [string, string], final: string) => [
  { round: "qf" as Round, matchIds: [M.QF1], teamId: qf[0] },
  { round: "qf" as Round, matchIds: [M.QF2], teamId: qf[1] },
  { round: "qf" as Round, matchIds: [M.QF3], teamId: qf[2] },
  { round: "qf" as Round, matchIds: [M.QF4], teamId: qf[3] },
  { round: "sf" as Round, matchIds: SEMIS, teamId: sf[0] },
  { round: "sf" as Round, matchIds: SEMIS, teamId: sf[1] },
  { round: "final" as Round, matchIds: [M.FINAL], teamId: final },
];

export const PGL_SINGAPORE_2026 = {
  name: "PGL Major Singapore 2026",
  stage: "Playoffs",
  tournamentId: 22476,
  lockedAt: "2026-12-08T15:49:41+05:30",
  firstMatch: "2026-12-10T09:00:00Z",
  pickers: [
    {
      id: "clutch",
      label: "Clutch",
      picks: bracket([T.FURIA, T.VITALITY, T.NIP, T.FUT], [T.FUT, T.FURIA], T.FURIA),
    },
    {
      id: "founder",
      label: "Founder",
      picks: bracket([T.FURIA, T.VITALITY, T.NIP, T.NAVI], [T.NAVI, T.FURIA], T.FURIA),
    },
  ] satisfies Picker[],
  /** Clutch's win probability for the first-listed team, as locked (Bo3). */
  quarterOdds: {
    [M.QF1]: { [T.FURIA]: 0.63, [T.SPIRIT]: 0.37 },
    [M.QF2]: { [T.THE_ONE]: 0.37, [T.VITALITY]: 0.63 },
    [M.QF3]: { [T.G2]: 0.47, [T.NIP]: 0.53 },
    [M.QF4]: { [T.FUT]: 0.54, [T.NAVI]: 0.46 },
  } as Record<string, Record<string, number>>,
  /** Locked Monte Carlo (50k runs, Bo5 final): P(reach semis, final, win). */
  teamOdds: [
    { teamId: T.FURIA, name: "FURIA", country: "BR", reach: [0.63, 0.39, 0.29] },
    { teamId: T.VITALITY, name: "Vitality", country: "FR", reach: [0.64, 0.3, 0.2] },
    { teamId: T.FUT, name: "FUT Esports", country: "TR", reach: [0.55, 0.35, 0.14] },
    { teamId: T.SPIRIT, name: "Spirit", country: "RU", reach: [0.37, 0.18, 0.11] },
    { teamId: T.NAVI, name: "Natus Vincere", country: "UA", reach: [0.45, 0.27, 0.1] },
    { teamId: T.THE_ONE, name: "THE ONE", country: "RU", reach: [0.37, 0.13, 0.06] },
    { teamId: T.NIP, name: "NIP", country: "SE", reach: [0.53, 0.21, 0.05] },
    { teamId: T.G2, name: "G2", country: "DE", reach: [0.47, 0.17, 0.04] },
  ],
  /** Stage 3 (main stage) replay, pre-stage data only. */
  mainStageReplay: { correct: 4, of: 10, need: 5 },
} as const;
