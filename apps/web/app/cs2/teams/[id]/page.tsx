import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, Lock, Trophy, UserRound } from "lucide-react";
import { cacheLife } from "next/cache";
import { getTeamProfile, type TeamProfile } from "@clutch/agent";
import { summariseTeam, winRate, type TeamMatch, type TeamRef, type WL } from "@clutch/engine";
import { CountUp } from "@/components/count-up";
import { Flag } from "@/components/flag";
import { Footer } from "@/components/footer";
import { RatingChart } from "@/components/team/rating-chart";
import { TeamLogo } from "@/components/team/team-logo";
import { getRated, pastWinProb, RATINGS_AS_OF, teamHref, topIds, winProb } from "@/lib/ratings";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/cs2/teams/[id]">): Promise<Metadata> {
  const { id } = await params;
  const name = getRated(`ps-${id}`)?.name;
  return { title: name ? `${name} · CS2 team · Clutch` : "CS2 team · Clutch" };
}

/** ≤4 PandaScore requests per team per hour, shared by every visitor. */
async function loadTeam(id: number): Promise<TeamProfile | null> {
  "use cache";
  cacheLife("hours");
  try {
    return await getTeamProfile(id);
  } catch {
    return null;
  }
}

export default function TeamPage({ params }: PageProps<"/cs2/teams/[id]">) {
  return (
    <main data-game="cs2" className="hud-bg flex min-h-full flex-1 flex-col text-fg">
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 sm:pt-14">
        <Link href="/cs2" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="h-4 w-4" aria-hidden /> CS2 rankings
        </Link>
        <Suspense fallback={<p className="mt-10 font-mono text-xs uppercase tracking-widest text-muted">Loading team…</p>}>
          <TeamView params={params} />
        </Suspense>
      </div>
      <Footer note={<>Last 12 months of series, updated hourly. Clutch rating as of {day.format(new Date(RATINGS_AS_OF))}. Source: PandaScore</>} />
    </main>
  );
}

const pct = (p: number | null) => (p === null ? "—" : `${Math.round(p * 100)}%`);
const rec = (r: WL) => `${r.w}–${r.l}`;
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dayTime = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const TIER_LABEL = { s: "S-tier", a: "A-tier", b: "B-tier", lower: "C-tier and below" } as const;
const i = (n: number) => ({ "--i": n }) as CSSProperties;

