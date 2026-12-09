import type { RatingsSnapshot, SwissEventSnapshot } from "@clutch/engine";

/**
 * Clutch's own derived data, handed to the agent by the host app (the web
 * app loads the JSON snapshots). Keeping it injected means the agent package
 * never reads files and tests can pass tiny fixtures.
 */
export interface ClutchKnowledge {
  /** Elo ratings snapshot: rankings, win probabilities, past pre-match predictions. */
  ratings: RatingsSnapshot;
  /** The Swiss stage the Pick'Em builder runs on. */
  pickem: SwissEventSnapshot;
  /** Where to read PANDASCORE_TOKEN for live team profiles (defaults to process.env). */
  env?: Record<string, string | undefined>;
}

/** Rounded percentage for tool outputs: the model quotes these, never computes them. */
export const pct = (p: number) => Math.round(p * 1000) / 10;
