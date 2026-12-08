"use client";

import type { ClutchUIMessage } from "@clutch/agent";
import { useChat } from "@ai-sdk/react";
import { ArrowUp, Wrench } from "lucide-react";
import { useState } from "react";
import { describeChatError } from "@/lib/chat-error";

type ToolPart = Extract<ClutchUIMessage["parts"][number], { type: `tool-${string}` }>;

const SOURCE_LABEL: Record<string, string> = {
  pandascore: "Source: PandaScore",
  seed: "sample data",
};

function ToolTrace({ part }: { part: ToolPart }) {
  const name = part.type.slice("tool-".length);
  let summary = "";
  if (part.state === "output-available") {
    const out = part.output;
    const count = "matches" in out ? `${out.matches.length} matches` : `${out.results.length} results`;
    summary = ` · ${count} · ${SOURCE_LABEL[out.source] ?? out.source}`;
  }
  return (
    <details className="my-2 rounded-game border border-line bg-surface text-xs">
      <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 font-mono text-muted">
        <Wrench className="h-3.5 w-3.5 text-primary" aria-hidden />
        {name} · {part.state}
        {summary}
      </summary>
      <pre className="overflow-x-auto px-3 pb-3 text-muted">
        {part.state === "output-error"
          ? part.errorText
          : JSON.stringify(part.state === "output-available" ? part.output : part.input, null, 2)}
      </pre>
    </details>
  );
}

export function Chat({ suggestions }: { suggestions: string[] }) {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error, regenerate } = useChat<ClutchUIMessage>();
  const busy = status === "submitted" || status === "streaming";
  const errorInfo = error ? describeChatError(error) : null;

  function send(text: string) {
    if (!text.trim() || busy) return;
    sendMessage({ text });
    setInput("");
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4">
      <section className="flex flex-1 flex-col gap-4 pb-36 pt-8">
        {messages.length === 0 && (
          <div className="mt-6">
            <h1 className="font-title text-3xl font-bold tracking-wide">What are we scouting?</h1>
            <p className="mt-2 text-sm text-muted">
              Ask about upcoming matches, teams and form. Pick&apos;Em builder lands soon.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-game border border-line bg-surface px-3 py-2 text-sm text-fg transition hover:border-primary hover:text-primary"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={message.role === "user" ? "max-w-[85%] self-end" : "w-full self-start"}
          >
            {message.parts.map((part, i) => {
              const key = `${message.id}-${i}`;
              switch (part.type) {
                case "text":
                  return message.role === "user" ? (
                    <div key={key} className="rounded-game bg-primary px-4 py-2 font-medium text-primary-fg">
                      {part.text}
                    </div>
                  ) : (
                    <div key={key} className="whitespace-pre-wrap leading-relaxed">
                      {part.text}
                    </div>
                  );
                case "tool-getUpcomingMatches":
                case "tool-getTeamResults":
                  // Raw tool trace for now — real cards arrive on Day 5.
                  return <ToolTrace key={key} part={part} />;
                default:
                  return null;
              }
            })}
          </div>
        ))}

        {status === "submitted" && <div className="font-mono text-sm text-muted">Scouting…</div>}

        {errorInfo && (
          <div role="alert" className="rounded-game border border-loss/40 bg-loss/10 p-3 text-sm text-loss">
            <p className="font-medium">{errorInfo.title}</p>
            {errorInfo.detail && <p className="mt-1 opacity-80">{errorInfo.detail}</p>}
            <button className="mt-2 underline" onClick={() => regenerate()}>
              Retry
            </button>
          </div>
        )}
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="fixed inset-x-0 bottom-0 mx-auto w-full max-w-3xl bg-gradient-to-t from-bg from-60% to-transparent px-4 pb-6 pt-6"
      >
        <div className="flex items-center gap-2 rounded-game border border-line bg-surface p-1.5 pl-4 shadow-2xl focus-within:border-primary">
          <input
            value={input}
            onChange={(e) => setInput(e.currentTarget.value)}
            placeholder="Ask about matches, teams, pick'ems…"
            disabled={busy}
            className="flex-1 bg-transparent py-2 text-fg outline-none placeholder:text-muted"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="grid h-9 w-9 place-items-center rounded-game bg-primary text-primary-fg transition disabled:opacity-40"
          >
            <ArrowUp className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </form>
    </div>
  );
}
