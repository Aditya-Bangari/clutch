import type { ComponentType, ReactNode, SVGProps } from "react";
import * as FLAGS from "country-flag-icons/react/3x2";
import { Check, Globe, Lock, Trophy, X } from "lucide-react";
import type { GradedPick, GradedPicker, LiveMatch, LiveTeam, PickStatus } from "@clutch/engine";
import { cn } from "@/lib/utils";

/**
 * Pick'Em bracket in the layout players know (matchups → your picks flowing
 * right to the champion), drawn in Clutch's own style: country flags instead
 * of team logos, no game art.
 */

export interface BracketData {
  /** Quarterfinals in display order, top to bottom. */
  quarters: { id: string; match?: LiveMatch; odds?: Record<string, number>; fallbackTeams: LiveTeam[] }[];
  /** Semis in display order (fed by quarters [0,1] and [2,3]). */
  semis: (LiveMatch | undefined)[];
  final?: LiveMatch;
  teamName: (id: string) => string;
  /** ISO country code for a team, or null. */
  teamCountry: (id: string) => string | null;
}

const PICK_STYLE: Record<PickStatus, string> = {
  pending: "border-line text-fg",
  live: "border-accent text-fg",
  correct: "border-emerald-400/70 bg-emerald-400/10 text-fg",
  wrong: "border-rose-400/60 bg-rose-400/5 text-muted",
};

const FLAG = FLAGS as unknown as Record<string, ComponentType<SVGProps<SVGSVGElement> & { title?: string }>>;
const regionName = new Intl.DisplayNames(["en"], { type: "region" });

/** Country flag (SVG, rendered on the server; flag emoji don't show on Windows). */
function Flag({ code, dim }: { code: string | null; dim?: boolean }) {
  const Svg = code ? FLAG[code] : undefined;
  const label = code ? (regionName.of(code) ?? code) : "International";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "grid h-5 w-[30px] shrink-0 place-items-center overflow-hidden rounded-[3px] ring-1 ring-white/15",
        dim && "opacity-40 grayscale",
      )}
    >
      {Svg ? <Svg aria-hidden className="h-full w-full" /> : <Globe className="h-4 w-4 text-muted" aria-hidden />}
    </span>
  );
}

/** Solid box: a real team in a real matchup. */
function TeamBox({ team, match, odds }: { team: LiveTeam; match?: LiveMatch; odds?: number }) {
  const lost = match?.status === "finished" && match.winnerId !== team.id;
  const won = match?.status === "finished" && match.winnerId === team.id;
  return (
    <div
      className={cn(
        "flex h-11 w-48 items-center gap-2.5 rounded-game border border-line bg-surface px-2",
        lost && "opacity-50",
      )}
    >
      <Flag code={team.country} dim={lost} />
      <span className={cn("flex-1 truncate text-sm", won && "font-semibold")}>{team.name}</span>
      {odds !== undefined && (
        <span className="font-mono text-[11px] text-muted tabular-nums" title="Clutch's locked win probability">
          {Math.round(odds * 100)}%
        </span>
      )}
      {match && match.status !== "upcoming" && (
        <span className={cn("w-4 text-right font-mono text-sm tabular-nums", match.status === "live" && "text-accent")}>
          {team.score}
        </span>
      )}
    </div>
  );
}

/** Dashed box: the pick. */
function PickBox({ pick, data, actualWinner }: { pick?: GradedPick; data: BracketData; actualWinner?: string | null }) {
  if (!pick) return <div className="h-11 w-48 rounded-game border border-dashed border-line" />;
  const Icon = pick.status === "correct" ? Check : pick.status === "wrong" ? X : null;
  return (
    <div className="relative">
      <div
        className={cn(
          "flex h-11 w-48 items-center gap-2.5 rounded-game border border-dashed px-2",
          PICK_STYLE[pick.status],
        )}
        title={pick.status}
      >
        <Flag code={data.teamCountry(pick.teamId)} dim={pick.status === "wrong"} />
        <span className={cn("flex-1 truncate text-sm", pick.status === "wrong" && "line-through")}>
          {data.teamName(pick.teamId)}
        </span>
        {pick.status === "live" && (
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent">Live</span>
        )}
        {Icon && (
          <Icon
            aria-label={pick.status}
            className={cn("h-4 w-4", pick.status === "correct" ? "text-emerald-300" : "text-rose-300")}
          />
        )}
      </div>
      {pick.status === "wrong" && actualWinner && (
        <p className="absolute left-0 top-full mt-0.5 text-[10px] text-muted">{data.teamName(actualWinner)} won</p>
      )}
    </div>
  );
}

