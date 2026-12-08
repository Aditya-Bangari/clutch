import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { cacheLife } from "next/cache";
import { getTournamentMatches } from "@clutch/agent";
import {
  BRACKET,
  gradePicker,
  PGL_SINGAPORE_2026 as EVENT,
  type GradedPicker,
  type LiveMatch,
  type PickStatus,
} from "@clutch/engine";
import { AutoRefresh } from "@/components/auto-refresh";
import { Footer } from "@/components/footer";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: `${EVENT.name} · Founder vs Clutch` };

/**
 * One PandaScore request, shared by every visitor and tab for 30s: at most
 * ~120 requests/hour even if the page is open all day (free plan: 1,000/h).
 */
async function getMatches(): Promise<LiveMatch[] | null> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 3600 });
  try {
    return await getTournamentMatches(EVENT.tournamentId);
  } catch {
    return null;
  }
}

const utc = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

const ROUND_LABEL = { qf: "Quarterfinals", sf: "Semifinal", final: "Grand final" } as const;

const STATUS_STYLE: Record<PickStatus, string> = {
  correct: "border-emerald-400/50 bg-emerald-400/10 text-emerald-300",
  wrong: "border-rose-400/40 bg-rose-400/10 text-rose-300 line-through",
  live: "border-accent/60 bg-accent/10 text-accent",
  pending: "border-line text-muted",
};

const teamName = (id: string, matches: readonly LiveMatch[]) =>
  matches.flatMap((m) => m.teams).find((t) => t.id === id)?.name ??
  EVENT.teamOdds.find((t) => t.teamId === id)?.name ??
  id;

export default function MajorPage() {
  return (
    <main data-game="cs2" className="flex min-h-full flex-1 flex-col bg-bg text-fg">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pt-10 sm:pt-14">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Home
        </Link>
        <header className="mt-6">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted">Live test · Beat the AI</p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">{EVENT.name}</h1>
          <p className="mt-3 max-w-2xl text-muted">
            {EVENT.stage}: the founder&apos;s in-game Pick&apos;Em vs Clutch&apos;s engine. Both brackets were locked on{" "}
            {new Date(EVENT.lockedAt).toISOString().slice(0, 10)}, before the first quarterfinal, and are graded live.
          </p>
        </header>
        <Suspense fallback={<p className="mt-10 text-muted">Loading results…</p>}>
          <Results />
        </Suspense>
      </div>
      <Footer />
    </main>
  );
}

