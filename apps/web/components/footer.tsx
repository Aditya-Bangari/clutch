export function Footer() {
  return (
    <footer className="relative z-10 mx-auto w-full max-w-5xl px-4 py-8 text-center text-xs text-muted">
      <p>
        Free-to-play Pick&apos;Ems and fantasy only. No betting, ever. · Clutch is a fan project and is not
        affiliated with or endorsed by Valve or Riot Games.
      </p>
      {/* 21st.dev terms ask for a visible link back to components we use */}
      <p className="mt-2 opacity-70">
        Hero shader:{" "}
        <a
          className="underline underline-offset-2 hover:text-fg"
          href="https://21st.dev/@dhxwhy/components/calm-violet-silk-shader-hero-background"
          target="_blank"
          rel="noopener noreferrer"
        >
          Silk by DHxWhy
        </a>{" "}
        (MIT) · Motion: <a className="underline underline-offset-2 hover:text-fg" href="https://magicui.design" target="_blank" rel="noopener noreferrer">Magic UI</a>
      </p>
    </footer>
  );
}
