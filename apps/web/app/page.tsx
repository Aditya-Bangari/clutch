import Link from "next/link";
import { Suspense } from "react";
import { Footer } from "@/components/footer";
import { GameCard } from "@/components/game-card";
import { HyperText } from "@/components/ui/hyper-text";
import { UpcomingTicker } from "@/components/upcoming-ticker";
import { GAMES } from "@/lib/games";

export default function Home() {
  const [featured, ...rest] = GAMES;

  return (
    <main data-game="cs2" className="hud-bg flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pt-16 sm:pt-24">
        <header className="mb-10">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted">Pick&apos;Em co-pilot</p>
          {/* Scrambles in on load and on hover (Magic UI Hyper Text) */}
          <HyperText
            as="h1"
            duration={900}
            className="mt-3 py-0 font-title text-6xl font-bold tracking-tight sm:text-7xl"
            letterClassName="inline-block w-[0.74em] text-center"
          >
            CLUTCH
          </HyperText>
          <p className="mt-4 max-w-xl text-lg text-muted">
            Build smarter Pick&apos;Ems with an AI scout that reads the data for you. By players, for players.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-3">
            <Link
              href="/builder"
              className="inline-flex items-center justify-center gap-2 rounded-game bg-primary px-4 py-2.5 font-display text-sm font-semibold tracking-wide text-primary-fg transition-[filter,transform] hover:brightness-110 active:scale-[0.98]"
            >
              Build your Pick&apos;Em <span aria-hidden>→</span>
            </Link>
            <Link
              href="/major"
              className="inline-flex items-center justify-center gap-2 rounded-game border border-line bg-surface/70 px-4 py-2.5 font-display text-sm font-semibold tracking-wide transition-colors hover:border-primary/60"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" aria-hidden />
              Live: Founder vs Clutch at the Major
            </Link>
            <Link
              href="/cs2/scout"
              className="inline-flex items-center justify-center gap-2 rounded-game border border-line bg-surface/70 px-4 py-2.5 font-display text-sm font-semibold tracking-wide transition-colors hover:border-primary/60"
            >
              Ask the AI scout
            </Link>
          </div>
        </header>

        <Suspense fallback={null}>
          <UpcomingTicker />
        </Suspense>

        <h2 className="hud-label mb-4 mt-10">Choose your game</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2 md:row-span-2">
            <GameCard game={featured!} featured />
          </div>
          {rest.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      </div>
      <Footer />
    </main>
  );
}
