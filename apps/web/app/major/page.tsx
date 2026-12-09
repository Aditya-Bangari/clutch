import type { Metadata } from "next";
import { CountUp } from "@/components/count-up";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { cacheLife } from "next/cache";
import { getTournamentMatches } from "@clutch/agent";
import { BRACKET, gradePicker, PGL_SINGAPORE_2026 as EVENT, type LiveMatch, type LiveTeam } from "@clutch/engine";
import { AutoRefresh } from "@/components/auto-refresh";
import { Footer } from "@/components/footer";
import { Bracket, Goals, LockedBadge, type BracketData } from "@/components/major/bracket";
import { PickerTabs } from "@/components/major/picker-tabs";
import { teamHref } from "@/lib/links";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: `${EVENT.name} · Founder vs Clutch` };

/**
 * At most ONE PandaScore request per hour, shared by every visitor and tab
 * ("hours" profile: refetched in the background once the hour is up).
 */
async function getMatches(): Promise<{ matches: LiveMatch[]; fetchedAt: string } | null> {
  "use cache";
  cacheLife("hours");
  try {
    const matches = await getTournamentMatches(EVENT.tournamentId);
    return matches ? { matches, fetchedAt: new Date().toISOString() } : null;
  } catch {
    return null;
  }
}

const utcTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export default function MajorPage() {
  return (
    <main data-game="cs2" className="hud-bg flex min-h-full flex-1 flex-col text-fg">
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 pt-10 sm:pt-14">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Home
        </Link>
        <header className="mt-6">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted">Pick&apos;Em challenge · Beat the AI</p>
          <h1 className="mt-2 font-title text-4xl font-bold tracking-tight sm:text-5xl">{EVENT.name}</h1>
          <p className="mt-3 max-w-2xl text-muted">
            {EVENT.stage}: the founder&apos;s in-game picks vs Clutch&apos;s engine, both locked before the first
            quarterfinal.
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
  const matches = live?.matches ?? [];
  const byId = new Map(matches.map((m) => [m.id, m]));
  const graded = EVENT.pickers.map((p) => gradePicker(p, matches));
  const allTeams = matches.flatMap((m) => m.teams);

  const teamName = (id: string) =>
    allTeams.find((t) => t.id === id)?.name ?? EVENT.teamOdds.find((t) => t.teamId === id)?.name ?? id;
  const teamCountry = (id: string): string | null =>
    allTeams.find((t) => t.id === id)?.country ?? EVENT.teamOdds.find((t) => t.teamId === id)?.country ?? null;

  // Semis aren't labelled by half in the API: find the one fed by these quarterfinals
  const semiFor = (i: number) => {
    const feeders = new Set(BRACKET.semiFeeds[i]!.flatMap((id) => byId.get(id)?.teams.map((t) => t.id) ?? []));
    return matches.find(
      (m) => (BRACKET.semis as readonly string[]).includes(m.id) && m.teams.length > 0 && m.teams.every((t) => feeders.has(t.id)),
    );
  };

  const data: BracketData = {
    quarters: BRACKET.quarters.map((id) => {
      const odds = EVENT.quarterOdds[id];
      const fallbackTeams: LiveTeam[] = Object.keys(odds ?? {}).map((tid) => ({
        id: tid,
        name: teamName(tid),
        acronym: teamName(tid).slice(0, 4).toUpperCase(),
        country: teamCountry(tid),
        score: 0,
      }));
      return { id, match: byId.get(id), odds, fallbackTeams };
    }),
    semis: [semiFor(0), semiFor(1)],
    final: byId.get(BRACKET.final),
    teamName,
    teamCountry,
  };

  const [clutch, founder] = graded;
  const lead = clutch && founder && clutch.correct !== founder.correct ? (clutch.correct > founder.correct ? clutch : founder) : null;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-muted">
        <span>
          {live ? `Results updated hourly · last ${utcTime.format(new Date(live.fetchedAt))} UTC` : "Live results unavailable — showing locked picks"}
          <AutoRefresh seconds={300} />
        </span>
        {/* PandaScore terms: attribution must read "Source: PandaScore" — never shorten */}
        <span>Source: PandaScore</span>
      </div>

      {/* Head to head */}
      <div className="hud mt-3 flex items-center justify-center gap-6 border border-line bg-surface py-4">
        {[clutch!, founder!].map((g, i) => (
          <div key={g.id} className={cn("flex items-center gap-3", i === 1 && "flex-row-reverse")}>
            <span className={cn("font-display text-lg font-bold", lead?.id === g.id ? "text-primary" : "text-fg")}>
              {g.label}
            </span>
            <span className="font-stat text-4xl font-bold tabular-nums"><CountUp value={g.correct} duration={900} /></span>
          </div>
        )).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, <span key="dash" className="text-2xl text-muted">–</span>, el] : [el]), [])}
      </div>

      <section className="mt-6" aria-label="Pick'Em brackets">
        <PickerTabs
          tabs={graded.map((g) => ({
            id: g.id,
            label: `${g.label}'s picks`,
            panel: (
              <div className="mt-4 grid gap-6 min-[1300px]:grid-cols-[16rem_1fr]">
                <Goals picker={g} />
                <div className="hud min-w-0 border border-line bg-surface/40 p-4">
                  <Bracket picker={g} data={data} />
                  <div className="mt-2 flex justify-end">
                    <LockedBadge date="Dec 8" />
                  </div>
                </div>
              </div>
            ),
          }))}
        />
      </section>

      <section className="mt-10 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="hud border border-line bg-surface p-4">
          <h2 className="hud-label">Clutch&apos;s locked win probabilities</h2>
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
                const out = matches.some(
                  (m) => m.status === "finished" && m.winnerId && m.winnerId !== t.teamId && m.teams.some((x) => x.id === t.teamId),
                );
                return (
                  <tr key={t.teamId} className={cn("border-t border-line", out && "text-muted line-through")}>
                    <td className="py-1.5">
                      <Link href={teamHref(t.teamId)} className="hover:text-primary">
                        {t.name}
                      </Link>
                    </td>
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
        <div className="hud border border-line bg-surface p-4 text-sm">
          <h2 className="hud-label">Main stage replay</h2>
          <p className="mt-3 font-stat text-3xl font-bold tabular-nums">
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
