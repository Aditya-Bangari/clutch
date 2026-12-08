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
    <main className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pt-16 sm:pt-24">
        <header className="mb-10">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted">Pick&apos;Em co-pilot</p>
          {/* Scrambles in on load and on hover (Magic UI Hyper Text) */}
          <HyperText
            as="h1"
            duration={900}
            className="mt-3 py-0 text-6xl font-black tracking-tight sm:text-7xl"
            letterClassName="inline-block w-[0.74em] text-center"
          >
            CLUTCH
          </HyperText>
          <p className="mt-4 max-w-xl text-lg text-muted">
            Build smarter Pick&apos;Ems with an AI scout that reads the data for you. By players, for players.
          </p>
          <Link
            href="/major"
            className="mt-4 inline-flex items-center gap-1.5 text-sm text-fg underline decoration-line underline-offset-4 hover:decoration-fg"
          >
            Live test: Founder vs Clutch at the PGL Major <span aria-hidden>→</span>
          </Link>
          <Link
            href="/builder"
            className="mt-2 inline-flex items-center gap-1.5 text-sm text-fg underline decoration-line underline-offset-4 hover:decoration-fg"
          >
            Try the Pick&apos;Em Builder (Stage 3 replay) <span aria-hidden>→</span>
          </Link>
        </header>

        <Suspense fallback={null}>
          <UpcomingTicker />
        </Suspense>

        <h2 className="mb-4 mt-10 font-mono text-xs uppercase tracking-[0.3em] text-muted">Choose your game</h2>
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
