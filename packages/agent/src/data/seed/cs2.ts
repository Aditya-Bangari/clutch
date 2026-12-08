import type { Match, Team, Tournament } from "../../schemas";

/**
 * FICTIONAL sample data. These teams do not exist — we never attach
 * made-up results to real pros. Replaced by PandaScore on Day 2; kept
 * forever for tests, evals and offline dev.
 */

export const CS2_SEED_TEAMS: Team[] = [
  { id: "t-aurora-wolves", game: "cs2", name: "Aurora Wolves", acronym: "AW", region: "EU" },
  { id: "t-iron-saints", game: "cs2", name: "Iron Saints", acronym: "IRS", region: "EU" },
  { id: "t-neon-vipers", game: "cs2", name: "Neon Vipers", acronym: "NV", region: "NA" },
  { id: "t-red-comet", game: "cs2", name: "Red Comet", acronym: "RC", region: "CIS" },
  { id: "t-tidal-force", game: "cs2", name: "Tidal Force", acronym: "TF", region: "SA" },
  { id: "t-lotus-gaming", game: "cs2", name: "Lotus Gaming", acronym: "LTS", region: "Asia" },
  { id: "t-frostbyte", game: "cs2", name: "Frostbyte", acronym: "FB", region: "EU" },
  { id: "t-desert-kings", game: "cs2", name: "Desert Kings", acronym: "DK", region: "MENA" },
];

export const CS2_SEED_TOURNAMENTS: Tournament[] = [
  { id: "tr-sample-qualifier", game: "cs2", name: "Sample Open Qualifier", tier: "b", stage: "groups", lan: false },
  { id: "tr-sample-invitational", game: "cs2", name: "Sample Invitational", tier: "a", stage: "swiss", lan: true },
];

/** Deterministic PRNG (mulberry32) so the seed is identical on every run. */
function prng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hidden "true strength" per team so sample results look plausible. */
const STRENGTH: Record<string, number> = {
  "t-aurora-wolves": 0.9,
  "t-iron-saints": 0.8,
  "t-red-comet": 0.75,
  "t-neon-vipers": 0.6,
  "t-frostbyte": 0.55,
  "t-tidal-force": 0.45,
  "t-lotus-gaming": 0.35,
  "t-desert-kings": 0.3,
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Builds matches relative to `now`: ~30 finished matches over the past
 * 60 days (qualifier) and 8 upcoming Swiss round-1/2 matches over the
 * next 5 days (invitational).
 */
export function buildCs2SeedMatches(now: Date): Match[] {
  const rand = prng(2026);
  const teams = CS2_SEED_TEAMS.map((t) => t.id);
  const base = Math.floor(now.getTime() / HOUR) * HOUR; // stable within the hour
  const matches: Match[] = [];

  // Past results
  for (let i = 0; i < 30; i++) {
    const a = teams[Math.floor(rand() * teams.length)]!;
    let b = teams[Math.floor(rand() * teams.length)]!;
    while (b === a) b = teams[Math.floor(rand() * teams.length)]!;
    const bestOf = rand() < 0.4 ? 1 : 3;
    const pA = STRENGTH[a]! / (STRENGTH[a]! + STRENGTH[b]!);
    const aWins = rand() < pA;
    const loserMaps = bestOf === 1 ? 0 : rand() < 0.5 ? 0 : 1;
    const winMaps = bestOf === 1 ? 1 : 2;
    matches.push({
      id: `m-past-${i + 1}`,
      game: "cs2",
      tournamentId: "tr-sample-qualifier",
      teamAId: a,
      teamBId: b,
      startsAt: new Date(base - (60 - i * 2) * DAY).toISOString(),
      bestOf,
      status: "finished",
      winnerId: aWins ? a : b,
      score: aWins ? { a: winMaps, b: loserMaps } : { a: loserMaps, b: winMaps },
    });
  }

  // Upcoming Swiss round 1 (fixed pairings) — 4 matches/day for 2 days
  const pairings: [string, string][] = [
    ["t-aurora-wolves", "t-desert-kings"],
    ["t-iron-saints", "t-lotus-gaming"],
    ["t-red-comet", "t-tidal-force"],
    ["t-neon-vipers", "t-frostbyte"],
    ["t-aurora-wolves", "t-iron-saints"],
    ["t-red-comet", "t-neon-vipers"],
    ["t-frostbyte", "t-tidal-force"],
    ["t-lotus-gaming", "t-desert-kings"],
  ];
  pairings.forEach(([a, b], i) => {
    matches.push({
      id: `m-up-${i + 1}`,
      game: "cs2",
      tournamentId: "tr-sample-invitational",
      teamAId: a,
      teamBId: b,
      startsAt: new Date(base + (1 + Math.floor(i / 4)) * DAY + (i % 4) * 3 * HOUR).toISOString(),
      bestOf: i < 4 ? 1 : 3,
      status: "upcoming",
      winnerId: null,
      score: null,
    });
  });

  return matches;
}
