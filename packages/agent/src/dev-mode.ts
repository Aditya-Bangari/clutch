import { createUIMessageStream, type UIMessage } from "ai";
import type { EsportsDataSource } from "./data/source";
import { runGetTeamResults } from "./tools/get-team-results";
import { runGetUpcomingMatches } from "./tools/get-upcoming-matches";

/**
 * DEV MODE — no LLM. Used when ANTHROPIC_API_KEY isn't set, so the real data
 * tools can be exercised end-to-end through the chat UI for free. A few regex
 * rules pick the tool; the reply text is templated. Not a substitute for the
 * agent: it can't reason, combine tools, or handle anything off-script.
 */

export type DevModePlan =
  | { kind: "tool"; tool: "getTeamResults"; input: { team: string } }
  | { kind: "tool"; tool: "getUpcomingMatches"; input: { team?: string } }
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
  const team = extractTeam(text);
  const wantsForm = /\b(form|doing|results?|record|recent|lately|last)\b/i.test(text);
  if (team && wantsForm) return { kind: "tool", tool: "getTeamResults", input: { team } };
  if (/\b(upcoming|coming up|next|schedule|play|matches|today|tomorrow|week)\b/i.test(text)) {
    return { kind: "tool", tool: "getUpcomingMatches", input: team ? { team } : {} };
  }
  if (team) return { kind: "tool", tool: "getTeamResults", input: { team } };
  return {
    kind: "text",
    text: "Dev mode only understands two things: \"What CS2 matches are coming up?\" and \"How has <team> been doing lately?\". Add ANTHROPIC_API_KEY for the full scout.",
  };
}

function lastUserText(messages: UIMessage[]): string {
  const last = [...messages].reverse().find((m) => m.role === "user");
  return (last?.parts ?? [])
    .flatMap((p) => (p.type === "text" ? [p.text] : []))
    .join(" ")
    .trim();
}

const SOURCE = { pandascore: "Source: PandaScore", seed: "fictional sample data", opendota: "Source: OpenDota" };

export function createDevModeStream(source: EsportsDataSource, messages: UIMessage[]) {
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
          const output =
            plan.tool === "getTeamResults"
              ? await runGetTeamResults(source, plan.input)
              : await runGetUpcomingMatches(source, plan.input);
          writer.write({ type: "tool-output-available", toolCallId, output });

          let summary: string;
          if ("record" in output) {
            const { wins, losses, draws } = output.record;
            summary = output.team
              ? `${output.team.name}, last ${output.results.length}: ${wins}W-${losses}L${draws ? `-${draws}D` : ""}.`
              : (output.note ?? "No results.");
          } else {
            summary = output.matches.length
              ? `${output.matches.length} upcoming matches. Next: ${output.matches[0]!.teamA.name} vs ${output.matches[0]!.teamB.name}.`
              : (output.note ?? "No upcoming matches.");
          }
          say("dev-text", `🛠 Dev mode (no Claude key) — raw tool data below. ${summary} (${SOURCE[output.source]})`);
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
