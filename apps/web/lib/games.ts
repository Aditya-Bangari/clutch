import type { Game } from "@clutch/agent";
import { Crosshair, Crown, Zap, type LucideIcon } from "lucide-react";
import type { StaticImageData } from "next/image";
import ak47Hero from "@/assets/hero/ak47-v6.png";

export type GameStatus = "live" | "soon" | "later";

export type GameEntry = {
  id: Game;
  name: string;
  status: GameStatus;
  tagline: string;
  /** Placeholder icon until the real hero art lands (Phase 3). */
  icon: LucideIcon;
  href?: `/${Game}`;
  /** Hero render shown on the featured card (our own Blender art, see assets/3d). */
  hero?: { src: StaticImageData; alt: string };
};

export const GAMES: GameEntry[] = [
  {
    id: "cs2",
    name: "CS2",
    status: "live",
    tagline: "Swiss-stage pick'ems, team form and win probability.",
    icon: Crosshair,
    href: "/cs2",
    hero: { src: ak47Hero, alt: "Gold and walnut rifle with engraved panels" },
  },
  {
    id: "dota2",
    name: "Dota 2",
    status: "soon",
    tagline: "Pick'ems for the biggest events. Coming soon.",
    icon: Crown,
    href: "/dota2",
  },
  {
    id: "valorant",
    name: "Valorant",
    status: "later",
    tagline: "VCT pick'ems.",
    icon: Zap,
  },
];

export const STATUS_LABEL: Record<GameStatus, string> = {
  live: "Live",
  soon: "Coming soon",
  later: "Later",
};

export function getGame(id: Game): GameEntry {
  const game = GAMES.find((g) => g.id === id);
  if (!game) throw new Error(`Unknown game: ${id}`);
  return game;
}
