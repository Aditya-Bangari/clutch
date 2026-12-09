import { z } from "zod";

/**
 * The subset of PandaScore's response shapes we use. Unknown keys are
 * stripped; anything PandaScore may send as null is nullish.
 * Ref: https://developers.pandascore.co/reference (csgo matches/teams/tournaments)
 */

export const RawTeamSchema = z.object({
  id: z.number(),
  name: z.string(),
  acronym: z.string().nullish(),
  location: z.string().nullish(),
  image_url: z.string().nullish(),
});
export type RawTeam = z.infer<typeof RawTeamSchema>;

const RawLeagueSchema = z.object({ id: z.number(), name: z.string() });
const RawSerieSchema = z.object({
  id: z.number(),
  full_name: z.string().nullish(),
  name: z.string().nullish(),
});

export const RawTournamentSchema = z.object({
  id: z.number(),
  name: z.string(),
  /** s > a > b > c > d > unranked */
  tier: z.string().nullish(),
  /** "offline" | "online" | "online/offline" */
  type: z.string().nullish(),
  league: RawLeagueSchema.nullish(),
  serie: RawSerieSchema.nullish(),
});
export type RawTournament = z.infer<typeof RawTournamentSchema>;

export const RawMatchSchema = z.object({
  id: z.number(),
  /** e.g. "Quarterfinal 1: FURIA vs TS" */
  name: z.string().nullish(),
  begin_at: z.string().nullish(),
  scheduled_at: z.string().nullish(),
  /** "not_started" | "running" | "finished" | "canceled" | "postponed" */
  status: z.string(),
  number_of_games: z.number().nullish(),
  forfeit: z.boolean().nullish(),
  draw: z.boolean().nullish(),
  /** Empty while the teams are TBD. */
  opponents: z.array(z.object({ type: z.string(), opponent: RawTeamSchema })).default([]),
  results: z.array(z.object({ team_id: z.number().nullish(), score: z.number() })).default([]),
  winner_id: z.number().nullish(),
  league: RawLeagueSchema.nullish(),
  serie: RawSerieSchema.nullish(),
  tournament: RawTournamentSchema.omit({ league: true, serie: true }),
  videogame_title: z.object({ name: z.string().nullish(), slug: z.string().nullish() }).nullish(),
  /** Maps in the series: who won and how long it took (the map name is not on the free plan). */
  games: z
    .array(
      z.object({
        position: z.number().nullish(),
        status: z.string().nullish(),
        length: z.number().nullish(),
        forfeit: z.boolean().nullish(),
        winner: z.object({ id: z.number().nullish() }).nullish(),
      }),
    )
    .default([]),
});
export type RawMatch = z.infer<typeof RawMatchSchema>;

/**
 * Parse a list item-by-item: one odd record from the API drops that record,
 * not the whole response.
 */
export function lenientList<T>(item: z.ZodType<T>) {
  return z.array(z.unknown()).transform((items) =>
    items.flatMap((raw) => {
      const r = item.safeParse(raw);
      return r.success ? [r.data] : [];
    }),
  );
}

export const RawPlayerSchema = z.object({
  id: z.number(),
  name: z.string(),
  first_name: z.string().nullish(),
  last_name: z.string().nullish(),
  nationality: z.string().nullish(),
  age: z.number().nullish(),
  role: z.string().nullish(),
  active: z.boolean().nullish(),
  image_url: z.string().nullish(),
});
export type RawPlayer = z.infer<typeof RawPlayerSchema>;

/** GET /teams/{id}: team + current roster. */
export const RawTeamProfileSchema = RawTeamSchema.extend({
  players: lenientList(RawPlayerSchema).default([]),
});
