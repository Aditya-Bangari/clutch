/**
 * Hand-written PandaScore-shaped responses for tests, following the
 * documented field names. Teams are fictional.
 */
export const rawTeam = (id: number, name: string, acronym: string | null = null) => ({
  id,
  name,
  acronym,
  location: "EU",
  image_url: null,
  slug: name.toLowerCase(),
});

export const rawMatch = (over: Record<string, unknown> = {}) => ({
  id: 9001,
  begin_at: "2026-12-01T15:00:00Z",
  scheduled_at: "2026-12-01T15:00:00Z",
  status: "finished",
  number_of_games: 3,
  forfeit: false,
  draw: false,
  match_type: "best_of",
  opponents: [
    { type: "Team", opponent: rawTeam(1, "Alpha Squad", "ALP") },
    { type: "Team", opponent: rawTeam(2, "Beta Unit", "BET") },
  ],
  results: [
    { team_id: 1, score: 2 },
    { team_id: 2, score: 1 },
  ],
  winner_id: 1,
  winner_type: "Team",
  league: { id: 10, name: "Test League", slug: "test-league" },
  serie: { id: 20, full_name: "Winter 2026", name: null },
  tournament: { id: 30, name: "Playoffs", tier: "a", type: "offline", slug: "playoffs" },
  videogame: { id: 3, name: "Counter-Strike", slug: "cs-go" },
  videogame_title: { id: 13, name: "Counter-Strike 2", slug: "cs-2" },
  ...over,
});
