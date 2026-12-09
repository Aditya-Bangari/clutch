import { createClutchAgent, createDataSource, createDevModeStream, type ClutchKnowledge } from "@clutch/agent";
import type { SwissEventSnapshot } from "@clutch/engine";
import { createAgentUIStreamResponse, createUIMessageStreamResponse } from "ai";
import { RATINGS } from "@/lib/ratings";
import pickemJson from "@/data/events/pgl-singapore-2026-stage3.json";

// Real CS2 data from PandaScore when PANDASCORE_TOKEN is set; fictional
// seed data otherwise. Created once per server instance so the PandaScore
// response cache is shared across requests.
const source = createDataSource();
// Clutch's own numbers: the same snapshots the team pages and builder use.
const knowledge: ClutchKnowledge = { ratings: RATINGS, pickem: pickemJson as unknown as SwissEventSnapshot };
const agent = createClutchAgent(source, knowledge);

export async function POST(request: Request) {
  const { messages } = await request.json();

  // No Claude key: dev mode runs the tools directly (no LLM) so the whole
  // tool layer can be tried end-to-end for free.
  if (!process.env.ANTHROPIC_API_KEY) {
    return createUIMessageStreamResponse({ stream: createDevModeStream(source, knowledge, messages) });
  }

  return createAgentUIStreamResponse({
    agent,
    uiMessages: messages,
  });
}
