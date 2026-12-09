import { tool } from "ai";
import { z } from "zod";
import { findRatedTeams, pastWinProb, rankedTeams, summariseTeam, winProb, winRate, type WL } from "@clutch/engine";
import type { EsportsDataSource } from "../data/source";
import { getTeamProfile } from "../data/pandascore/team-profile";
import { pct, type ClutchKnowledge } from "../knowledge";

export const getTeamProfileInput = z.object({
  team: z.string().min(1).describe("Team name, e.g. 'FURIA'."),
});

const rec = (r: WL) => ({ won: r.w, lost: r.l, winPct: winRate(r) === null ? null : pct(winRate(r)!) });

export async function runGetTeamProfile(
  source: EsportsDataSource,
  k: ClutchKnowledge,
  input: z.input<typeof getTeamProfileInput>,
  now = Date.now(),
) {
  const { team: query } = getTeamProfileInput.parse(input);
  const rated = findRatedTeams(k.ratings, query, 1)[0];
  const id = rated?.id ?? (await source.findTeams("cs2", query))[0]?.id;
  if (!id || !/^ps-\d+$/.test(id)) return { found: false as const, note: `No CS2 team found matching "${query}".` };

  const ranking = rated && {
    rank: rated.rank,
    rating: rated.rating,
    rating12MonthsAgo: rated.history[0]?.[1] ?? null,
    ranksGained3Months: rankedTeams(k.ratings).find((t) => t.id === id)?.moved ?? null,
  };
  const profile = await getTeamProfile(Number(id.slice(3)), k.env ?? process.env, now);
  if (!profile) {
    return {
      found: true as const,
      team: { id, name: rated?.name ?? query },
      ranking,
      note: "Live profile unavailable (no PandaScore access), only Clutch's rating is shown.",
      source: "Source: PandaScore",
    };
  }

  const past = profile.past.map((m) => ({ ...m, pWin: pastWinProb(k.ratings, m.id, id) }));
  const top10 = new Set(rankedTeams(k.ratings).slice(0, 10).map((t) => t.id));
  const s = summariseTeam(past, { top: top10 });
  const big = s.upsets.biggest;

  return {
    found: true as const,
    team: { id, name: profile.team.name, country: profile.team.country },
    ranking,
    roster: profile.team.players.map((p) => ({ nickname: p.nickname, country: p.country, age: p.age })),
    rosterNote: "As listed by PandaScore; may include coaches.",
    last12Months: {
      series: rec(s.series),
      maps: rec(s.maps),
      formNewestFirst: s.form.join(""),
      streak: s.streak && `${s.streak.n}${s.streak.kind}`,
      vsClutchTop10: rec(s.vsTop),
      deciders: rec(s.deciders),
      sweeps: { won2to0: s.sweeps.for, lost0to2: s.sweeps.against },
      byTier: s.byTier.filter((t) => t.record.w + t.record.l > 0).map((t) => ({ tier: t.tier, ...rec(t.record) })),
      byFormat: s.byFormat.map((f) => ({ bestOf: f.bestOf, ...rec(f.record) })),
      asUnderdog: rec(s.upsets.underdog),
      asFavourite: rec(s.upsets.favourite),
      biggestUpset: big && {
        opponent: big.opponent.name,
        score: `${big.scoreFor}-${big.scoreAgainst}`,
        clutchWinPctBefore: big.pWin === null ? null : pct(big.pWin),
        event: big.event.name,
        date: big.startsAt.slice(0, 10),
      },
      avgMapMinutes: s.avgMapMinutes,
    },
    headToHead: s.h2h.slice(0, 5).map((h) => ({ opponent: h.opponent.name, ...rec(h.record) })),
    recentEvents: s.events.slice(0, 6).map((e) => ({ event: e.event.name, tier: e.tier, placement: e.placement, ...rec(e.record) })),
    upcoming: profile.upcoming.slice(0, 5).map((m) => {
      const p = m.opponent ? winProb(k.ratings, id, m.opponent.id, m.bestOf) : null;
      return { opponent: m.opponent?.name ?? "TBD", startsAt: m.startsAt, bestOf: m.bestOf, event: m.event, stage: m.stage, clutchWinPct: p === null ? null : pct(p) };
    }),
    notAvailable: "Player stats, rounds (pistol/eco/force buys), utility and map names need PandaScore's paid stats plan.",
    source: "Source: PandaScore",
  };
}

export function createTeamProfileTool(source: EsportsDataSource, k: ClutchKnowledge) {
  return tool({
    description:
      "Deep profile of one CS2 team over the last 12 months: Clutch rank and rating trend, roster, series/map records, form, " +
      "records by tier and Bo format, deciders, upsets vs Clutch's predictions, head-to-head, event placements and upcoming " +
      "matches with win probabilities. Use when the user asks about a specific team in any depth.",
    inputSchema: getTeamProfileInput,
    execute: (input) => runGetTeamProfile(source, k, input),
  });
}
