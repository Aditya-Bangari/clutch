import type { Metadata } from "next";
import Link from "next/link";
import { Crown } from "lucide-react";
import { Footer } from "@/components/footer";
import { GameShell } from "@/components/game-shell";

export const metadata: Metadata = { title: "Dota 2 · Clutch" };

export default function Dota2Page() {
  return (
    <GameShell game="dota2">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
        <div className="grid h-20 w-20 place-items-center rounded-game border border-primary/40 bg-surface text-primary">
          <Crown className="h-10 w-10" strokeWidth={1.5} aria-hidden />
        </div>
        <h1 className="mt-8 font-title text-4xl font-bold tracking-wide">The Dota scout is coming</h1>
        <p className="mt-4 max-w-md text-muted">
          Pick&apos;ems and predictions for the biggest Dota 2 events. We&apos;re polishing CS2 first, then
          Dota lands, in time for the big summer event.
        </p>
        <Link
          href="/cs2"
          className="mt-8 rounded-game bg-primary px-5 py-2.5 font-semibold text-primary-fg transition hover:opacity-90"
        >
          Try the CS2 scout meanwhile
        </Link>
      </main>
      <Footer />
    </GameShell>
  );
}
