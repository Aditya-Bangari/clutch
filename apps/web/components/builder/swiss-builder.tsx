"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Check, Eye, RotateCcw, X } from "lucide-react";
import {
  boldPicks,
  buildRiskBrackets,
  MatrixPredictor,
  pickStats,
  recordOdds,
  RISK_LEVELS,
  simulateSwissOutcomes,
  SWISS_SLOTS,
  versus,
  type RiskLevel,
  type SwissCategory,
  type SwissEventSnapshot,
  type SwissPickSet,
} from "@clutch/engine";
import Link from "next/link";
import { teamHref } from "@/lib/links";
import { cn } from "@/lib/utils";
import { CountUp } from "@/components/count-up";

const CATS: { cat: SwissCategory; label: string; short: string; hint: string }[] = [
  { cat: "threeZero", label: "3-0", short: "3-0", hint: "Goes 3-0" },
  { cat: "advance", label: "Advance", short: "Adv", hint: "Advances 3-1 or 3-2" },
  { cat: "zeroThree", label: "0-3", short: "0-3", hint: "Goes 0-3" },
];
const LEVELS = Object.keys(RISK_LEVELS) as RiskLevel[];
const pct = (p: number) => `${Math.round(p * 100)}%`;

export function SwissBuilder({ snapshot, flags }: { snapshot: SwissEventSnapshot; flags: Record<string, ReactNode> }) {
  const ids = useMemo(() => snapshot.teams.map((t) => t.id), [snapshot]);
  const outcomes = useMemo(
    () => simulateSwissOutcomes(new MatrixPredictor(ids, snapshot.pBo3), snapshot.round1, snapshot.startsAt, { runs: 10_000, seed: 1 }),
    [ids, snapshot],
  );
  const brackets = useMemo(() => buildRiskBrackets(outcomes), [outcomes]);
  const odds = useMemo(() => new Map(recordOdds(outcomes).map((o) => [o.teamId, o.records])), [outcomes]);

  const [level, setLevel] = useState<RiskLevel | null>("safe");
  const [picks, setPicks] = useState<SwissPickSet>(brackets.safe);
  const [revealed, setRevealed] = useState(false);

  const name = (id: string) => snapshot.teams.find((t) => t.id === id)?.name ?? id;
  const chance = (cat: SwissCategory, id: string) => {
    const r = odds.get(id)!;
    return cat === "threeZero" ? r["3-0"] : cat === "zeroThree" ? r["0-3"] : r["3-1"] + r["3-2"];
  };
  const hit = (cat: SwissCategory, id: string) => {
    const r = snapshot.results?.[id];
    return cat === "threeZero" ? r === "3-0" : cat === "zeroThree" ? r === "0-3" : r === "3-1" || r === "3-2";
  };
  const catOf = (id: string) => CATS.find((c) => picks[c.cat].includes(id))?.cat ?? null;
  const complete = CATS.every((c) => picks[c.cat].length === SWISS_SLOTS[c.cat]);
  const stats = useMemo(() => pickStats(picks, outcomes), [picks, outcomes]);
  const vsAi = useMemo(() => versus(picks, brackets.safe, outcomes), [picks, brackets, outcomes]);
  const bold = new Set(boldPicks(picks, brackets.safe).map((b) => `${b.cat}|${b.teamId}`));
  const actual = CATS.reduce((n, c) => n + picks[c.cat].filter((id) => hit(c.cat, id)).length, 0);
  const aiActual = CATS.reduce((n, c) => n + brackets.safe[c.cat].filter((id) => hit(c.cat, id)).length, 0);

  const chooseLevel = (l: RiskLevel) => {
    setLevel(l);
    setPicks(brackets[l]);
  };
  const assign = (id: string, cat: SwissCategory | null) => {
    setLevel(null);
    setPicks((p) => {
      const next = Object.fromEntries(CATS.map((c) => [c.cat, p[c.cat].filter((t) => t !== id)])) as unknown as SwissPickSet;
      if (cat) next[cat] = [...next[cat], id];
      return next;
    });
  };

  return (
    <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[18rem_1fr]">
      {/* Controls + stats */}
      <aside className="flex flex-col gap-4">
        <section className="hud border border-line bg-surface p-4" style={{ "--i": 0 } as React.CSSProperties}>
          <h2 className="hud-label">Risk</h2>
          <div role="radiogroup" aria-label="Risk level" className="mt-3 grid grid-cols-3 rounded-game border border-line bg-bg p-1">
            {LEVELS.map((l) => (
              <button
                key={l}
                role="radio"
                aria-checked={level === l}
                onClick={() => chooseLevel(l)}
                className={cn(
                  "rounded-game px-2 py-1.5 font-display text-sm font-semibold tracking-wide transition-[color,background-color,transform] active:scale-95",
                  level === l ? "bg-primary text-primary-fg" : "text-muted hover:text-fg",
                )}
              >
                {RISK_LEVELS[l].label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">
            {level ? RISK_LEVELS[level].blurb : "Custom picks. Choose a level to reset."}
          </p>
        </section>

        <section className="hud border border-line bg-surface p-4" style={{ "--i": 1 } as React.CSSProperties}>
          <h2 className="hud-label">Your chances</h2>
          {complete ? (
            <dl className="mt-3 grid gap-3">
              <Stat label="Expected correct" value={stats.expected} format={(n) => `${n.toFixed(1)} / 10`} />
              <Stat label="5+ correct (coin upgrade)" value={stats.atLeast[5]!} format={pct} />
              <Stat label="7+ correct" value={stats.atLeast[7]!} format={pct} />
              <Stat
                label="Beat Clutch AI"
                accent
                value={bold.size === 0 ? null : vsAi.win}
                format={pct}
                note={bold.size === 0 ? "These are Clutch AI's picks" : `tie ${pct(vsAi.tie)}`}
              />
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted">Fill all 10 slots to see your chances.</p>
          )}
        </section>

        {snapshot.results && (
          <section className="hud overflow-hidden border border-line bg-surface p-4" style={{ "--i": 2 } as React.CSSProperties}>
            <h2 className="hud-label">Replay</h2>
            {revealed ? (
              <div className="mt-3">
                <span className="hud-sweep" aria-hidden />
                <p className="font-stat text-4xl font-bold tabular-nums">
                  <CountUp value={actual} duration={900} />
                  <span className="text-muted">/10</span>
                </p>
                <p className="text-sm text-muted">Clutch AI scored {aiActual}/10 on this stage.</p>
                <button onClick={() => setRevealed(false)} className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Hide results
                </button>
              </div>
            ) : (
              <button
                onClick={() => setRevealed(true)}
                disabled={!complete}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-game bg-primary px-3 py-2 font-display text-sm font-semibold tracking-wide text-primary-fg transition-[filter,transform] hover:brightness-110 active:scale-[0.98] disabled:bg-surface-2 disabled:text-muted"
              >
                <Eye className="h-4 w-4" aria-hidden /> Reveal real results
              </button>
            )}
          </section>
        )}
      </aside>

      <div className="flex min-w-0 flex-col gap-6">
        {/* Pick slots */}
        <div className="grid gap-4 md:grid-cols-2">
          {CATS.map(({ cat, label, hint }, ci) => (
            <section
              key={cat}
              className={cn("hud border border-line bg-surface", cat === "advance" && "md:order-last md:col-span-2")}
              style={{ "--i": ci + 1 } as React.CSSProperties}
            >
              <header className="flex items-baseline justify-between border-b border-line px-3 py-2">
                <h2 className="font-display text-lg font-bold">{label}</h2>
                <span className="text-xs text-muted">{hint}</span>
              </header>
              <ul className={cn("grid gap-1.5 p-2", cat === "advance" && "sm:grid-cols-2 lg:grid-cols-3")}>
                {Array.from({ length: SWISS_SLOTS[cat] }, (_, i) => picks[cat][i]).map((id, i) =>
                  id ? (
                    <li
                      key={`${id}-${revealed}`}
                      style={{ "--i": i } as React.CSSProperties}
                      className={cn(
                        "hud-pop relative flex items-center gap-2 overflow-hidden rounded-game border px-2 py-1.5",
                        revealed ? (hit(cat, id) ? "border-win/60 bg-win/10" : "border-loss/50 bg-loss/10") : "border-line bg-bg",
                      )}
                    >
                      {flags[id]}
                      <span className="min-w-0 flex-1 truncate text-sm">{name(id)}</span>
                      {bold.has(`${cat}|${id}`) && (
                        <span className="rounded-game bg-secondary/15 px-1 font-mono text-[9px] uppercase tracking-wider text-secondary">bold</span>
                      )}
                      {revealed ? (
                        <span className="flex items-center gap-1 font-mono text-[11px] text-muted">
                          {snapshot.results?.[id]}
                          {hit(cat, id) ? <Check className="h-3.5 w-3.5 text-win" aria-label="correct" /> : <X className="h-3.5 w-3.5 text-loss" aria-label="wrong" />}
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] tabular-nums text-muted">{pct(chance(cat, id))}</span>
                      )}
                      {!revealed && (
                        <span
                          aria-hidden
                          className="absolute bottom-0 left-0 h-px bg-secondary/70 transition-[width] duration-500"
                          style={{ width: pct(chance(cat, id)) }}
                        />
                      )}
                    </li>
                  ) : (
                    <li key={`empty-${i}`} className="h-[38px] rounded-game border border-dashed border-line" aria-label="empty slot" />
                  ),
                )}
              </ul>
            </section>
          ))}
        </div>

        {/* All teams */}
        <section className="hud border border-line bg-surface" style={{ "--i": 4 } as React.CSSProperties}>
          <header className="border-b border-line px-3 py-2">
            <h2 className="font-display text-lg font-bold">All teams</h2>
            <p className="text-xs text-muted">Chance of each outcome. Tap a button to move a team into that pick.</p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="font-mono text-[10px] uppercase tracking-widest text-muted">
                <tr className="text-left">
                  <th className="px-3 py-2 font-normal">Team</th>
                  <th className="hidden px-2 py-2 text-right font-normal sm:table-cell">3-0</th>
                  <th className="hidden px-2 py-2 text-right font-normal sm:table-cell">Adv</th>
                  <th className="hidden px-2 py-2 text-right font-normal sm:table-cell">0-3</th>
                  <th className="px-3 py-2 text-right font-normal">Pick</th>
                </tr>
              </thead>
              <tbody>
                {[...ids]
                  .sort((a, b) => chance("advance", b) + chance("threeZero", b) - chance("advance", a) - chance("threeZero", a))
                  .map((id) => {
                    const current = catOf(id);
                    return (
                      <tr key={id} className="border-t border-line transition-colors hover:bg-surface-2/60">
                        <td className="w-full max-w-0 px-3 py-1.5">
                          <Link href={teamHref(id)} className="flex items-center gap-2 hover:text-primary">
                            {flags[id]}
                            <span className="truncate">{name(id)}</span>
                          </Link>
                        </td>
                        {CATS.map(({ cat }) => (
                          <td key={cat} className="hidden px-2 py-1.5 text-right font-mono text-xs tabular-nums text-muted sm:table-cell">
                            {pct(chance(cat, id))}
                          </td>
                        ))}
                        <td className="px-3 py-1.5">
                          <div className="flex justify-end gap-1">
                            {CATS.map(({ cat, short, label }) => {
                              const active = current === cat;
                              const full = picks[cat].length >= SWISS_SLOTS[cat];
                              return (
                                <button
                                  key={cat}
                                  onClick={() => assign(id, active ? null : cat)}
                                  disabled={!active && full}
                                  aria-pressed={active}
                                  title={active ? `Remove from ${label}` : full ? `${label} is full: remove a team first` : `Pick ${label}`}
                                  className={cn(
                                    "w-11 rounded-game border px-1 py-1 font-mono text-[11px] leading-tight transition-[color,background-color,transform] active:scale-90 sm:w-10 sm:py-0.5",
                                    active ? "border-primary bg-primary text-primary-fg" : "border-line text-muted hover:text-fg",
                                    "disabled:cursor-not-allowed disabled:opacity-40",
                                  )}
                                >
                                  {short}
                                  {/* Phones: the % columns are hidden, so each button carries its chance */}
                                  <span className="block text-[9px] opacity-70 sm:hidden">{pct(chance(cat, id))}</span>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, format, note, accent }: {
  label: string;
  value: number | null;
  format: (n: number) => string;
  note?: string;
  accent?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right">
        <span className={cn("font-stat text-xl font-bold tabular-nums", value === null ? "text-muted" : accent && "text-accent")}>
          {value === null ? "—" : <CountUp value={value} format={format} />}
        </span>
        {note && <span className="block text-[11px] text-muted">{note}</span>}
      </dd>
    </div>
  );
}
