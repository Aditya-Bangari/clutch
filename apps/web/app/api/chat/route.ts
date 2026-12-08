import { createClutchAgent, SeedDataSource } from "@clutch/agent";
import { createAgentUIStreamResponse } from "ai";

// Day 1: fictional seed data. Day 2 swaps in PandaScore behind the same interface.
const agent = createClutchAgent(new SeedDataSource());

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
