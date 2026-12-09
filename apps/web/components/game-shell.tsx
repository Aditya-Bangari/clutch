import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { Game } from "@clutch/agent";
import { getGame, STATUS_LABEL } from "@/lib/games";
import { cn } from "@/lib/utils";

/** Wraps a game hub in that game's theme with a shared top bar. */
export function GameShell({ game, children }: { game: Game; children: React.ReactNode }) {
  const entry = getGame(game);
  const Icon = entry.icon;

  return (
    <div data-game={game} className={cn("flex min-h-full flex-1 flex-col text-fg", game === "cs2" ? "hud-bg" : "bg-bg")}>
      <header className="sticky top-0 z-10 border-b border-line bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-4 px-4">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Games
          </Link>
          <div className="h-5 w-px bg-line" />
          <div className="flex items-center gap-2">
            <Icon className="h-5 w-5 text-primary" strokeWidth={1.75} aria-hidden />
            <span className="font-display text-lg font-bold tracking-wide">{entry.name}</span>
          </div>
          <span className="ml-auto font-mono text-[11px] uppercase tracking-widest text-muted">
            {STATUS_LABEL[entry.status]}
          </span>
        </div>
      </header>
      {children}
    </div>
  );
}

