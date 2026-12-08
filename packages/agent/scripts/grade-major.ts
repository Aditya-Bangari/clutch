/**
 * Grade the locked PGL Major playoff picks against live results.
 *
 *   pnpm --filter @clutch/agent grade:major
 *
 * One PandaScore request. Last line of output is a one-line summary (used by
 * scripts/grade-major.ps1 for the Windows notification).
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gradePicker, PGL_SINGAPORE_2026 as EVENT } from "@clutch/engine";
import { getTournamentMatches } from "../src/data/pandascore/tournament";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
try {
  process.loadEnvFile(resolve(ROOT, "apps/web/.env.local"));
} catch {
  // checked below
}

const matches = await getTournamentMatches(EVENT.tournamentId);
if (!matches) {
  console.error("Set PANDASCORE_TOKEN in apps/web/.env.local");
  process.exit(1);
}
const name = (id: string) => matches.flatMap((m) => m.teams).find((t) => t.id === id)?.name ?? id;
const ICON = { correct: "✅", wrong: "❌", live: "🔴", pending: "⏳" } as const;

console.log(`${EVENT.name} — ${EVENT.stage} (Source: PandaScore)\n`);
for (const m of matches.filter((x) => x.status !== "upcoming" || x.teams.length)) {
  const score = m.teams.map((t) => `${t.name} ${m.status === "upcoming" ? "" : t.score}`.trim()).join(" – ");
  console.log(`  ${m.name.split(":")[0]!.padEnd(18)} ${m.status.padEnd(9)} ${score}`);
}

const graded = EVENT.pickers.map((p) => gradePicker(p, matches));
for (const g of graded) {
  console.log(`\n${g.label}: ${g.correct}/${g.decided} decided`);
  for (const p of g.picks) console.log(`  ${ICON[p.status]} ${p.round.padEnd(5)} ${name(p.teamId)}`);
  console.log(`  goals: ${g.goals.map((x) => `${x.round} ${x.met ? "✓" : x.dead ? "✗" : `${x.correct}/${x.need}`}`).join(" · ")}`);
}
console.log(`\nSUMMARY ${graded.map((g) => `${g.label} ${g.correct}/${g.decided}`).join(" vs ")}`);
