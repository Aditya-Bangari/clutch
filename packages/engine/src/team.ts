/**
 * Team profile stats, derived only from series results (what the PandaScore
 * free plan gives us): form, records by tier and format, map record,
 * deciders, upsets vs Clutch's pre-match win probability, head-to-head and
 * event placements. Pure functions — the web app feeds them live matches.
 */
import type { Tier } from "./elo";

export interface TeamRef {
  id: string;
  name: string;
  acronym: string;
  country: string | null;
  logo: string | null;
}

export interface TeamMatch {
  id: string;
  startsAt: string;
  opponent: TeamRef;
  /** null = no result (draw, cancelled) */
  won: boolean | null;
  scoreFor: number;
  scoreAgainst: number;
  bestOf: number;
  tier: Tier;
  /** Stage label from the match name, e.g. "Grand Final", "Round 5". "" if none. */
  stage: string;
  /** Event = league + season, e.g. "PGL Major Singapore 2026". */
  event: { id: string; name: string };
  /** Played maps in order (winner side + length). Empty for forfeits. */
  maps: { won: boolean; lengthSec: number | null }[];
  forfeit: boolean;
  /** Clutch's win probability for this team before the match, if we had one. */
  pWin: number | null;
}

export interface WL {
  w: number;
  l: number;
}

export interface EventResult {
  event: TeamMatch["event"];
  record: WL;
  /** "Champion", "Runner-up", "3rd", "Out in Semifinal", … or null if still going / unknown. */
  placement: string | null;
  tier: Tier;
  lastPlayed: string;
}

export interface HeadToHead {
  opponent: TeamRef;
  record: WL;
  lastPlayed: string;
}

export interface TeamSummary {
  series: WL;
  maps: WL;
  /** Newest first. */
  form: ("W" | "L")[];
  streak: { kind: "W" | "L"; n: number } | null;
  byTier: { tier: "s" | "a" | "b" | "lower"; record: WL }[];
  byFormat: { bestOf: number; record: WL }[];
  /** Series that went the distance (e.g. 2-1 in a Bo3). */
  deciders: WL;
  /** Clean sweeps in Bo3+: won 2-0 / lost 0-2. */
  sweeps: { for: number; against: number };
  avgMapMinutes: number | null;
  upsets: {
    /** Won as Clutch's underdog (pWin < 0.5). */
    underdog: WL;
    /** Record when Clutch had them as favourite. */
    favourite: WL;
    /** Biggest win: lowest pre-match win probability. */
    biggest: TeamMatch | null;
  };
  /** Record vs teams in `top` (e.g. Clutch top 10). */
  vsTop: WL;
  h2h: HeadToHead[];
  events: EventResult[];
}

const add = (r: WL, won: boolean) => (won ? r.w++ : r.l++);
const wl = (): WL => ({ w: 0, l: 0 });

export const winRate = (r: WL): number | null => (r.w + r.l ? r.w / (r.w + r.l) : null);

/** "Semifinal 2" → "Semifinal", "Lower Bracket Round 1 Match 1" → "Lower Bracket Round 1". */
export function normaliseStage(stage: string): string {
  return stage
    .replace(/\s+Match\s+\d+$/i, "")
    .replace(/^((?:upper|lower)?\s*bracket\s+)?(quarterfinal|semifinal|final)\s*\d+$/i, "$1$2")
    .replace(/^(quarterfinal|semifinal)\s+\d+$/i, "$1")
    .trim();
}

export function placementOf(last: TeamMatch): string | null {
  const s = last.stage.toLowerCase();
  if (last.won === null) return null;
  if (/^grand\s*final/.test(s)) return last.won ? "Champion" : "Runner-up";
  if (/3rd\s*place|third\s*place/.test(s)) return last.won ? "3rd" : "4th";
  if (!last.won) return last.stage ? `Out in ${normaliseStage(last.stage)}` : "Eliminated";
  return null;
}

