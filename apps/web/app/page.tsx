"use client";

import type { ClutchUIMessage } from "@clutch/agent";
import { useChat } from "@ai-sdk/react";
import { useState } from "react";
import { describeChatError } from "@/lib/chat-error";

const SUGGESTIONS = [
  "What CS2 matches are coming up?",
  "When does Aurora Wolves play next?",
  "What are the odds on the next match?",
];

export default function ChatPage() {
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
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight">Clutch</h1>
        <p className="text-sm text-zinc-500">
          Your Pick&apos;Em co-pilot. By players, for players. No betting, ever.
        </p>
      </header>

      <section className="flex flex-1 flex-col gap-4 pb-32">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="rounded-full border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={message.role === "user" ? "self-end max-w-[85%]" : "self-start w-full"}
          >
            {message.parts.map((part, i) => {
              const key = `${message.id}-${i}`;
              switch (part.type) {
                case "text":
                  return (
                    <div
                      key={key}
                      className={
                        message.role === "user"
                          ? "rounded-2xl bg-zinc-900 px-4 py-2 text-white dark:bg-zinc-100 dark:text-zinc-900"
                          : "whitespace-pre-wrap leading-relaxed"
                      }
                    >
                      {part.text}
                    </div>
                  );
                case "tool-getUpcomingMatches":
                  // Raw tool trace for Day 1 — real MatchCards arrive on Day 5.
                  return (
                    <details
                      key={key}
                      className="my-2 rounded-lg border border-zinc-200 text-xs dark:border-zinc-800"
                    >
                      <summary className="cursor-pointer px-3 py-2 font-mono text-zinc-500">
                        🔧 getUpcomingMatches · {part.state}
                        {part.state === "output-available" &&
                          ` · ${part.output.matches.length} matches` +
                            (part.output.isSampleData ? " · sample data" : "")}
                      </summary>
                      <pre className="overflow-x-auto px-3 pb-3">
                        {JSON.stringify(
                          part.state === "output-available" ? part.output : part.input,
                          null,
                          2,
                        )}
                      </pre>
                    </details>
                  );
                default:
                  return null;
              }
            })}
          </div>
        ))}

        {status === "submitted" && <div className="text-sm text-zinc-500">Scouting…</div>}

        {errorInfo && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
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
        className="fixed inset-x-0 bottom-0 mx-auto w-full max-w-2xl bg-background px-4 pb-6 pt-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.currentTarget.value)}
          placeholder="Ask about matches, teams, pick'ems…"
          disabled={busy}
          className="w-full rounded-xl border border-zinc-300 bg-background px-4 py-3 shadow-lg outline-none focus:border-zinc-500 dark:border-zinc-700"
        />
      </form>
    </main>
  );
}
