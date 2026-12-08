import type { Metadata } from "next";
import type { CSSProperties } from "react";

/** Design lab: colour palettes on real Clutch UI. Not linked from the site. */
export const metadata: Metadata = { title: "Lab · Colours", robots: { index: false } };

type P = { id: string; name: string; why: string; bg: string; surface: string; line: string; fg: string; muted: string; primary: string; primaryFg: string; secondary: string; accent: string };

const PALETTES: P[] = [
  { id: "1a", name: "T/CT, accent fixed", why: "Current amber + steel blue; accent moved off green (green = correct) to hot pink.", bg: "#0b0e13", surface: "#11161e", line: "#1f2733", fg: "#e6ebf2", muted: "#8796ab", primary: "#f0a33c", primaryFg: "#14100a", secondary: "#5b9bd5", accent: "#f472b6" },
  { id: "1b", name: "T/CT, hotter", why: "Molten's energy, our own hue: a hotter amber (not FACEIT's orange), CT blue, violet accent.", bg: "#0b0d11", surface: "#12151b", line: "#222731", fg: "#ecedf1", muted: "#8b92a3", primary: "#ff8a1f", primaryFg: "#1a0c02", secondary: "#5b9bd5", accent: "#a78bfa" },
  { id: "1", name: "T-side / CT-side (current)", why: "Amber + steel blue: CS2's own two sides. Instantly 'CS' without any Valve art.", bg: "#0b0e13", surface: "#11161e", line: "#1f2733", fg: "#e6ebf2", muted: "#8796ab", primary: "#f0a33c", primaryFg: "#14100a", secondary: "#5b9bd5", accent: "#34d399" },
  { id: "2", name: "Volt", why: "Electric lime + violet. Loud, energetic, stands out in a feed full of red/blue esports brands.", bg: "#0a0b0d", surface: "#121418", line: "#22252c", fg: "#eef0f3", muted: "#8b909c", primary: "#c6f432", primaryFg: "#10140a", secondary: "#8b5cf6", accent: "#22d3ee" },
  { id: "3", name: "Ice", why: "Cyan + amber. Cool, precise, 'data you can trust', with warm highlights.", bg: "#080c12", surface: "#0f1620", line: "#1c2633", fg: "#e4edf5", muted: "#7f93a8", primary: "#38bdf8", primaryFg: "#04121c", secondary: "#f59e0b", accent: "#f472b6" },
  { id: "4", name: "Plasma", why: "Violet + teal. Premium, a bit AI-product. Least 'gaming'.", bg: "#0b0a10", surface: "#14121c", line: "#25212f", fg: "#ece9f5", muted: "#8f89a3", primary: "#a78bfa", primaryFg: "#120c22", secondary: "#2dd4bf", accent: "#fbbf24" },
  { id: "5", name: "Molten", why: "Orange-red + gold. Hype, broadcast energy. Careful: close to betting-site vibes.", bg: "#0d0a09", surface: "#171210", line: "#2a211d", fg: "#f3ebe6", muted: "#a2928a", primary: "#ff5a1f", primaryFg: "#1a0802", secondary: "#facc15", accent: "#60a5fa" },
];

const PICKS: [string, string, number, "hit" | "miss" | null, boolean][] = [
  ["MOUZ", "3-0", 35, "hit", false],
  ["Vitality", "ADV", 54, "hit", false],
  ["Aurora Gaming", "ADV", 41, "miss", true],
  ["Legacy", "0-3", 33, null, false],
];

export default function ColorLab() {
  return (
    <main className="min-h-full bg-black px-4 py-12 text-white">
      <div className="mx-auto max-w-6xl">
        <h1 className="font-display text-2xl font-bold">Colour lab</h1>
        <p className="mt-1 text-sm text-neutral-400">Primary = buttons, selection, brand. Secondary = supporting info, links, 2nd data series. Accent = highlights (bold picks, live, wins).</p>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {PALETTES.map((p) => (
            <section
              key={p.id}
              style={{ background: p.bg, borderColor: p.line, color: p.fg } as CSSProperties}
              className="rounded-xl border p-6"
            >
              <div className="flex items-center justify-between">
                <p className="font-mono text-[11px] uppercase tracking-[0.3em]" style={{ color: p.primary }}>
                  {p.id} · {p.name}
                </p>
                <div className="flex gap-1.5">
                  {[["P", p.primary], ["S", p.secondary], ["A", p.accent]].map(([l, c]) => (
                    <span key={l} title={c} className="grid h-7 w-7 place-items-center rounded-md font-mono text-[10px] font-bold" style={{ background: c, color: p.bg }}>
                      {l}
                    </span>
                  ))}
                </div>
              </div>
              <p className="mt-1 text-xs" style={{ color: p.muted }}>{p.why}</p>

              <h2 className="mt-5 font-title text-3xl font-bold tracking-tight">PGL Major Singapore 2026</h2>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button className="rounded-md px-4 py-2 font-display text-sm font-bold" style={{ background: p.primary, color: p.primaryFg }}>Build my picks</button>
                <div className="inline-flex rounded-md border p-1 text-sm" style={{ borderColor: p.line, background: p.surface }}>
                  <span className="rounded px-3 py-1" style={{ color: p.muted }}>Safe</span>
                  <span className="rounded px-3 py-1 font-semibold" style={{ background: p.primary, color: p.primaryFg }}>Balanced</span>
                  <span className="rounded px-3 py-1" style={{ color: p.muted }}>Spicy</span>
                </div>
                <a className="text-sm underline underline-offset-4" style={{ color: p.secondary }}>How it works →</a>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                {[["Expected", "4.0/10", p.fg], ["5+ correct", "36%", p.fg], ["Beat the AI", "36%", p.accent]].map(([l, v, c]) => (
                  <div key={l} className="rounded-md border p-3" style={{ borderColor: p.line, background: p.surface }}>
                    <p className="text-xs" style={{ color: p.muted }}>{l}</p>
                    <p className="mt-1 font-stat text-2xl font-bold tabular-nums" style={{ color: c }}>{v}</p>
                  </div>
                ))}
              </div>

              <ul className="mt-3 grid gap-1.5">
                {PICKS.map(([team, cat, chance, res, bold]) => (
                  <li
                    key={team}
                    className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm"
                    style={{
                      borderColor: res === "hit" ? "#34d39999" : res === "miss" ? "#f8717180" : p.line,
                      background: res === "hit" ? "#34d3991a" : res === "miss" ? "#f871711a" : p.surface,
                    }}
                  >
                    <span className="w-10 font-display font-bold" style={{ color: p.primary }}>{cat}</span>
                    <span className="flex-1">{team}</span>
                    {bold && (
                      <span className="rounded px-1.5 font-mono text-[9px] uppercase tracking-wider" style={{ background: p.accent + "26", color: p.accent }}>bold</span>
                    )}
                    <span className="relative h-1.5 w-20 overflow-hidden rounded-full" style={{ background: p.line }}>
                      <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${chance}%`, background: p.secondary }} />
                    </span>
                    <span className="w-8 text-right font-mono text-xs tabular-nums" style={{ color: p.muted }}>{chance}%</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px]" style={{ color: p.muted }}>Green/red for correct/wrong stay fixed across palettes (they mean the same thing everywhere).</p>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
