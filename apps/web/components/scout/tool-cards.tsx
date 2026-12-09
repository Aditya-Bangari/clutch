"use client";

import type { ClutchUIMessage } from "@clutch/agent";
import Link from "next/link";
import { ArrowUpRight, Check, Loader2, Lock, TriangleAlert, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { teamHref } from "@/lib/links";
import { cn } from "@/lib/utils";

/*
 * Tool results as cards. The agent's text explains; these show the numbers
 * exactly as the code computed them, so nothing the model says is the only
 * place a number lives.
 */

export type ToolPart = Extract<ClutchUIMessage["parts"][number], { type: `tool-${string}` }>;
type ToolName = ToolPart["type"] extends `tool-${infer N}` ? N : never;
type Out<N extends ToolName> = Extract<ToolPart, { type: `tool-${N}`; state: "output-available" }>["output"];

const LABEL: Record<ToolName, string> = {
  getUpcomingMatches: "Checking the schedule",
  getTeamResults: "Pulling recent results",
  getRankings: "Reading Clutch rankings",
  getWinProbability: "Computing win probability",
  getTeamProfile: "Scouting team",
  buildPickEm: "Simulating 10,000 Swiss stages",
};

const TeamLink = ({ id, name }: { id?: string; name: string }) =>
  id?.startsWith("ps-") ? (
    <Link href={teamHref(id)} className="hover:text-primary hover:underline">
      {name}
    </Link>
  ) : (
    <>{name}</>
  );

function Card({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="hud my-3 border border-line bg-surface p-4 text-sm">
      <h3 className="hud-label">{title}</h3>
      <div className="mt-3">{children}</div>
      {footer && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">{footer}</div>}
    </section>
  );
}

const Source = () => <span>Source: PandaScore</span>;
const Note = ({ children }: { children: ReactNode }) => (
  <p className="flex items-start gap-2 text-muted">
    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
    {children}
  </p>
);

function WinProbabilityCard({ out }: { out: Out<"getWinProbability"> }) {
  if (!out.found) return <Card title="Win probability"><Note>{out.note}</Note></Card>;
  const a = out.teamA;
  const b = out.teamB;
  return (
    <Card title={`Win probability · Bo${out.bestOf}`} footer={<><span>Clutch Elo as of {out.asOf.slice(0, 10)}</span><Source /></>}>
      <div className="flex items-end justify-between gap-4 font-medium">
        <div>
          <TeamLink id={a.id} name={a.name} />
          <div className="font-title text-3xl tabular-nums text-primary">{a.winPct}%</div>
        </div>
        <div className="text-right">
          <TeamLink id={b.id} name={b.name} />
          <div className="font-title text-3xl tabular-nums text-fg">{b.winPct}%</div>
        </div>
      </div>
      <div className="mt-2 flex h-1.5 gap-0.5" role="img" aria-label={`${a.name} ${a.winPct}%, ${b.name} ${b.winPct}%`}>
        <div className="rounded-l-sm bg-primary" style={{ width: `${a.winPct}%` }} />
        <div className="flex-1 rounded-r-sm bg-line" />
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted tabular-nums">
        <span>
          {a.rank ? `#${a.rank} · ` : ""}
          {a.rating}
        </span>
        <span>
          {b.rank ? `#${b.rank} · ` : ""}
          {b.rating}
        </span>
      </div>
    </Card>
  );
}

function RankingsCard({ out }: { out: Out<"getRankings"> }) {
  return (
    <Card title={`Clutch top ${out.teams.length}`} footer={<><Link href="/cs2" className="hover:text-fg">Full rankings →</Link><Source /></>}>
      <ol className="divide-y divide-line/60">
        {out.teams.map((t) => (
          <li key={t.id} className="flex items-center gap-3 py-1.5 tabular-nums">
            <span className="w-6 font-mono text-xs text-muted">{t.rank}</span>
            <span className="flex-1 font-medium">
              <TeamLink id={t.id} name={t.name} />
            </span>
            <span className="w-10 text-right text-xs text-muted">
              {t.ranksGained3Months === null ? "new" : t.ranksGained3Months > 0 ? `▲${t.ranksGained3Months}` : t.ranksGained3Months < 0 ? `▼${-t.ranksGained3Months}` : "–"}
            </span>
            <span className="w-12 text-right">{t.rating}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

const CAT_LABEL = { "3-0": "3-0", advance: "Advance", "0-3": "0-3" } as const;

function PickEmCard({ out }: { out: Out<"buildPickEm"> }) {
  if (!out.ok) return <Card title="Pick'Em"><Note>{out.note}</Note></Card>;
  const groups = (["3-0", "advance", "0-3"] as const).map((g) => ({ g, picks: out.picks.filter((p) => p.pick === g) }));
  const stats = [
    { label: "Expected correct", value: out.expectedCorrect.toFixed(1) },
    { label: "5+ (coin)", value: `${out.chanceOf5PlusPct}%` },
    { label: "7+", value: `${out.chanceOf7PlusPct}%` },
    { label: "Beats Clutch AI", value: `${out.vsClutchAI.beatPct}%` },
  ];
  return (
    <Card
      title={`Pick'Em · ${out.risk.level}${out.isReplay ? " · replay" : ""}`}
      footer={
        <>
          <Link href={out.builderUrl} className="inline-flex items-center gap-1 hover:text-fg">
            Open in the builder <ArrowUpRight className="h-3 w-3" aria-hidden />
          </Link>
          <span>10,000 simulations · Source: PandaScore</span>
        </>
      }
    >
      <p className="text-xs text-muted">
        {out.event.name} · {out.event.stage}
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {groups.map(({ g, picks }) => (
          <div key={g}>
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted">{CAT_LABEL[g]}</div>
            <ul className="mt-1 space-y-1">
              {picks.map((p) => (
                <li key={p.team} className="flex items-center gap-2">
                  <span className={cn("flex-1 truncate", p.boldVsClutchAI && "text-secondary")}>
                    <TeamLink id={p.id} name={p.team} />
                  </span>
                  {p.lockedByUser && <Lock className="h-3 w-3 text-primary" aria-label="Your lock" />}
                  {p.boldVsClutchAI && (
                    <span className="rounded-game border border-secondary/50 px-1 text-[10px] uppercase text-secondary">bold</span>
                  )}
                  <span className="w-9 text-right text-xs tabular-nums text-muted">{Math.round(p.chancePct)}%</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-[11px] text-muted">{s.label}</dt>
            <dd className="font-title text-xl tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      {out.costOfConstraints && out.costOfConstraints.expectedCorrectLost > 0.005 && (
        <p className="mt-2 text-xs text-muted">Your locks cost {out.costOfConstraints.expectedCorrectLost.toFixed(2)} expected correct picks.</p>
      )}
    </Card>
  );
}

function TeamProfileCard({ out }: { out: Out<"getTeamProfile"> }) {
  if (!out.found) return <Card title="Team"><Note>{out.note}</Note></Card>;
  const y = "last12Months" in out ? out.last12Months : null;
  const tiles = y
    ? [
        { label: "Series", value: `${y.series.won}–${y.series.lost}` },
        { label: "Maps", value: `${y.maps.won}–${y.maps.lost}` },
        { label: "Vs top 10", value: `${y.vsClutchTop10.won}–${y.vsClutchTop10.lost}` },
        { label: "As underdog", value: `${y.asUnderdog.won}–${y.asUnderdog.lost}` },
      ]
    : [];
  return (
    <Card
      title="Team scout"
      footer={
        <>
          <Link href={teamHref(out.team.id)} className="inline-flex items-center gap-1 hover:text-fg">
            Full team page <ArrowUpRight className="h-3 w-3" aria-hidden />
          </Link>
          <Source />
        </>
      }
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-title text-2xl">
          <TeamLink id={out.team.id} name={out.team.name} />
        </span>
        {out.ranking && (
          <span className="text-xs tabular-nums text-muted">
            {out.ranking.rank ? `Clutch #${out.ranking.rank} · ` : ""}
            {out.ranking.rating}
          </span>
        )}
      </div>
      {y && (
        <>
          <div className="mt-2 flex gap-1" aria-label={`Form, newest first: ${y.formNewestFirst}`}>
            {[...y.formNewestFirst].map((r, i) => (
              <span
                key={i}
                className={cn("grid h-5 w-5 place-items-center rounded-game font-mono text-[10px] font-bold", r === "W" ? "bg-win/20 text-win" : "bg-loss/20 text-loss")}
              >
                {r}
              </span>
            ))}
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label}>
                <dt className="text-[11px] text-muted">{t.label}</dt>
                <dd className="font-title text-xl tabular-nums">{t.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {"note" in out && out.note && <div className="mt-2"><Note>{out.note}</Note></div>}
    </Card>
  );
}

function TeamResultsCard({ out }: { out: Out<"getTeamResults"> }) {
  if (!out.team) return <Card title="Recent results"><Note>{out.note}</Note></Card>;
  return (
    <Card title={`${out.team.name} · last ${out.results.length}`} footer={<><span>{out.record.wins}W – {out.record.losses}L</span>{out.isSampleData ? <span>Sample data</span> : <Source />}</>}>
      <ul className="divide-y divide-line/60">
        {out.results.slice(0, 8).map((r) => (
          <li key={r.matchId} className="flex items-center gap-3 py-1.5">
            <span className={cn("w-4 font-mono text-xs font-bold", r.result === "win" ? "text-win" : "text-loss")}>{r.result === "win" ? "W" : "L"}</span>
            <span className="flex-1 truncate">
              <TeamLink id={r.opponent.id} name={r.opponent.name} />
            </span>
            <span className="tabular-nums text-muted">{r.score ? `${r.score.team}–${r.score.opponent}` : ""}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const when = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function UpcomingCard({ out }: { out: Out<"getUpcomingMatches"> }) {
  if (!out.matches.length) return <Card title="Upcoming"><Note>{out.note ?? "No upcoming matches."}</Note></Card>;
  return (
    <Card title="Upcoming matches" footer={<><span>Times in UTC</span>{out.isSampleData ? <span>Sample data</span> : <Source />}</>}>
      <ul className="divide-y divide-line/60">
        {out.matches.slice(0, 8).map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-x-3 py-1.5">
            <span className="flex-1 font-medium">
              <TeamLink id={m.teamA.id} name={m.teamA.name} /> <span className="text-muted">vs</span> <TeamLink id={m.teamB.id} name={m.teamB.name} />
            </span>
            <span className="text-xs text-muted">
              Bo{m.bestOf} · {when.format(new Date(m.startsAt))}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Short human summary of what the agent asked the tool, e.g. "spicy · lock Vitality advance". */
function describeInput(name: ToolName, input: unknown): string {
  const i = (input ?? {}) as Record<string, unknown>;
  switch (name) {
    case "getWinProbability":
      return `${i.teamA} vs ${i.teamB}${i.bestOf ? ` · Bo${i.bestOf}` : ""}`;
    case "buildPickEm": {
      const lock = ((i.lock as { team: string; pick: string }[] | undefined) ?? []).map((l) => `lock ${l.team} ${l.pick}`);
      const avoid = ((i.avoid as { team: string; pick?: string }[] | undefined) ?? []).map((a) => `avoid ${a.team}${a.pick ? ` ${a.pick}` : ""}`);
      return [i.risk ?? "safe", ...lock, ...avoid].join(" · ");
    }
    case "getRankings":
      return `top ${i.limit ?? 10}`;
    default:
      return typeof i.team === "string" ? i.team : "";
  }
}

/** One agent step: a trace line (what it called, with what) and the result card. */
export function ToolStep({ part }: { part: ToolPart }) {
  const name = part.type.slice("tool-".length) as ToolName;
  const done = part.state === "output-available";
  const failed = part.state === "output-error";
  const input = "input" in part ? part.input : undefined;
  return (
    <div className="my-2">
      <div className="flex items-center gap-2 font-mono text-xs text-muted">
        {failed ? (
          <TriangleAlert className="h-3.5 w-3.5 text-loss" aria-hidden />
        ) : done ? (
          <Check className="h-3.5 w-3.5 text-win" aria-hidden />
        ) : (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden />
        )}
        <span>{LABEL[name] ?? name}</span>
        {input !== undefined && <span className="truncate opacity-70">· {describeInput(name, input)}</span>}
      </div>
      {failed && <p className="mt-1 text-xs text-loss">{part.errorText}</p>}
      {done && <ResultCard part={part} />}
      {done && (
        <details className="mt-1 text-xs">
          <summary className="inline-flex cursor-pointer items-center gap-1 font-mono text-muted hover:text-fg">
            <Wrench className="h-3 w-3" aria-hidden /> Raw tool data
          </summary>
          <pre className="mt-1 max-h-72 overflow-auto rounded-game border border-line bg-bg p-3 text-muted">{JSON.stringify(part.output, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}

function ResultCard({ part }: { part: Extract<ToolPart, { state: "output-available" }> }) {
  switch (part.type) {
    case "tool-getWinProbability":
      return <WinProbabilityCard out={part.output} />;
    case "tool-getRankings":
      return <RankingsCard out={part.output} />;
    case "tool-buildPickEm":
      return <PickEmCard out={part.output} />;
    case "tool-getTeamProfile":
      return <TeamProfileCard out={part.output} />;
    case "tool-getTeamResults":
      return <TeamResultsCard out={part.output} />;
    case "tool-getUpcomingMatches":
      return <UpcomingCard out={part.output} />;
    default:
      return null;
  }
}
