import { z } from "zod";

/**
 * Single source of truth for Clutch's domain. Tools, UI components and
 * (later) the mobile app all derive their types from these schemas.
 * Every entity carries `game` so Dota 2 / Valorant are data additions,
 * not rewrites.
 */

export const GameSchema = z.enum(["cs2", "dota2", "valorant"]);
export type Game = z.infer<typeof GameSchema>;

export const TeamSchema = z.object({
  id: z.string(),
  game: GameSchema,
  name: z.string(),
  acronym: z.string(),
  region: z.string(),
});
export type Team = z.infer<typeof TeamSchema>;

export const PlayerSchema = z.object({
  id: z.string(),
  game: GameSchema,
  nickname: z.string(),
  teamId: z.string().nullable(),
  role: z.string().optional(),
});
export type Player = z.infer<typeof PlayerSchema>;

export const TournamentSchema = z.object({
  id: z.string(),
  game: GameSchema,
  name: z.string(),
  /** PandaScore's ranking: s > a > b > c > d > unranked. */
  tier: z.enum(["s", "a", "b", "c", "d", "unranked"]),
  /** e.g. "swiss", "groups", "playoffs" — drives the pick'em builder later. */
  stage: z.string(),
  lan: z.boolean(),
});
export type Tournament = z.infer<typeof TournamentSchema>;

export const MatchStatusSchema = z.enum(["upcoming", "live", "finished", "canceled"]);
export type MatchStatus = z.infer<typeof MatchStatusSchema>;

export const MatchSchema = z.object({
  id: z.string(),
  game: GameSchema,
  tournamentId: z.string(),
  teamAId: z.string(),
  teamBId: z.string(),
  /** ISO 8601 */
  startsAt: z.string(),
  bestOf: z.number().int().positive(),
  status: MatchStatusSchema,
  winnerId: z.string().nullable(),
  /** Maps won, e.g. 2–1. Null until finished. */
  score: z.object({ a: z.number().int(), b: z.number().int() }).nullable(),
});
export type Match = z.infer<typeof MatchSchema>;

/** Where data came from — shown in the UI (attribution) and to the model. */
export const DataSourceIdSchema = z.enum(["seed", "pandascore", "opendota"]);
export type DataSourceId = z.infer<typeof DataSourceIdSchema>;
