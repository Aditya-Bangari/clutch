/**
 * Download finished CS2 matches from PandaScore for the Elo engine.
 *
 *   pnpm --filter @clutch/agent fetch:history [months=12] [file=cs2-history.json]
 *
 * Writes .cache/pandascore/cs2-history.json at the repo root (git-ignored:
 * PandaScore data is display-only and must not be redistributed).
 * Cost: ~1 request per 100 matches; throttled for the free plan's
 * 60 req/min burst limit.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PandaScoreClient, PandaScoreError } from "../src/data/pandascore/client";
import { isCs2, mapMatch, mapTeam, mapTournament } from "../src/data/pandascore/mapper";
import { lenientList, RawMatchSchema } from "../src/data/pandascore/raw";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
try {
  process.loadEnvFile(resolve(ROOT, "apps/web/.env.local"));
} catch {
  // fall through to the check below
}
const token = process.env.PANDASCORE_TOKEN?.trim();
if (!token) {
  console.error("Set PANDASCORE_TOKEN in apps/web/.env.local");
  process.exit(1);
}

const months = Number(process.argv[2] ?? 12);
const to = new Date();
const from = new Date(to.getTime() - months * 30 * 86_400_000);
const client = new PandaScoreClient({ token });
const MatchList = lenientList(RawMatchSchema);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type HistoryMatch = ReturnType<typeof mapMatch> & { tier: string };
const matches = new Map<string, NonNullable<HistoryMatch>>();
const teams: Record<string, string> = {};
const tournaments: Record<string, string> = {};

for (let page = 1; ; page++) {
  let raw;
  try {
    raw = await client.get(
      "/csgo/matches/past",
      {
        "filter[status]": "finished",
        "range[begin_at]": `${from.toISOString()},${to.toISOString()}`,
        sort: "begin_at,id", // stable order so pages don't shift
        per_page: 100,
        page,
      },
      MatchList,
      0,
    );
  } catch (e) {
    if (e instanceof PandaScoreError && e.status === 429) {
      const wait = (e.retryAfterSeconds ?? 30) + 1;
      console.log(`rate limited — waiting ${wait}s`);
      await sleep(wait * 1000);
      page--;
      continue;
    }
    throw e;
  }

  for (const m of raw) {
    if (!isCs2(m)) continue;
    const match = mapMatch(m);
    if (!match || match.status !== "finished") continue;
    const t = mapTournament(m.tournament, m.league, m.serie);
    matches.set(match.id, { ...match, tier: t.tier });
    tournaments[t.id] = t.name;
    for (const o of m.opponents) if (o.type === "Team") teams[`ps-${o.opponent.id}`] = mapTeam(o.opponent).name;
  }
  process.stdout.write(`\rpage ${page}: ${matches.size} matches`);
  if (raw.length < 100) break;
  await sleep(1100); // free plan burst limit: 60/min
}

const out = resolve(ROOT, ".cache/pandascore", process.argv[3] ?? "cs2-history.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  JSON.stringify({
    source: "pandascore",
    fetchedAt: to.toISOString(),
    from: from.toISOString(),
    to: to.toISOString(),
    matches: [...matches.values()],
    teams,
    tournaments,
  }),
);
console.log(`\nWrote ${matches.size} matches, ${Object.keys(teams).length} teams → ${out}`);
