import { createDataSource, runGetUpcomingMatches, type UpcomingMatchesResult } from "@clutch/agent";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { Marquee } from "@/components/ui/marquee";
import { teamHref } from "@/lib/links";

/**
 * Cached for an hour on the server: one PandaScore request per hour serves
 * every visitor (free plan: 1,000 requests/hour).
 */
async function getTickerMatches(): Promise<UpcomingMatchesResult | null> {
  "use cache";
  cacheLife("hours"); // ≤1 PandaScore request per hour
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
    <section
      data-game="cs2"
      aria-label="Upcoming CS2 matches"
      className="hud overflow-hidden border border-line bg-surface/60 backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.25em] text-muted">
        <span className="whitespace-nowrap">
          <span className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary align-middle motion-reduce:animate-none" />
          Upcoming<span className="hidden sm:inline"> · CS2 · UTC</span>
        </span>
        {/* PandaScore terms: attribution must read "Source: PandaScore" — never shorten */}
        <span className="whitespace-nowrap">{data.isSampleData ? "Sample data" : "Source: PandaScore"}</span>
      </div>
      <Marquee
        pauseOnHover
        repeat={2}
        className="[--duration:70s] [--gap:0rem] mask-[linear-gradient(to_right,transparent,#000_6%,#000_94%,transparent)] py-2.5"
      >
        {data.matches.map((m) => (
          // Each item carries its own trailing divider, so the seam where the
          // marquee loops gets one too.
          <div key={m.id} className="flex shrink-0 items-center gap-3 whitespace-nowrap text-sm">
            <span className="font-mono text-xs text-primary">{time.format(new Date(m.startsAt))}</span>
            <TeamName id={m.teamA.id} name={m.teamA.name} />
            <span className="font-mono text-xs text-muted">vs</span>
            <TeamName id={m.teamB.id} name={m.teamB.name} />
            <span className="text-xs text-muted">
              Bo{m.bestOf} · {m.tournament.name.split(" — ")[0]}
            </span>
            <span aria-hidden className="mx-5 h-4 w-px bg-line" />
          </div>
        ))}
      </Marquee>
    </section>
  );
}

/** Real (PandaScore) teams link to their page; sample-data teams don't have one. */
function TeamName({ id, name }: { id: string; name: string }) {
  return id.startsWith("ps-") ? (
    <Link href={teamHref(id)} className="font-semibold text-fg hover:text-primary">
      {name}
    </Link>
  ) : (
    <span className="font-semibold text-fg">{name}</span>
  );
}
