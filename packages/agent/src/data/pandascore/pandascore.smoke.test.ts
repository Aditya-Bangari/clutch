import { describe, expect, it } from "vitest";
import { runGetTeamResults } from "../../tools/get-team-results";
import { runGetUpcomingMatches } from "../../tools/get-upcoming-matches";
import { PandaScoreClient } from "./client";
import { PandaScoreDataSource } from "./source";

/**
 * Hits the REAL PandaScore API. Skipped in normal test runs.
 * Run with:  pnpm --filter @clutch/agent smoke:pandascore
 * Reads PANDASCORE_TOKEN from apps/web/.env.local. Uses ~3 requests.
 */
const MODE = (import.meta as unknown as { env: { MODE: string } }).env.MODE;
if (MODE === "smoke") {
  try {
    process.loadEnvFile("../../apps/web/.env.local");
  } catch {
    // no env file — the test below reports the missing token
  }
}

describe.skipIf(MODE !== "smoke")("PandaScore live smoke", () => {
  it("returns real CS2 schedule and results with winner + score", { timeout: 30_000 }, async () => {
    const token = process.env.PANDASCORE_TOKEN?.trim();
    expect(token, "Set PANDASCORE_TOKEN in apps/web/.env.local").toBeTruthy();
    const source = new PandaScoreDataSource(new PandaScoreClient({ token: token! }));

    const upcoming = await runGetUpcomingMatches(source, { days: 14, limit: 5 });
    console.log(`\nUpcoming (${upcoming.matches.length}):`);
    for (const m of upcoming.matches) {
      console.log(`  ${m.startsAt}  ${m.teamA.name} vs ${m.teamB.name}  (Bo${m.bestOf}, ${m.tournament.name}, tier ${m.tournament.tier})`);
    }

    const team = upcoming.matches[0]?.teamA.name ?? "Vitality";
    const form = await runGetTeamResults(source, { team, limit: 5 });
    console.log(`\n${form.team?.name} last ${form.results.length}: ${form.record.wins}W-${form.record.losses}L-${form.record.draws}D`);
    for (const r of form.results) {
      console.log(`  ${r.playedAt}  ${r.result.toUpperCase()} ${r.score ? `${r.score.team}-${r.score.opponent}` : "(no score)"} vs ${r.opponent.name}`);
    }

    // Phase 0 question: do past matches on the free plan include winner and score?
    expect(form.results.length).toBeGreaterThan(0);
    const withScore = form.results.filter((r) => r.score !== null).length;
    const decided = form.results.filter((r) => r.result !== "draw").length;
    console.log(`\nPhase 0 check: ${withScore}/${form.results.length} have scores, ${decided}/${form.results.length} have a winner.\nSource: PandaScore`);
    expect(withScore).toBeGreaterThan(0);
    expect(decided).toBeGreaterThan(0);
  });
});
