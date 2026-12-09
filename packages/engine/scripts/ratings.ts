/**
 * Freeze Clutch's CS2 ratings for the web app (team pages + rankings):
 * current rating, rank, weekly rating history and the pre-match win
 * probability Clutch gave every series in the last 12 months.
 *
 *   CLUTCH_HISTORY=cs2-history-24m.json pnpm --filter @clutch/engine ratings
 *
 * Holds only Clutch's own derived numbers plus team names — no raw
 * PandaScore payloads.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { byTime, EloModel } from "../src";
import { loadHistory } from "./lib/data";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const DAY = 86_400_000;
const WEEK = 7 * DAY;
const MIN_GAMES = 10; // teams with fewer rated series are left out
const RANK_ACTIVE_DAYS = 90; // ranked = played within this window …
const RANK_MIN_GAMES = 15; // … and has this many rated series

const data = loadHistory();
const asOf = Date.parse(data.to);
const elo = new EloModel();
const trail = new Map<string, [number, number][]>(); // team → [ms, rating] after each series
const probs: Record<string, [number, number]> = {}; // match id → [team A numeric id, P(A wins)]
const yearAgo = asOf - 365 * DAY;

for (const m of byTime(data.matches)) {
  if (m.winnerId === null || m.teamAId === m.teamBId) continue;
  const ms = Date.parse(m.startsAt);
  if (ms >= yearAgo) {
    const p = elo.predict(m.teamAId, m.teamBId, m.startsAt, m.tier).pA;
    probs[m.id.replace("ps-", "")] = [Number(m.teamAId.replace("ps-", "")), Math.round(p * 1000) / 1000];
  }
  elo.update(m);
  for (const id of [m.teamAId, m.teamBId]) {
    const t = trail.get(id) ?? [];
    t.push([ms, elo.get(id)!.rating]);
    trail.set(id, t);
  }
}

const kept = elo.ratings().filter((r) => r.games >= MIN_GAMES);
const keptIds = new Set(kept.map((r) => r.teamId));
const ranked = kept.filter((r) => r.games >= RANK_MIN_GAMES && asOf - Date.parse(r.lastPlayed) <= RANK_ACTIVE_DAYS * DAY);
const rank = new Map(ranked.map((r, i) => [r.teamId, i + 1]));

// Weekly samples over the last 52 weeks (from the team's first series)
const weeks = Array.from({ length: 53 }, (_, i) => asOf - (52 - i) * WEEK);
const teams = Object.fromEntries(
  kept.map((r) => {
    const t = trail.get(r.teamId)!;
    const history: [number, number][] = [];
    let j = 0;
    let last: number | null = null;
    for (const w of weeks) {
      while (j < t.length && t[j]![0] <= w) last = t[j++]![1];
      if (last !== null) history.push([Math.round(w / DAY), Math.round(last)]);
    }
    return [
      r.teamId,
      { name: data.teams[r.teamId] ?? r.teamId, rating: Math.round(r.rating), games: r.games, lastPlayed: r.lastPlayed, rank: rank.get(r.teamId) ?? null, history },
    ];
  }),
);

// Only keep probabilities for series involving a kept team
for (const [id, [a]] of Object.entries(probs)) {
  const m = data.matches.find((x) => x.id === `ps-${id}`);
  if (!m || (!keptIds.has(`ps-${a}`) && !keptIds.has(m.teamBId))) delete probs[id];
}

const out = resolve(ROOT, "apps/web/data/ratings/cs2.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  JSON.stringify({
    generatedAt: new Date().toISOString(),
    asOf: data.to,
    model: "Plain Elo on 24 months of CS2 series (Source: PandaScore)",
    teams,
    probs,
  }) + "\n",
);
console.log(`Wrote ${out}: ${kept.length} teams, ${ranked.length} ranked, ${Object.keys(probs).length} match probabilities`);
console.log(ranked.slice(0, 10).map((r, i) => `${i + 1}. ${data.teams[r.teamId]} ${Math.round(r.rating)}`).join("\n"));