async function TeamView({ params }: { params: PageProps<"/cs2/teams/[id]">["params"] }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const profile = await loadTeam(Number(id));
  if (!profile) notFound();

  const { team } = profile;
  const rated = getRated(team.id);
  const past: TeamMatch[] = profile.past.map((m) => ({ ...m, pWin: pastWinProb(m.id, team.id) }));
  const s = summariseTeam(past, { top: topIds(10) });
  const done = past.filter((m) => m.won !== null);

  return (
    <>
      {/* Header */}
      <header className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="hud grid h-16 w-16 shrink-0 place-items-center border border-line bg-surface p-2 sm:h-24 sm:w-24 sm:p-3" style={i(0)}>
          <TeamLogo src={team.logo} name={team.name} size={64} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted sm:text-xs sm:tracking-[0.3em]">Team profile · CS2</p>
          <h1 className="mt-1 font-title text-[clamp(1.375rem,7vw,1.875rem)] font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-5xl">
            {team.name}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
            <Flag code={team.country} />
            {team.country ? new Intl.DisplayNames(["en"], { type: "region" }).of(team.country) : "International"}
            {s.streak && s.streak.n >= 2 && (
              <span className={cn("font-mono text-xs sm:ml-2", s.streak.kind === "W" ? "text-win" : "text-loss")}>
                {s.streak.n} {s.streak.kind === "W" ? "wins" : "losses"} in a row
              </span>
            )}
          </p>
        </div>
        {rated && (
          <div className="flex w-full gap-8 border-t border-line pt-3 sm:w-auto sm:self-end sm:border-0 sm:pt-0 sm:text-right">
            <div>
              <p className="hud-label sm:justify-end">Clutch rank</p>
              <p className="font-stat text-3xl font-bold tabular-nums text-primary sm:text-4xl">
                {rated.rank ? (
                  <>
                    #<CountUp value={rated.rank} />
                  </>
                ) : (
                  "—"
                )}
              </p>
            </div>
            <div>
              <p className="hud-label sm:justify-end">Rating</p>
              <p className="font-stat text-3xl font-bold tabular-nums sm:text-4xl">
                <CountUp value={rated.rating} duration={900} />
              </p>
            </div>
          </div>
        )}
      </header>

      {/* Form */}
      {s.form.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="hud-label">Last {s.form.length}</span>
          <ol className="flex flex-wrap gap-1" aria-label="Recent form, newest first">
            {s.form.map((f, k) => (
              <li
                key={k}
                style={i(k)}
                className={cn(
                  "hud-pop grid h-6 w-6 place-items-center sm:h-7 sm:w-7 rounded-game font-stat text-xs font-bold",
                  f === "W" ? "bg-win/15 text-win ring-1 ring-win/40" : "bg-loss/15 text-loss ring-1 ring-loss/40",
                )}
              >
                {f}
              </li>
            ))}
          </ol>
          <span className="hidden text-xs text-muted sm:inline">newest first</span>
        </div>
      )}

      {/* Headline numbers */}
      <section aria-label="Last 12 months" className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile n={0} label="Series" value={rec(s.series)} note={`${pct(winRate(s.series))} won`} />
        <Tile n={1} label="Maps" value={rec(s.maps)} note={`${pct(winRate(s.maps))} won`} />
        <Tile n={2} label="Vs Clutch top 10" value={rec(s.vsTop)} note={`${pct(winRate(s.vsTop))} won`} />
        <Tile n={3} label="Deciders" value={rec(s.deciders)} note="series that went the distance" />
        <Tile
          n={4}
          label="Upsets"
          value={rec(s.upsets.underdog)}
          note="as Clutch's underdog"
          accent={s.upsets.underdog.w > 0}
          className="col-span-2 md:col-span-1"
        />
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {rated && (
            <Panel n={1} title="Clutch rating, last 12 months">
              <RatingChart history={rated.history} />
            </Panel>
          )}

          <Panel n={2} title="Recent series" flush>
            <ul>
              <li className="flex justify-end gap-3 px-4 py-1.5 font-mono text-[10px] uppercase tracking-widest text-muted">
                <span className="hidden w-24 text-right sm:block">Clutch win %</span>
                <span className="w-12 text-right">Score</span>
              </li>
              {done.slice(0, 15).map((m) => (
                <MatchRow key={m.id} m={m} />
              ))}
              {done.length === 0 && <li className="px-4 py-3 text-sm text-muted">No series in the last 12 months.</li>}
            </ul>
          </Panel>

          <Panel n={3} title="Events" flush>
            <table className="w-full text-sm">
              <thead className="font-mono text-[10px] uppercase tracking-widest text-muted">
                <tr className="text-left">
                  <th className="px-4 py-2 font-normal">Event</th>
                  <th className="hidden px-2 py-2 font-normal sm:table-cell">Tier</th>
                  <th className="px-2 py-2 text-right font-normal">Series</th>
                  <th className="px-4 py-2 text-right font-normal">Result</th>
                </tr>
              </thead>
              <tbody>
                {s.events.slice(0, 14).map((e) => (
                  <tr key={e.event.id} className="border-t border-line">
                    <td className="w-full max-w-0 px-4 py-2">
                      <span className="line-clamp-2 sm:line-clamp-1">{e.event.name}</span>
                      <span className="font-mono text-[10px] text-muted">{day.format(new Date(e.lastPlayed))}</span>
                    </td>
                    <td className="hidden px-2 py-2 font-mono text-xs uppercase text-muted sm:table-cell">{e.tier === "unranked" ? "—" : e.tier}</td>
                    <td className="px-2 py-2 text-right font-mono text-xs tabular-nums">{rec(e.record)}</td>
                    <td className="px-4 py-2 text-right">
                      <Placement text={e.placement} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <Panel n={1} title="Roster">
            <p className="-mt-1 mb-3 text-[11px] text-muted">As listed by PandaScore. May include coaches.</p>
            {team.players.length ? (
              <ul className="grid gap-2">
                {team.players.map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-game border border-line bg-surface-2">
                      {p.photo ? (
                        <Image src={p.photo} alt="" fill sizes="88px" className="object-cover object-top" />
                      ) : (
                        <UserRound className="absolute inset-0 m-auto h-5 w-5 text-muted" aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display font-bold">{p.nickname}</span>
                      <span className="block truncate text-xs text-muted">{p.realName}</span>
                    </span>
                    <span className="flex items-center gap-2 font-mono text-[11px] text-muted">
                      {p.age && `${p.age}y`}
                      <Flag code={p.country} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No roster listed.</p>
            )}
          </Panel>

          <Panel n={2} title="Upcoming">
            {profile.upcoming.length ? (
              <ul className="grid gap-3">
                {profile.upcoming.slice(0, 5).map((u) => {
                  const p = u.opponent ? winProb(team.id, u.opponent.id) : null;
                  return (
                    <li key={u.id} className="min-w-0 text-sm">
                      <span className="font-mono text-[11px] text-primary">{u.startsAt ? `${dayTime.format(new Date(u.startsAt))} UTC` : "TBD"}</span>
                      <span className="mt-0.5 flex items-center gap-2">
                        vs {u.opponent ? <TeamLink t={u.opponent} /> : "TBD"}
                        <span className="ml-auto font-stat font-bold tabular-nums">{pct(p)}</span>
                      </span>
                      <span className="block truncate text-xs text-muted">
                        Bo{u.bestOf} · {u.event}
                        {u.stage && ` · ${u.stage}`}
                      </span>
                    </li>
                  );
                })}
                <li className="text-[11px] text-muted">% = Clutch win probability for {team.acronym}.</li>
              </ul>
            ) : (
              <p className="text-sm text-muted">No series scheduled.</p>
            )}
          </Panel>

          <Panel n={3} title="Records">
            <dl className="grid gap-2 text-sm">
              {s.byTier.map((t) => (
                <Row key={t.tier} label={TIER_LABEL[t.tier]} value={rec(t.record)} note={pct(winRate(t.record))} />
              ))}
              <div className="my-1 border-t border-line" />
              {s.byFormat.map((f) => (
                <Row key={f.bestOf} label={`Best of ${f.bestOf}`} value={rec(f.record)} note={pct(winRate(f.record))} />
              ))}
              <div className="my-1 border-t border-line" />
              <Row label="Sweeps won–lost (2-0)" value={`${s.sweeps.for}–${s.sweeps.against}`} />
              <Row label="As favourite" value={rec(s.upsets.favourite)} note={pct(winRate(s.upsets.favourite))} />
              <Row label="Avg map length" value={s.avgMapMinutes ? `${Math.round(s.avgMapMinutes)} min` : "—"} />
            </dl>
            {s.upsets.biggest && (
              <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
                <span className="text-accent">Biggest upset:</span> beat {s.upsets.biggest.opponent.name}{" "}
                {s.upsets.biggest.scoreFor}–{s.upsets.biggest.scoreAgainst} with a {pct(s.upsets.biggest.pWin)} win
                probability ({day.format(new Date(s.upsets.biggest.startsAt))}).
              </p>
            )}
          </Panel>

          <Panel n={4} title="Head to head" flush>
            <ul>
              {s.h2h.slice(0, 8).map((h) => (
                <li key={h.opponent.id} className="flex items-center gap-2 border-t border-line px-4 py-2 text-sm first:border-t-0">
                  <TeamLink t={h.opponent} />
                  <span className="ml-auto font-mono text-xs tabular-nums">
                    <span className="text-win">{h.record.w}</span>–<span className="text-loss">{h.record.l}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel n={5} title="Not in our data yet">
            <p className="flex gap-2 text-xs text-muted">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              Player stats (rating, ADR, K/D), map pool, pistol rounds, eco and force buys, and utility need a paid
              stats plan. They&apos;ll show up here when we have one.
            </p>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function Panel({ n, title, flush, children }: { n: number; title: string; flush?: boolean; children: ReactNode }) {
  return (
    <section className="hud border border-line bg-surface" style={i(n)}>
      <h2 className={cn("hud-label px-4 pt-4", flush ? "pb-3" : "")}>{title}</h2>
      <div className={flush ? "border-t border-line" : "p-4 pt-3"}>{children}</div>
    </section>
  );
}

function Tile({ n, label, value, note, accent, className }: { n: number; label: string; value: string; note: string; accent?: boolean; className?: string }) {
  return (
    <div className={cn("hud border border-line bg-surface p-4", className)} style={i(n)}>
      <p className="hud-label">{label}</p>
      <p className={cn("mt-2 font-stat text-2xl font-bold sm:text-3xl tabular-nums", accent && "text-accent")}>{value}</p>
      <p className="text-xs text-muted">{note}</p>
    </div>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-muted">{label}</dt>
      <dd className="ml-auto font-mono text-xs tabular-nums">{value}</dd>
      {note && <dd className="w-10 text-right font-mono text-[11px] text-muted">{note}</dd>}
    </div>
  );
}

function TeamLink({ t }: { t: TeamRef }) {
  return (
    <Link href={teamHref(t.id)} className="flex min-w-0 items-center gap-2 hover:text-primary">
      <TeamLogo src={t.logo} name={t.name} size={20} />
      <span className="truncate">{t.name}</span>
    </Link>
  );
}

function Placement({ text }: { text: string | null }) {
  if (!text) return <span className="text-xs text-muted">—</span>;
  const top = text === "Champion" || text === "Runner-up" || text === "3rd" || text === "4th";
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", text === "Champion" ? "font-semibold text-primary" : top ? "text-fg" : "text-muted")}>
      {text === "Champion" && <Trophy className="h-3.5 w-3.5" aria-hidden />}
      {text}
    </span>
  );
}

function MatchRow({ m }: { m: TeamMatch }) {
  const upset = m.won && m.pWin !== null && m.pWin < 0.4;
  return (
    <li className="flex items-center gap-3 border-t border-line px-4 py-2.5 text-sm transition-colors hover:bg-surface-2/50">
      <span className={cn("w-1 self-stretch rounded-full", m.won ? "bg-win" : "bg-loss")} aria-label={m.won ? "won" : "lost"} />
      <span className="w-14 shrink-0 font-mono text-[11px] text-muted">{day.format(new Date(m.startsAt))}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <TeamLink t={m.opponent} />
          {upset && <span className="rounded-game bg-accent/15 px-1 font-mono text-[9px] uppercase tracking-wider text-accent">upset</span>}
        </span>
        <span className="block truncate text-xs text-muted">
          {m.event.name}
          {m.stage && ` · ${m.stage}`}
        </span>
      </span>
      <span className="hidden w-24 text-right font-mono text-[11px] text-muted sm:block" title="Clutch win probability before the series">
        {pct(m.pWin)}
      </span>
      <span className={cn("w-12 text-right font-stat font-bold tabular-nums", m.won ? "text-win" : "text-loss")}>
        {m.forfeit ? "FF" : `${m.scoreFor}–${m.scoreAgainst}`}
      </span>
    </li>
  );
}
