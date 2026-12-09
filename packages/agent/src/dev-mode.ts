import { createUIMessageStream, type UIMessage } from "ai";
import type { EsportsDataSource } from "./data/source";
import type { ClutchKnowledge } from "./knowledge";
import { runBuildPickEm } from "./tools/build-pickem";
import { runGetTeamResults } from "./tools/get-team-results";
import { runGetUpcomingMatches } from "./tools/get-upcoming-matches";
import { runGetRankings, runGetWinProbability } from "./tools/ratings";
import { runGetTeamProfile } from "./tools/team-profile";

/**
 * DEV MODE — no LLM. Used when ANTHROPIC_API_KEY isn't set, so the real data
 * tools can be exercised end-to-end through the chat UI for free. A few regex
 * rules pick the tool; the reply text is templated. Not a substitute for the
 * agent: it can't reason, combine tools, or handle anything off-script.
 */

export type DevModePlan =
  | { kind: "tool"; tool: "getTeamResults"; input: { team: string } }
  | { kind: "tool"; tool: "getUpcomingMatches"; input: { team?: string } }
  | { kind: "tool"; tool: "getRankings"; input: { limit: number } }
  | { kind: "tool"; tool: "getWinProbability"; input: { teamA: string; teamB: string } }
  | { kind: "tool"; tool: "getTeamProfile"; input: { team: string } }
  | { kind: "tool"; tool: "buildPickEm"; input: { risk: "safe" | "balanced" | "spicy" } }
  | { kind: "text"; text: string };

const TEAM_PATTERNS: RegExp[] = [
  /how (?:has|have|is|are) (.+?) (?:been )?(?:doing|playing|looking)/i,
  /when (?:does|do|is|are|will) (.+?) (?:play|playing)/i,
  /(?:form|results?|record|matches|games) (?:for|of) (.+?)[?.!]*$/i,
  /^(.+?)(?:'s|’s|s') (?:recent |latest |last )?(?:form|results?|record|next match|matches)/i,
  /(?:next match|play next) (?:for|of) (.+?)[?.!]*$/i,
];

export function extractTeam(text: string): string | undefined {
  for (const re of TEAM_PATTERNS) {
    const m = re.exec(text.trim());
    const team = m?.[1]?.replace(/^(?:the|team)\s+/i, "").trim();
    if (team) return team;
  }
  return undefined;
}