/** Two stacked children joined by a bracket line into one box on the right. */
function Join({ top, bottom, out }: { top: ReactNode; bottom: ReactNode; out: ReactNode }) {
  return (
    <div className="flex items-center">
      <div className="flex flex-col">
        <div className="py-1.5">{top}</div>
        <div className="py-1.5">{bottom}</div>
      </div>
      {/* Children have equal heights, so their centres sit at 25% and 75% */}
      <div aria-hidden className="relative w-5 self-stretch">
        <div className="absolute inset-x-0 inset-y-1/4 border-y border-r border-line" />
      </div>
      <div aria-hidden className="h-px w-5 bg-line" />
      {out}
    </div>
  );
}

export function Bracket({ picker, data }: { picker: GradedPicker; data: BracketData }) {
  const qfPick = (id: string) => picker.picks.find((p) => p.round === "qf" && p.matchIds.includes(id));
  const sfPicks = picker.picks.filter((p) => p.round === "sf");
  const finalPick = picker.picks.find((p) => p.round === "final");

  const quarter = (i: number) => {
    const q = data.quarters[i]!;
    const teams = q.match?.teams.length ? q.match.teams : q.fallbackTeams;
    return (
      <Join
        top={<TeamBox team={teams[0]!} match={q.match} odds={q.odds?.[teams[0]!.id]} />}
        bottom={<TeamBox team={teams[1]!} match={q.match} odds={q.odds?.[teams[1]!.id]} />}
        out={<PickBox pick={qfPick(q.id)} data={data} actualWinner={q.match?.winnerId} />}
      />
    );
  };
  const semi = (i: number) => (
    <Join
      top={quarter(i * 2)}
      bottom={quarter(i * 2 + 1)}
      out={<PickBox pick={sfPicks[i]} data={data} actualWinner={data.semis[i]?.winnerId} />}
    />
  );

  return (
    <div className="overflow-x-auto pb-4">
      <div className="mb-2 hidden min-w-max grid-cols-[12rem_2.5rem_12rem_2.5rem_12rem_2.5rem_12rem] font-mono text-[10px] uppercase tracking-[0.25em] text-muted md:grid">
        <span>Quarterfinals</span>
        <span />
        <span>Semifinalists</span>
        <span />
        <span>Finalists</span>
        <span />
        <span className="flex items-center gap-1.5">
          <Trophy className="h-3 w-3" aria-hidden /> Champion
        </span>
      </div>
      <div className="min-w-max">
        <Join top={semi(0)} bottom={semi(1)} out={<PickBox pick={finalPick} data={data} actualWinner={data.final?.winnerId} />} />
      </div>
    </div>
  );
}

const ROUND_GOAL = { qf: "quarterfinal", sf: "semifinal", final: "Grand Final" } as const;

/** Left panel: the challenge goals, styled as a checklist. */
export function Goals({ picker }: { picker: GradedPicker }) {
  const open = picker.goals.filter((g) => !g.met && !g.dead);
  const nextNeed = open.length ? Math.min(...open.map((g) => g.need - g.correct)) : 0;
  return (
    <div className="rounded-game border border-line bg-surface">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <div className="grid h-12 w-12 place-items-center rounded-full border border-accent/50 bg-accent/10">
          <Trophy className="h-5 w-5 text-accent" aria-hidden />
        </div>
        <div>
          <p className="font-display text-2xl font-bold tabular-nums">
            {picker.correct}
            <span className="text-sm font-normal text-muted"> correct</span>
          </p>
          <p className="text-xs text-muted">
            {open.length ? `${nextNeed} more for the next goal` : "All goals settled"}
          </p>
        </div>
      </div>
      <ul className="grid gap-1 p-2 text-sm">
        <li className="flex items-center gap-2.5 rounded-game bg-emerald-400/10 px-3 py-2 text-emerald-200">
          <Check className="h-4 w-4 shrink-0" aria-hidden /> Place all seven picks before the playoffs begin
        </li>
        {picker.goals.map((g) => (
          <li
            key={g.round}
            className={cn(
              "flex items-center gap-2.5 rounded-game px-3 py-2",
              g.met ? "bg-emerald-400/10 text-emerald-200" : g.dead ? "bg-rose-400/10 text-rose-200" : "text-muted",
            )}
          >
            {g.met ? (
              <Check className="h-4 w-4 shrink-0" aria-hidden />
            ) : g.dead ? (
              <X className="h-4 w-4 shrink-0" aria-hidden />
            ) : (
              <Trophy className="h-4 w-4 shrink-0" aria-hidden />
            )}
            <span className="flex-1">
              {g.round === "final"
                ? "Make a correct pick for the Grand Final"
                : `Get ${g.need === 1 ? "one" : "two"} correct ${ROUND_GOAL[g.round]} pick${g.need > 1 ? "s" : ""}`}
            </span>
            {!g.met && !g.dead && (
              <span className="font-mono text-xs tabular-nums">
                {g.correct}/{g.need}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LockedBadge({ date }: { date: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-game border border-dashed border-emerald-400/60 px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-emerald-300">
      <Lock className="h-3.5 w-3.5" aria-hidden /> Picks locked {date}
    </span>
  );
}
