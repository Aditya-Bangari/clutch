import { createClutchAgent, createDataSource } from "@clutch/agent";
import { createAgentUIStreamResponse } from "ai";

// Real CS2 data from PandaScore when PANDASCORE_TOKEN is set; fictional
// seed data otherwise. Created once per server instance so the PandaScore
// response cache is shared across requests.
const agent = createClutchAgent(createDataSource());

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json(
      {
        code: "missing_api_key",
        error: "ANTHROPIC_API_KEY is not set. Add it to apps/web/.env.local.",
      },
      { status: 503 },
    );
  }

  const { messages } = await request.json();

  return createAgentUIStreamResponse({
    agent,
    uiMessages: messages,
  });
}
