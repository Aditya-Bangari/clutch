import { anthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { ToolLoopAgent, isStepCount, type InferAgentUIMessage } from "ai";
import type { EsportsDataSource } from "./data/source";
import type { ClutchKnowledge } from "./knowledge";
import { CLUTCH_SYSTEM_PROMPT } from "./prompts/system";
import { createBuildPickEmTool } from "./tools/build-pickem";
import { createGetTeamResultsTool } from "./tools/get-team-results";
import { createGetUpcomingMatchesTool } from "./tools/get-upcoming-matches";
import { createRatingTools } from "./tools/ratings";
import { createTeamProfileTool } from "./tools/team-profile";

/** Change the model in one place (or via CLUTCH_MODEL). */
export const DEFAULT_MODEL = "claude-opus-5-5";

export function createTools(source: EsportsDataSource, knowledge: ClutchKnowledge) {
  return {
    getUpcomingMatches: createGetUpcomingMatchesTool(source),
    getTeamResults: createGetTeamResultsTool(source),
    ...createRatingTools(knowledge),
    getTeamProfile: createTeamProfileTool(source, knowledge),
    buildPickEm: createBuildPickEmTool(knowledge),
  };
}

export function createClutchAgent(source: EsportsDataSource, knowledge: ClutchKnowledge) {
  return new ToolLoopAgent({
    model: anthropic(process.env.CLUTCH_MODEL || DEFAULT_MODEL),
    instructions: CLUTCH_SYSTEM_PROMPT,
    tools: createTools(source, knowledge),
    // Room for a plan → several lookups → rebuild → explain loop
    stopWhen: isStepCount(10),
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