async function Results() {
  const live = await getMatches();
  const matches = live ?? [];
  const graded = EVENT.pickers.map((p) => gradePicker(p, matches));
  const byId = new Map(matches.map((m) => [m.id, m]));

  return (
    <>
      <div className="mt-6 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.25em] text-muted">
        <span>
          {live ? (
            <>
              <span className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-accent align-middle motion-reduce:animate-none" />
              Live · refreshes every 30s
              <AutoRefresh seconds={30} />
            </>
          ) : (
            "Live results unavailable — showing locked picks"
          )}
        </span>
        {/* PandaScore terms: attribution must read "Source: PandaScore" — never shorten */}
        <span>Source: PandaScore</span>
      </div>

      <section className="mt-3 grid gap-4 sm:grid-cols-2" aria-label="Scoreboard">
        {graded.map((g) => (
          <Scorecard key={g.id} g={g} leader={leaderOf(graded)} />
        ))}
      </section>

      <section className="mt-10" aria-label="Bracket">
        <h2 className="mb-4 font-mono text-xs uppercase tracking-[0.3em] text-muted">Bracket</h2>
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr_1fr] lg:items-center">
          <div className="grid gap-3">
            {BRACKET.quarters.map((id) => (
              <MatchCard key={id} id={id} match={byId.get(id)} graded={graded} matches={matches} />
            ))}
          </div>
          <div className="grid gap-3 lg:gap-24">
            {BRACKET.semis.map((id, i) => (
              <MatchCard
                key={id}
                id={id}
                match={semiFor(i, matches)}
                graded={graded}
                matches={matches}
                round="sf"
                feeds={BRACKET.semiFeeds[i]}
              />
            ))}
          </div>
          <div>
            <MatchCard id={BRACKET.final} match={byId.get(BRACKET.final)} graded={graded} matches={matches} round="final" />
          </div>
        </div>
      </section>

      <section className="mt-10 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="rounded-game border border-line bg-surface p-4">
          <h2 className="font-mono text-xs uppercase tracking-[0.3em] text-muted">Clutch&apos;s locked odds</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <tr>
                <th className="py-1 font-normal">Team</th>
                <th className="py-1 text-right font-normal">Semis</th>
                <th className="py-1 text-right font-normal">Final</th>
                <th className="py-1 text-right font-normal">Champion</th>
              </tr>
            </thead>
            <tbody>
              {EVENT.teamOdds.map((t) => {
                const out = isOut(t.teamId, matches);
                return (
                  <tr key={t.teamId} className={cn("border-t border-line", out && "text-muted line-through")}>
                    <td className="py-1.5">{t.name}</td>
                    {t.reach.map((p, i) => (
                      <td key={i} className="py-1.5 text-right font-mono tabular-nums">
                        {Math.round(p * 100)}%
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted">
            Elo over 15,009 CS2 series, 50,000 simulated brackets, Bo5 final. Win probability for free-to-play Pick&apos;Ems,
            not betting odds.
          </p>
        </div>
        <div className="rounded-game border border-line bg-surface p-4 text-sm">
          <h2 className="font-mono text-xs uppercase tracking-[0.3em] text-muted">Main stage replay</h2>
          <p className="mt-3 font-display text-3xl font-bold">
            {EVENT.mainStageReplay.correct}/{EVENT.mainStageReplay.of}
          </p>
          <p className="mt-1 text-muted">
            Clutch&apos;s Stage 3 picks using only data from before the stage: one short of the{" "}
            {EVENT.mainStageReplay.need} needed. It overrated regional grinders (Nemiga) and underrated G2, and that&apos;s
            the next fix.
          </p>
        </div>
      </section>
    </>
  );
}

function leaderOf(graded: GradedPicker[]): string | null {
  const [a, b] = graded;
  if (!a || !b || a.correct === b.correct) return null;
  return a.correct > b.correct ? a.id : b.id;
}

function Scorecard({ g, leader }: { g: GradedPicker; leader: string | null }) {
  return (
    <div className={cn("rounded-game border bg-surface p-4", leader === g.id ? "border-accent/60" : "border-line")}>
      <div className="flex items-baseline justify-between">
        <h3 className="font-display text-xl font-bold">{g.label}</h3>
        {leader === g.id && <span className="font-mono text-[10px] uppercase tracking-widest text-accent">Leading</span>}
      </div>
      <p className="mt-2 font-mono text-3xl tabular-nums">
        {g.correct}
        <span className="text-base text-muted">
          {" "}
          / {g.decided} decided · 7 picks
        </span>
      </p>
      <ul className="mt-3 grid gap-1 text-sm">
        {g.goals.map((goal) => (
          <li key={goal.round} className="flex items-center justify-between">
            <span className="text-muted">
              {goal.need} correct {ROUND_LABEL[goal.round].toLowerCase()}
            </span>
            <span
              className={cn(
                "font-mono text-xs",
                goal.met ? "text-emerald-300" : goal.dead ? "text-rose-300" : "text-muted",
              )}
            >
              {goal.met ? "✓ done" : goal.dead ? "✗ missed" : `${goal.correct}/${goal.need}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Semis aren't labelled by half in the API; find the one fed by these quarterfinals. */
function semiFor(i: number, matches: readonly LiveMatch[]): LiveMatch | undefined {
  const feeders = new Set(
    BRACKET.semiFeeds[i]!.flatMap((id) => matches.find((m) => m.id === id)?.teams.map((t) => t.id) ?? []),
  );
  const semis = matches.filter((m) => (BRACKET.semis as readonly string[]).includes(m.id));
  return semis.find((m) => m.teams.length > 0 && m.teams.every((t) => feeders.has(t.id)));
}

function isOut(teamId: string, matches: readonly LiveMatch[]): boolean {
  return matches.some(
    (m) => m.status === "finished" && m.winnerId && m.winnerId !== teamId && m.teams.some((t) => t.id === teamId),
  );
}

function MatchCard({
  id,
  match,
  graded,
  matches,
  round = "qf",
  feeds,
}: {
  id: string;
  match: LiveMatch | undefined;
  graded: GradedPicker[];
  matches: readonly LiveMatch[];
  round?: "qf" | "sf" | "final";
  feeds?: readonly string[];
}) {
  const odds = EVENT.quarterOdds[id];
  // Picks that belong in this box: by match for quarters/final, by half for semis
  const half = new Set(
    feeds?.flatMap((f) => [
      ...(matches.find((m) => m.id === f)?.teams.map((t) => t.id) ?? []),
      ...Object.keys(EVENT.quarterOdds[f] ?? {}),
    ]),
  );
  const picks = graded.map((g) => ({
    label: g.label,
    pick: g.picks.find((p) => p.round === round && (round === "sf" ? half.has(p.teamId) : p.matchIds.includes(id))),
  }));
  const teams = match?.teams.length ? match.teams : null;
  const title = round === "qf" ? match?.name.split(":")[0] || "Quarterfinal" : ROUND_LABEL[round];

  return (
    <article className="rounded-game border border-line bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-line px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-muted">
        <span>
          {title} · Bo{match?.bestOf ?? (round === "final" ? 5 : 3)}
        </span>
        <span className={cn(match?.status === "live" && "text-accent")}>
          {match?.status === "live"
            ? "● Live"
            : match?.status === "finished"
              ? "Final"
              : match?.startsAt
                ? `${utc.format(new Date(match.startsAt))} UTC`
                : "TBD"}
        </span>
      </header>
      <ul className="px-3 py-2">
        {teams ? (
          teams.map((t) => {
            const won = match?.status === "finished" && match.winnerId === t.id;
            const lost = match?.status === "finished" && match.winnerId !== t.id;
            return (
              <li key={t.id} className={cn("flex items-center gap-2 py-0.5", lost && "text-muted")}>
                <span className={cn("flex-1 truncate", won && "font-semibold")}>{t.name}</span>
                {odds?.[t.id] !== undefined && (
                  <span className="font-mono text-xs text-muted tabular-nums" title="Clutch's locked win probability">
                    {Math.round(odds[t.id]! * 100)}%
                  </span>
                )}
                <span className="w-5 text-right font-mono tabular-nums">
                  {match?.status === "upcoming" ? "" : t.score}
                </span>
              </li>
            );
          })
        ) : (
          <li className="py-0.5 text-muted">Teams TBD</li>
        )}
      </ul>
      <footer className="flex flex-wrap gap-1.5 border-t border-line px-3 py-2">
        {picks.map(({ label, pick }) =>
          pick ? (
            <span
              key={label}
              className={cn("rounded-full border px-2 py-0.5 text-[11px]", STATUS_STYLE[pick.status])}
              title={pick.status}
            >
              {label}: {teamName(pick.teamId, matches)}
            </span>
          ) : null,
        )}
      </footer>
    </article>
  );
}
