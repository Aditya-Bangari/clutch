import { createClutchAgent, createDataSource, createDevModeStream } from "@clutch/agent";
import { createAgentUIStreamResponse, createUIMessageStreamResponse } from "ai";

// Real CS2 data from PandaScore when PANDASCORE_TOKEN is set; fictional
// seed data otherwise. Created once per server instance so the PandaScore
// response cache is shared across requests.
const source = createDataSource();
const agent = createClutchAgent(source);

export async function POST(request: Request) {
  const { messages } = await request.json();

  // No Claude key: dev mode runs the data tools directly (no LLM) so the
  // data layer can be tried end-to-end for free.
  if (!process.env.ANTHROPIC_API_KEY) {
    return createUIMessageStreamResponse({ stream: createDevModeStream(source, messages) });
  }

  return createAgentUIStreamResponse({
    agent,
    uiMessages: messages,
  });
}
