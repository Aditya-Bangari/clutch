import { APICallError } from "ai";

export type ChatErrorInfo = {
  title: string;
  detail?: string;
};

/** Turns a useChat error into a message a player (or we, in dev) can act on. */
export function describeChatError(error: Error): ChatErrorInfo {
  if (APICallError.isInstance(error)) {
    let code: string | undefined;
    try {
      code = JSON.parse(error.responseBody ?? "")?.code;
    } catch {
      // non-JSON body — fall through to the generic message
    }

    if (code === "missing_api_key") {
      return {
        title: "Clutch isn't connected to Claude yet.",
        detail: "Add ANTHROPIC_API_KEY to apps/web/.env.local, then retry.",
      };
    }
    if (error.statusCode === 429) {
      return { title: "Too many requests — give it a few seconds." };
    }
  }

  return { title: "Something went wrong." };
}
