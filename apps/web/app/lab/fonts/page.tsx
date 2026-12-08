import type { Metadata } from "next";
import {
  Barlow,
  Barlow_Condensed,
  Chakra_Petch,
  Geist,
  Geist_Mono,
  IBM_Plex_Mono,
  Inter,
  JetBrains_Mono,
  Oxanium,
  Space_Grotesk,
  Unbounded,
} from "next/font/google";

/** Design lab: font pairings on real Clutch content. Not linked from the site. */
export const metadata: Metadata = { title: "Lab · Fonts", robots: { index: false } };

const oxanium = Oxanium({ subsets: ["latin"], weight: ["600", "700"] });
const geist = Geist({ subsets: ["latin"] });
const geistMono = Geist_Mono({ subsets: ["latin"] });
const barlowC = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700", "800"] });
const barlow = Barlow({ subsets: ["latin"], weight: ["400", "500", "600"] });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"] });
const chakra = Chakra_Petch({ subsets: ["latin"], weight: ["600", "700"] });
const inter = Inter({ subsets: ["latin"] });
const unbounded = Unbounded({ subsets: ["latin"], weight: ["600", "800"] });
const spaceG = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"] });
const jbMono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"] });

const OPTIONS = [
  { id: "A", name: "Current: Oxanium + Geist", vibe: "Sci-fi HUD. Distinct, a bit generic at big sizes.", display: oxanium, body: geist, mono: geistMono, upper: false },
  { id: "B", name: "Barlow Condensed + Barlow", vibe: "Broadcast / scoreboard. Tall, punchy, fits lots of team names.", display: barlowC, body: barlow, mono: plexMono, upper: true },
  { id: "C", name: "Chakra Petch + Inter", vibe: "Angular, tactical. Gamer without being cartoonish.", display: chakra, body: inter, mono: jbMono, upper: false },
  { id: "D", name: "Unbounded + Inter", vibe: "Wide, loud, brand-forward. Big personality, needs short headlines.", display: unbounded, body: inter, mono: jbMono, upper: false },
  { id: "E", name: "Space Grotesk + Inter", vibe: "Clean tech-startup. Most 'product', least 'gaming'.", display: spaceG, body: inter, mono: jbMono, upper: false },
];

const PICKS = [
  ["MOUZ", "3-0", "35%"],
  ["Vitality", "Advance", "54%"],
  ["Natus Vincere", "Advance", "47%"],
  ["Legacy", "0-3", "33%"],
];

export default function FontLab() {
  return (
    <main className="min-h-full bg-[#0b0e13] px-4 py-12 text-[#e6ebf2]">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-semibold">Font lab</h1>
        <p className="mt-1 text-sm text-[#8796ab]">Same content, five pairings. Pick a letter.</p>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {OPTIONS.map((o) => (
            <section key={o.id} className={`${o.body.className} rounded-xl border border-white/10 bg-[#11161e] p-6`}>
              <p className={`${o.mono.className} text-[11px] uppercase tracking-[0.3em] text-[#f0a33c]`}>
                Option {o.id} · {o.name}
              </p>
              <p className="mt-1 text-xs text-[#8796ab]">{o.vibe}</p>

              <p className={`${o.mono.className} mt-6 text-[11px] uppercase tracking-[0.3em] text-[#8796ab]`}>
                Pick&apos;Em Builder · Stage 3
              </p>
              <h2 className={`${o.display.className} mt-1 text-4xl font-bold leading-tight tracking-tight ${o.upper ? "uppercase" : ""}`}>
                PGL Major Singapore 2026
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-[#b5bfce]">
                Pick a risk level, then tweak any pick by hand. Every number comes from 10,000 simulations of the stage.
              </p>

              <div className="mt-5 grid grid-cols-3 gap-3">
                {[
                  ["Expected", "4.2/10"],
                  ["5+ correct", "41%"],
                  ["Beat the AI", "36%"],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-lg border border-white/10 bg-[#0b0e13] p-3">
                    <p className="text-xs text-[#8796ab]">{l}</p>
                    <p className={`${o.display.className} mt-1 text-2xl font-bold tabular-nums`}>{v}</p>
                  </div>
                ))}
              </div>

              <ul className="mt-4 grid gap-1.5">
                {PICKS.map(([team, cat, p]) => (
                  <li key={team} className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#0b0e13] px-3 py-2">
                    <span className={`${o.display.className} w-16 text-sm font-bold ${o.upper ? "uppercase" : ""} text-[#f0a33c]`}>{cat}</span>
                    <span className="flex-1 text-sm font-medium">{team}</span>
                    <span className={`${o.mono.className} text-xs tabular-nums text-[#8796ab]`}>{p}</span>
                  </li>
                ))}
              </ul>

              <button className={`${o.display.className} mt-4 rounded-lg bg-[#f0a33c] px-4 py-2 text-sm font-bold text-[#14100a] ${o.upper ? "uppercase tracking-wide" : ""}`}>
                Build my picks
              </button>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
