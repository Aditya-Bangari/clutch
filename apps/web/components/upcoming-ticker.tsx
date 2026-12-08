import { createDataSource, runGetUpcomingMatches, type UpcomingMatchesResult } from "@clutch/agent";
import { cacheLife } from "next/cache";
import { Marquee } from "@/components/ui/marquee";

/**
 * Cached for a few minutes on the server: one PandaScore request serves
 * every visitor (free plan: 1,000 requests/hour).
 */
async function getTickerMatches(): Promise<UpcomingMatchesResult | null> {
  "use cache";
  cacheLife("minutes");
  try {
    return await runGetUpcomingMatches(createDataSource(), { game: "cs2", days: 3, limit: 14 });
  } catch {
    return null; // the ticker is decoration — never break the homepage over it
  }
}

const time = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** Live strip of upcoming CS2 matches (real data when PandaScore is configured). */
export async function UpcomingTicker() {
  const data = await getTickerMatches();
  if (!data || data.matches.length === 0) return null;

  return (
    <section data-game="cs2" aria-label="Upcoming CS2 matches" className="border-y border-line bg-surface/40">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 pt-2 font-mono text-[10px] uppercase tracking-[0.25em] text-muted">
        <span>
          <span className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-accent align-middle motion-reduce:animate-none" />
          Upcoming · CS2 · UTC
        </span>
        <span>{data.isSampleData ? "Sample data" : "Source: PandaScore"}</span>
      </div>
      <Marquee
        pauseOnHover
        repeat={2}
        className="[--duration:70s] [--gap:2.5rem] mask-[linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)] py-2"
      >
        {data.matches.map((m) => (
          <div key={m.id} className="flex shrink-0 items-center gap-3 whitespace-nowrap text-sm">
            <span className="font-mono text-xs text-accent">{time.format(new Date(m.startsAt))}</span>
            <span className="font-semibold text-fg">{m.teamA.name}</span>
            <span className="font-mono text-xs text-muted">vs</span>
            <span className="font-semibold text-fg">{m.teamB.name}</span>
            <span className="text-xs text-muted">
              Bo{m.bestOf} · {m.tournament.name.split(" — ")[0]}
            </span>
          </div>
        ))}
      </Marquee>
    </section>
  );
}
