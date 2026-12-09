import type { Metadata } from "next";
import { Chat } from "@/components/chat";
import { GameShell } from "@/components/game-shell";

export const metadata: Metadata = { title: "Scout chat · CS2 · Clutch" };

// Suggest teams that exist in whichever data source is live.
const team = process.env.PANDASCORE_TOKEN ? "Vitality" : "Aurora Wolves";

export default function Cs2Page() {
  return (
    <GameShell game="cs2">
      <Chat
        suggestions={[
          "What CS2 matches are coming up?",
          `How has ${team} been doing lately?`,
          "What are the odds on the next match?",
        ]}
      />
    </GameShell>
  );
}
