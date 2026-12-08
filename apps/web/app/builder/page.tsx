import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { SwissEventSnapshot } from "@clutch/engine";
import { Flag } from "@/components/flag";
import { Footer } from "@/components/footer";
import { SwissBuilder } from "@/components/builder/swiss-builder";
import snapshotJson from "@/data/events/pgl-singapore-2026-stage3.json";

const snapshot = snapshotJson as unknown as SwissEventSnapshot;

export const metadata: Metadata = { title: `Pick'Em Builder · ${snapshot.name}` };

export default function BuilderPage() {
  // Flags render here on the server and are passed down, so the browser
  // never downloads the whole flag set.
  const flags = Object.fromEntries(snapshot.teams.map((t) => [t.id, <Flag key={t.id} code={t.country} />]));
  return (
    <main data-game="cs2" className="flex min-h-full flex-1 flex-col bg-bg text-fg">
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 sm:pt-14">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Home
        </Link>
        <header className="mt-6">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted">Pick&apos;Em Builder · {snapshot.stage}</p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">{snapshot.name}</h1>
          <p className="mt-3 max-w-2xl text-muted">
            Pick a risk level, then tweak any pick by hand. Every number comes from 10,000 simulations of the stage
            using win probabilities frozen before it started. Replay mode: results are hidden until you reveal them.
          </p>
        </header>
        <SwissBuilder snapshot={snapshot} flags={flags} />
        <p className="mt-8 text-xs text-muted">
          Model: {snapshot.model.replace(" (Source: PandaScore)", "")}. Source: PandaScore
        </p>
      </div>
      <Footer />
    </main>
  );
}
