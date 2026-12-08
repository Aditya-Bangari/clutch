import { PandaScoreClient } from "./pandascore/client";
import { PandaScoreDataSource } from "./pandascore/source";
import { SeedDataSource } from "./seed-source";
import type { EsportsDataSource } from "./source";

/**
 * Real data when PANDASCORE_TOKEN is set, fictional seed data otherwise —
 * so the app always runs, and tool results say which one they came from.
 */
export function createDataSource(
  env: Record<string, string | undefined> = process.env,
): EsportsDataSource {
  const token = env.PANDASCORE_TOKEN?.trim();
  return token ? new PandaScoreDataSource(new PandaScoreClient({ token })) : new SeedDataSource();
}