export function summariseTeam(matches: readonly TeamMatch[], opts: { top?: ReadonlySet<string> } = {}): TeamSummary {
  const done = [...matches].filter((m) => m.won !== null).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  const series = wl();
  const maps = wl();
  const tiers = { s: wl(), a: wl(), b: wl(), lower: wl() };
  const formats = new Map<number, WL>();
  const deciders = wl();
  const sweeps = { for: 0, against: 0 };
  const underdog = wl();
  const favourite = wl();
  const vsTop = wl();
  let biggest: TeamMatch | null = null;
  let mapSec = 0;
  let mapTimed = 0;
  const h2h = new Map<string, HeadToHead>();
  const events = new Map<string, { matches: TeamMatch[] }>();

  for (const m of done) {
    const won = m.won!;
    add(series, won);
    const t = m.tier === "s" || m.tier === "a" || m.tier === "b" ? m.tier : "lower";
    add(tiers[t], won);
    if (!formats.has(m.bestOf)) formats.set(m.bestOf, wl());
    add(formats.get(m.bestOf)!, won);

    if (!m.forfeit) {
      maps.w += m.scoreFor;
      maps.l += m.scoreAgainst;
      if (m.bestOf > 1 && m.scoreFor + m.scoreAgainst === m.bestOf) add(deciders, won);
      if (m.bestOf >= 3) {
        const need = Math.ceil(m.bestOf / 2);
        if (m.scoreFor === need && m.scoreAgainst === 0) sweeps.for++;
        if (m.scoreAgainst === need && m.scoreFor === 0) sweeps.against++;
      }
      for (const g of m.maps) {
        if (g.lengthSec && g.lengthSec > 600 && g.lengthSec < 3 * 3600) {
          mapSec += g.lengthSec;
          mapTimed++;
        }
      }
    }

    if (m.pWin !== null) {
      if (m.pWin < 0.5) {
        add(underdog, won);
        if (won && (!biggest || m.pWin < biggest.pWin!)) biggest = m;
      } else add(favourite, won);
    }
    if (opts.top?.has(m.opponent.id)) add(vsTop, won);

    const h = h2h.get(m.opponent.id) ?? { opponent: m.opponent, record: wl(), lastPlayed: m.startsAt };
    add(h.record, won);
    h2h.set(m.opponent.id, h);

    const e = events.get(m.event.id) ?? { matches: [] };
    e.matches.push(m);
    events.set(m.event.id, e);
  }

  const form = done.slice(0, 10).map((m) => (m.won ? "W" : "L") as "W" | "L");
  let streak: TeamSummary["streak"] = null;
  if (form.length) {
    let n = 0;
    while (n < done.length && (done[n]!.won ? "W" : "L") === form[0]) n++;
    streak = { kind: form[0]!, n };
  }

  return {
    series,
    maps,
    form,
    streak,
    byTier: (["s", "a", "b", "lower"] as const).map((tier) => ({ tier, record: tiers[tier] })).filter((x) => x.record.w + x.record.l > 0),
    byFormat: [...formats].sort((a, b) => a[0] - b[0]).map(([bestOf, record]) => ({ bestOf, record })),
    deciders,
    sweeps,
    avgMapMinutes: mapTimed ? mapSec / mapTimed / 60 : null,
    upsets: { underdog, favourite, biggest },
    vsTop,
    h2h: [...h2h.values()].sort((a, b) => b.record.w + b.record.l - (a.record.w + a.record.l) || Date.parse(b.lastPlayed) - Date.parse(a.lastPlayed)),
    events: [...events.values()].map(({ matches: ms }) => {
      // ms is newest first
      const record = wl();
      for (const m of ms) add(record, m.won!);
      return { event: ms[0]!.event, record, placement: placementOf(ms[0]!), tier: ms[0]!.tier, lastPlayed: ms[0]!.startsAt };
    }),
  };
}
