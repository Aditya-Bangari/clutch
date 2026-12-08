import { anthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { ToolLoopAgent, isStepCount, type InferAgentUIMessage } from "ai";
import type { EsportsDataSource } from "./data/source";
import { CLUTCH_SYSTEM_PROMPT } from "./prompts/system";
import { createGetTeamResultsTool } from "./tools/get-team-results";
import { createGetUpcomingMatchesTool } from "./tools/get-upcoming-matches";

/** Change the model in one place (or via CLUTCH_MODEL). */
export const DEFAULT_MODEL = "claude-opus-5-5";

export function createTools(source: EsportsDataSource) {
  return {
    getUpcomingMatches: createGetUpcomingMatchesTool(source),
    getTeamResults: createGetTeamResultsTool(source),
  };
}

export function createClutchAgent(source: EsportsDataSource) {
  return new ToolLoopAgent({
    model: anthropic(process.env.CLUTCH_MODEL || DEFAULT_MODEL),
    instructions: CLUTCH_SYSTEM_PROMPT,
    tools: createTools(source),
    stopWhen: isStepCount(8),
    providerOptions: {
      anthropic: {
        // Chat-style Q&A: low effort keeps latency and cost down.
        effort: "low",
        // If a safety classifier declines a turn, retry server-side on
        // Anthropic's recommended fallback model instead of failing.
        fallbacks: "default",
      } satisfies AnthropicLanguageModelOptions,
    },
  });
}

export type ClutchAgent = ReturnType<typeof createClutchAgent>;
export type ClutchUIMessage = InferAgentUIMessage<ClutchAgent>;
