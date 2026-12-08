import type { Metadata } from "next";
import { Chakra_Petch, Cinzel, Inter, JetBrains_Mono, Oxanium } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jbMono = JetBrains_Mono({ variable: "--font-jbmono", subsets: ["latin"] });
// Per-game display fonts (used via the --display theme token)
const oxanium = Oxanium({ variable: "--font-oxanium", subsets: ["latin"] });
const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin"] });
// Display + stat font (headings, buttons, big numbers). Founder pick 2026-12-08.
const chakra = Chakra_Petch({ variable: "--font-chakra", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: "Clutch — Pick'Em co-pilot",
  description: "AI co-pilot for esports Pick'Ems and fantasy. By players, for players.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jbMono.variable} ${oxanium.variable} ${cinzel.variable} ${chakra.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
