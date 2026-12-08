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
import { cn } from "@/lib/utils";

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
    <div className="mt-8 grid gap-6 lg:grid-cols-[18rem_1fr]">
      {/* Controls + stats */}
      <aside className="flex flex-col gap-4">
        <section className="rounded-game border border-line bg-surface p-4">
          <h2 className="font-mono text-[10px] uppercase tracking-widest text-muted">Risk</h2>
          <div role="radiogroup" aria-label="Risk level" className="mt-3 grid grid-cols-3 rounded-game border border-line bg-bg p-1">
            {LEVELS.map((l) => (
              <button
                key={l}
                role="radio"
                aria-checked={level === l}
                onClick={() => chooseLevel(l)}
                className={cn(
                  "rounded-[calc(var(--radius-game)-4px)] px-2 py-1.5 text-sm transition-colors",
                  level === l ? "bg-primary text-bg font-semibold" : "text-muted hover:text-fg",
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

        <section className="rounded-game border border-line bg-surface p-4">
          <h2 className="font-mono text-[10px] uppercase tracking-widest text-muted">Your chances</h2>
          {complete ? (
            <dl className="mt-3 grid gap-3">
              <Stat label="Expected correct" value={`${stats.expected.toFixed(1)} / 10`} />
              <Stat label="5+ correct (coin upgrade)" value={pct(stats.atLeast[5]!)} />
              <Stat label="7+ correct" value={pct(stats.atLeast[7]!)} />
              <Stat
                label="Beat Clutch AI"
                accent
                value={bold.size === 0 ? "—" : pct(vsAi.win)}
                note={bold.size === 0 ? "These are Clutch AI's picks" : `tie ${pct(vsAi.tie)}`}
              />
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted">Fill all 10 slots to see your chances.</p>
          )}
        </section>

        {snapshot.results && (
          <section className="rounded-game border border-line bg-surface p-4">
            <h2 className="font-mono text-[10px] uppercase tracking-widest text-muted">Replay</h2>
            {revealed ? (
              <div className="mt-3">
                <p className="font-stat text-3xl font-bold tabular-nums">{actual}/10</p>
                <p className="text-sm text-muted">Clutch AI scored {aiActual}/10 on this stage.</p>
                <button onClick={() => setRevealed(false)} className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Hide results
                </button>
              </div>
            ) : (
              <button
                onClick={() => setRevealed(true)}
                disabled={!complete}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-game border border-primary/60 px-3 py-2 text-sm text-primary hover:bg-primary/10 disabled:opacity-40"
              >
                <Eye className="h-4 w-4" aria-hidden /> Reveal real results
              </button>
            )}
          </section>
        )}
      </aside>

      <div className="flex flex-col gap-6">
        {/* Pick slots */}
        <div className="grid gap-4 md:grid-cols-[1fr_1.6fr_1fr]">
          {CATS.map(({ cat, label, hint }) => (
            <section key={cat} className="rounded-game border border-line bg-surface">
              <header className="flex items-baseline justify-between border-b border-line px-3 py-2">
                <h2 className="font-display text-lg font-bold">{label}</h2>
                <span className="text-xs text-muted">{hint}</span>
              </header>
              <ul className={cn("grid gap-1.5 p-2", cat === "advance" && "sm:grid-cols-2")}>
                {Array.from({ length: SWISS_SLOTS[cat] }, (_, i) => picks[cat][i]).map((id, i) =>
                  id ? (
                    <li
                      key={id}
                      className={cn(
                        "flex items-center gap-2 rounded-game border px-2 py-1.5",
                        revealed ? (hit(cat, id) ? "border-win/60 bg-win/10" : "border-loss/50 bg-loss/10") : "border-line bg-bg",
                      )}
                    >
                      {flags[id]}
                      <span className="min-w-0 flex-1 truncate text-sm">{name(id)}</span>
                      {bold.has(`${cat}|${id}`) && (
                        <span className="rounded bg-secondary/15 px-1 font-mono text-[9px] uppercase tracking-wider text-secondary">bold</span>
                      )}
                      {revealed ? (
                        <span className="flex items-center gap-1 font-mono text-[11px] text-muted">
                          {snapshot.results?.[id]}
                          {hit(cat, id) ? <Check className="h-3.5 w-3.5 text-win" aria-label="correct" /> : <X className="h-3.5 w-3.5 text-loss" aria-label="wrong" />}
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] tabular-nums text-muted">{pct(chance(cat, id))}</span>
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
        <section className="rounded-game border border-line bg-surface">
          <header className="border-b border-line px-3 py-2">
            <h2 className="font-display text-lg font-bold">All teams</h2>
            <p className="text-xs text-muted">Chance of each outcome. Click a button to move a team into that pick.</p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="font-mono text-[10px] uppercase tracking-widest text-muted">
                <tr className="text-left">
                  <th className="px-3 py-2 font-normal">Team</th>
                  <th className="px-2 py-2 text-right font-normal">3-0</th>
                  <th className="px-2 py-2 text-right font-normal">Adv</th>
                  <th className="px-2 py-2 text-right font-normal">0-3</th>
                  <th className="px-3 py-2 text-right font-normal">Pick</th>
                </tr>
              </thead>
              <tbody>
                {[...ids]
                  .sort((a, b) => chance("advance", b) + chance("threeZero", b) - chance("advance", a) - chance("threeZero", a))
                  .map((id) => {
                    const current = catOf(id);
                    return (
                      <tr key={id} className="border-t border-line">
                        <td className="px-3 py-1.5">
                          <span className="flex items-center gap-2">
                            {flags[id]}
                            {name(id)}
                          </span>
                        </td>
                        {CATS.map(({ cat }) => (
                          <td key={cat} className="px-2 py-1.5 text-right font-mono text-xs tabular-nums text-muted">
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
                                    "w-10 rounded border px-1 py-0.5 font-mono text-[11px]",
                                    active ? "border-primary bg-primary text-bg" : "border-line text-muted hover:text-fg",
                                    "disabled:cursor-not-allowed disabled:opacity-30",
                                  )}
                                >
                                  {short}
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

function Stat({ label, value, note, accent }: { label: string; value: string; note?: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right">
        <span className={cn("font-stat text-xl font-bold tabular-nums", accent && "text-accent")}>{value}</span>
        {note && <span className="block text-[11px] text-muted">{note}</span>}
      </dd>
    </div>
  );
}
