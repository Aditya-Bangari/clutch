import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BorderBeam } from "@/components/ui/border-beam";
import { STATUS_LABEL, type GameEntry } from "@/lib/games";

/**
 * A game tile on the homescreen. It wears its own game's theme
 * (data-game), so each card previews what you'll get inside.
 */
export function GameCard({ game, featured = false }: { game: GameEntry; featured?: boolean }) {
  const Icon = game.icon;
  const isLive = game.status === "live";
  const clickable = Boolean(game.href);

  const body = (
    <div
      data-game={game.id}
      className={[
        "group relative flex h-full flex-col overflow-hidden border border-line bg-surface p-6 transition",
        game.id === "cs2" ? "hud" : "rounded-game",
        clickable ? "hover:-translate-y-0.5 hover:border-primary" : "opacity-60",
        featured ? "min-h-96" : "min-h-64",
      ].join(" ")}
    >
      {/* theme texture + accent glow */}
      {game.id === "cs2" && <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" />}
      <div
        className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full opacity-25 blur-3xl transition group-hover:opacity-40"
        style={{ background: "var(--primary)" }}
      />
      {featured && isLive && (
        // Light running around the live card (Magic UI Border Beam); hidden for reduced motion
        <BorderBeam
          size={140}
          duration={9}
          borderWidth={1.5}
          colorFrom="var(--primary)"
          colorTo="var(--secondary)"
          className="motion-reduce:hidden"
        />
      )}
      {featured && !game.hero && (
        // Placeholder until the game has hero art
        <Icon
          aria-hidden
          strokeWidth={0.6}
          className="pointer-events-none absolute -right-10 top-1/2 h-[22rem] w-[22rem] -translate-y-1/2 text-primary opacity-[0.07] transition duration-500 group-hover:rotate-45 group-hover:opacity-[0.12] max-md:h-64 max-md:w-64"
        />
      )}

      <div className="relative flex items-start justify-between">
        <div className="grid h-14 w-14 place-items-center rounded-game border border-primary/40 bg-bg/60 text-primary">
          <Icon className="h-7 w-7" strokeWidth={1.75} aria-hidden />
        </div>
        <span
          className={[
            "rounded-game px-2 py-1 font-mono text-[11px] uppercase tracking-widest",
            isLive ? "bg-primary text-primary-fg" : "border border-line text-muted",
          ].join(" ")}
        >
          {isLive && <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary-fg align-middle" />}
          {STATUS_LABEL[game.status]}
        </span>
      </div>

      {featured && game.hero && (
        // In the flow, not absolutely placed: it centres itself in whatever height the card gets
        <div className="relative flex flex-1 items-center justify-center py-6">
          <Image
            src={game.hero.src}
            alt={game.hero.alt}
            preload
            sizes="(min-width: 768px) 620px, 95vw"
            className="pointer-events-none w-[96%] -rotate-3 drop-shadow-[0_24px_40px_rgba(0,0,0,0.6)] transition duration-500 group-hover:-translate-y-1 group-hover:-rotate-1 group-hover:scale-[1.03]"
          />
        </div>
      )}

      <div className={featured && game.hero ? "relative" : "relative mt-auto pt-10"}>
        <h2 className={`font-display font-bold tracking-wide text-fg ${featured ? "text-5xl" : "text-3xl"}`}>
          {game.name}
        </h2>
        <p className="mt-2 max-w-sm text-sm text-muted">{game.tagline}</p>
        {clickable && (
          <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">
            {isLive ? "Build your Pick'Em" : "Take a look"}
            <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />
          </span>
        )}
      </div>
    </div>
  );

  return clickable ? (
    <Link href={game.href!} className="block h-full rounded-game focus-visible:outline-2 focus-visible:outline-offset-4">
      {body}
    </Link>
  ) : (
    <div aria-disabled className="h-full">
      {body}
    </div>
  );
}
