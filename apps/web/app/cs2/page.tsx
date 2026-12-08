import type { Metadata } from "next";
import { Chat } from "@/components/chat";
import { GameShell } from "@/components/game-shell";

export const metadata: Metadata = { title: "CS2 · Clutch" };

export default function Cs2Page() {
  return (
    <GameShell game="cs2">
      <Chat
        suggestions={[
          "What CS2 matches are coming up?",
          "When does Aurora Wolves play next?",
          "What are the odds on the next match?",
        ]}
      />
    </GameShell>
  );
}
