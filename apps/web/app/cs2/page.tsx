import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, Bot, ListChecks, Swords } from "lucide-react";
import { GameShell } from "@/components/game-shell";
import { Footer } from "@/components/footer";
import { rankedTeams, RATINGS_AS_OF, teamHref } from "@/lib/ratings";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "CS2 · Clutch" };

const TOOLS = [
  { href: "/builder", icon: ListChecks, title: "Pick'Em Builder", body: "Swiss stage picks with safe, balanced or spicy risk. Stage 3 replay.", cta: "Build picks" },
  { href: "/major", icon: Swords, title: "Founder vs Clutch", body: "PGL Major Singapore playoffs. Both brackets locked, graded live.", cta: "See the score" },
  { href: "/cs2/scout", icon: Bot, title: "AI scout", body: "Chat with an agent that runs Clutch's engine: win probabilities, team scouting, Pick'Ems you can tweak in plain words.", cta: "Ask the scout" },
] as const;

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const i = (n: number) => ({ "--i": n }) as CSSProperties;

export default function Cs2Hub() {
  const teams = rankedTeams().slice(0, 30);

  return (
    <GameShell game="cs2">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pt-10">
        <header>
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted">CS2 hub</p>
          <h1 className="mt-2 font-title text-4xl font-bold tracking-tight sm:text-5xl">Pick smarter.</h1>
        </header>

        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {TOOLS.map((t, k) => (
            <Link
              key={t.href}
              href={t.href}
              style={i(k)}
              className="hud group flex flex-col border border-line bg-surface p-4 transition-colors hover:border-primary/60"
            >
              <t.icon className="h-6 w-6 text-primary" strokeWidth={1.75} aria-hidden />
              <span className="mt-3 font-display text-lg font-bold">{t.title}</span>
              <span className="mt-1 text-sm text-muted">{t.body}</span>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                {t.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
              </span>
            </Link>
          ))}
        </div>

        <section className="hud mt-8 border border-line bg-surface" style={i(3)}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 pb-3">
            <h2 className="hud-label">Clutch rankings · top 30</h2>
            <span className="text-xs text-muted">Click a team for its full profile</span>
          </div>
          <table className="w-full border-t border-line text-sm">
            <thead className="font-mono text-[10px] uppercase tracking-widest text-muted">
              <tr className="text-left">
                <th className="w-12 px-4 py-2 font-normal">#</th>
                <th className="px-2 py-2 font-normal">Team</th>
                <th className="hidden px-2 py-2 font-normal sm:table-cell">Last 12 months</th>
                <th className="px-2 py-2 text-right font-normal">3 months</th>
                <th className="px-4 py-2 text-right font-normal">Rating</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => {
                return (
                  <tr key={t.id} className="group border-t border-line transition-colors hover:bg-surface-2/60">
                    <td className={cn("px-4 py-2 font-stat font-bold tabular-nums", t.rank! <= 3 ? "text-primary" : "text-muted")}>{t.rank}</td>
                    <td className="px-2 py-2">
                      <Link href={teamHref(t.id)} className="font-display font-semibold group-hover:text-primary">
                        {t.name}
                      </Link>
                    </td>
                    <td className="hidden px-2 py-2 sm:table-cell">
                      <Spark history={t.history} />
                    </td>
                    <td
                      className={cn(
                        "px-2 py-2 text-right font-mono text-xs tabular-nums",
                        t.moved ? (t.moved > 0 ? "text-win" : "text-loss") : "text-muted",
                      )}
                      title="Places gained or lost in the Clutch ranking over the last 3 months"
                    >
                      {t.moved === null ? "new" : t.moved > 0 ? `▲${t.moved}` : t.moved < 0 ? `▼${-t.moved}` : "–"}
                    </td>
                    <td className="px-4 py-2 text-right font-stat font-bold tabular-nums">{t.rating}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
      <Footer
        note={
          <>
            Clutch rating = our Elo model on 24 months of CS2 series, as of {day.format(new Date(RATINGS_AS_OF))}. Ranked
            teams played 15+ rated series and one in the last 90 days. Source: PandaScore
          </>
        }
      />
    </GameShell>
  );
}

/** Tiny trend line (decorative; the Change column carries the number). */
function Spark({ history }: { history: [number, number][] }) {
  if (history.length < 2) return null;
  const ys = history.map((h) => h[1]);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const pts = history.map(([, r], k) => `${((k / (history.length - 1)) * 120).toFixed(1)},${(22 - ((r - lo) / Math.max(1, hi - lo)) * 20).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 120 24" className="h-6 w-28" aria-hidden>
      <polyline points={pts} fill="none" stroke="var(--secondary)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