export function planDevModeReply(text: string): DevModePlan {
  if (/\b(odds|bet|bets|betting|wager|bookmaker|stake)\b/i.test(text)) {
    return {
      kind: "text",
      text: "Clutch doesn't do betting — no odds, no tips. Ask about upcoming matches or a team's recent form for your Pick'Ems instead.",
    };
  }
  const risk = /\bspicy\b/i.test(text) ? "spicy" : /\bbalanced\b/i.test(text) ? "balanced" : "safe";
  if (/\b(pick'?\s?em|bracket|picks?)\b/i.test(text)) return { kind: "tool", tool: "buildPickEm", input: { risk } };
  const vs = /^(?:who (?:wins|would win)[,:]?\s*)?(.+?)\s+(?:vs\.?|versus|v)\s+(.+?)[?.!]*$/i.exec(text.trim());
  if (vs) return { kind: "tool", tool: "getWinProbability", input: { teamA: vs[1]!.trim(), teamB: vs[2]!.trim() } };
  if (/\b(rank(?:ing|ings)?|top \d+|best teams?)\b/i.test(text)) {
    return { kind: "tool", tool: "getRankings", input: { limit: Number(/top (\d+)/i.exec(text)?.[1] ?? 10) } };
  }
  const about = /(?:tell me about|profile (?:of|for)|scout)\s+(.+?)[?.!]*$/i.exec(text.trim());
  if (about) return { kind: "tool", tool: "getTeamProfile", input: { team: about[1]!.replace(/^(?:the|team)\s+/i, "") } };
  const team = extractTeam(text);
  const wantsForm = /\b(form|doing|results?|record|recent|lately|last)\b/i.test(text);
  if (team && wantsForm) return { kind: "tool", tool: "getTeamResults", input: { team } };
  if (/\b(upcoming|coming up|next|schedule|play|matches|today|tomorrow|week)\b/i.test(text)) {
    return { kind: "tool", tool: "getUpcomingMatches", input: team ? { team } : {} };
  }
  if (team) return { kind: "tool", tool: "getTeamResults", input: { team } };
  return {
    kind: "text",
    text: "Dev mode understands a few fixed phrasings: \"Top 10\", \"Vitality vs MOUZ\", \"Tell me about FURIA\", \"Build me a spicy Pick'Em\", \"What CS2 matches are coming up?\", \"How has <team> been doing lately?\". Add ANTHROPIC_API_KEY for the full scout.",
  };
}

function lastUserText(messages: UIMessage[]): string {
  const last = [...messages].reverse().find((m) => m.role === "user");
  return (last?.parts ?? [])
    .flatMap((p) => (p.type === "text" ? [p.text] : []))
    .join(" ")
    .trim();
}


/** One-line, templated summary of a tool result (dev mode can't reason). */
function summarise(plan: Extract<DevModePlan, { kind: "tool" }>, output: Record<string, unknown>): string {
  const o = output as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  switch (plan.tool) {
    case "getTeamResults":
      return o.team ? `${o.team.name}, last ${o.results.length}: ${o.record.wins}W-${o.record.losses}L.` : o.note;
    case "getUpcomingMatches":
      return o.matches.length ? `${o.matches.length} upcoming matches. Next: ${o.matches[0].teamA.name} vs ${o.matches[0].teamB.name}.` : o.note;
    case "getRankings":
      return `Clutch top ${o.teams.length}: ${o.teams.slice(0, 3).map((t: { name: string }) => t.name).join(", ")}…`;
    case "getWinProbability":
      return o.found ? `${o.teamA.name} ${o.teamA.winPct}% vs ${o.teamB.name} ${o.teamB.winPct}% (Bo${o.bestOf}).` : o.note;
    case "getTeamProfile":
      return o.found ? `${o.team.name}${o.ranking?.rank ? `, Clutch #${o.ranking.rank}` : ""}.` : o.note;
    case "buildPickEm":
      return o.ok ? `${o.risk.level} bracket: ${o.expectedCorrect} correct expected, ${o.vsClutchAI.beatPct}% to beat Clutch AI.` : o.note;
  }
}

async function runTool(plan: Extract<DevModePlan, { kind: "tool" }>, source: EsportsDataSource, k: ClutchKnowledge) {
  switch (plan.tool) {
    case "getTeamResults":
      return runGetTeamResults(source, plan.input);
    case "getUpcomingMatches":
      return runGetUpcomingMatches(source, plan.input);
    case "getRankings":
      return runGetRankings(k, plan.input);
    case "getWinProbability":
      return runGetWinProbability(k, plan.input);
    case "getTeamProfile":
      return runGetTeamProfile(source, k, plan.input);
    case "buildPickEm":
      return runBuildPickEm(k, plan.input);
  }
}

export function createDevModeStream(source: EsportsDataSource, knowledge: ClutchKnowledge, messages: UIMessage[]) {
  return createUIMessageStream({
    async execute({ writer }) {
      const say = (id: string, text: string) => {
        writer.write({ type: "text-start", id });
        writer.write({ type: "text-delta", id, delta: text });
        writer.write({ type: "text-end", id });
      };

      writer.write({ type: "start" });
      writer.write({ type: "start-step" });
      const plan = planDevModeReply(lastUserText(messages));

      if (plan.kind === "text") {
        say("dev-text", `🛠 Dev mode (no Claude key): ${plan.text}`);
      } else {
        const toolCallId = `dev-${crypto.randomUUID()}`;
        writer.write({ type: "tool-input-available", toolCallId, toolName: plan.tool, input: plan.input });
        try {
          const output = await runTool(plan, source, knowledge);
          writer.write({ type: "tool-output-available", toolCallId, output });
          say("dev-text", `🛠 Dev mode (no Claude key): raw tool result, no AI explanation. ${summarise(plan, output)}`);
        } catch (error) {
          writer.write({
            type: "tool-output-error",
            toolCallId,
            errorText: error instanceof Error ? error.message : String(error),
          });
        }
      }

      writer.write({ type: "finish-step" });
      writer.write({ type: "finish", finishReason: "stop" });
    },
    onError: (error) => (error instanceof Error ? error.message : "Dev mode failed."),
  });
}
