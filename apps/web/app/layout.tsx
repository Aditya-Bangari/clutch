import type { Metadata } from "next";
import { Chakra_Petch, Cinzel, Geist, Geist_Mono, Oxanium } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Per-game display fonts (used via the --display theme token)
const oxanium = Oxanium({ variable: "--font-oxanium", subsets: ["latin"] });
const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin"] });
// Stat font: big numbers (scores, percentages). Founder pick 2026-12-08.
const chakra = Chakra_Petch({ variable: "--font-chakra", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: "Clutch — Pick'Em co-pilot",
  description: "AI co-pilot for esports Pick'Ems and fantasy. By players, for players.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${oxanium.variable} ${cinzel.variable} ${chakra.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
