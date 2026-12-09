import type { Metadata } from "next";
import { Chat } from "@/components/chat";
import { GameShell } from "@/components/game-shell";

export const metadata: Metadata = { title: "Scout · CS2 · Clutch" };

export default function ScoutPage() {
  return (
    <GameShell game="cs2">
      <Chat
        devMode={!process.env.ANTHROPIC_API_KEY}
        suggestions={
          process.env.ANTHROPIC_API_KEY
            ? [
                "Build me a spicy Pick'Em but keep Vitality safe",
                "Vitality vs MOUZ in a Bo3: who wins?",
                "Scout FURIA for me",
                "Who are the top 10 right now?",
              ]
            : ["Build me a spicy Pick'Em", "Vitality vs MOUZ", "Tell me about FURIA", "Top 10"]
        }
      />
    </GameShell>
  );
}
