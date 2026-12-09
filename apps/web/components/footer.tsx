import type { ReactNode } from "react";

/** Full-width bottom bar: an optional page note on the left, the disclaimer on the right (stacked on phones). */
export function Footer({ note }: { note?: ReactNode }) {
  return (
    <footer className="flex w-full flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-end sm:justify-between sm:gap-8 sm:px-6">
      {note && <p className="max-w-xl">{note}</p>}
      <p className={note ? "max-w-xl sm:text-right" : "mx-auto max-w-3xl text-center"}>
        Free-to-play Pick&apos;Ems and fantasy only. No betting, ever. · Clutch is a{" "}
        <a
          href="https://www.linkedin.com/in/aditya-bangari/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-dotted underline-offset-2 hover:text-primary"
        >
          fan
        </a>{" "}
        project and is not affiliated
        with or endorsed by Valve or Riot Games.
      </p>
    </footer>
  );
}
