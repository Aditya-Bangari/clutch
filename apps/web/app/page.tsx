import { Footer } from "@/components/footer";
import { GameCard } from "@/components/game-card";
import { GAMES } from "@/lib/games";

export default function Home() {
  const [featured, ...rest] = GAMES;

  return (
    <main className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pt-16 sm:pt-24">
        <header className="mb-12">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted">Pick&apos;Em co-pilot</p>
          <h1 className="mt-3 text-6xl font-black tracking-tight sm:text-7xl">CLUTCH</h1>
          <p className="mt-4 max-w-xl text-lg text-muted">
            Build smarter Pick&apos;Ems with an AI scout that reads the data for you. By players, for players.
          </p>
        </header>

        <h2 className="mb-4 font-mono text-xs uppercase tracking-[0.3em] text-muted">Choose your game</h2>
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
