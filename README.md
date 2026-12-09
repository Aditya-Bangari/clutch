# Clutch

An AI co-pilot for CS2 Pick'Ems: a backtested Elo prediction engine and Swiss-stage simulator, with an LLM agent that explains the picks. The model does the maths, the LLM never makes up numbers.

Free-to-play Pick'Ems only. **No betting, ever.**

**Live:** https://clutch-mauve-theta.vercel.app

![FURIA team page: Clutch rank, rating, last 10, records and rating history](.github/screenshots/desktop-team-furia.png)

| Pick'Em Builder | Home |
| --- | --- |
| ![Pick'Em Builder for PGL Major Singapore 2026](.github/screenshots/desktop-builder.png) | ![Clutch home page](.github/screenshots/desktop-home.png) |

<p align="center">
  <img src=".github/screenshots/mobile-team-furia.png" width="250" alt="FURIA team page on a phone" />
  &nbsp;
  <img src=".github/screenshots/mobile-builder.png" width="250" alt="Pick'Em Builder on a phone" />
  &nbsp;
  <img src=".github/screenshots/mobile-home.png" width="250" alt="Home page on a phone" />
</p>

## What's in it

- **Scout agent** (`/cs2/scout`): Claude via the Vercel AI SDK, in a tool-calling loop. Ask "build me a spicy Pick'Em but keep Vitality safe" and it calls the simulator with your locks, then explains the trade-off. Six tools: Pick'Em builder, win probability, team scout, rankings, recent results, schedule. Every number comes from a tool, and the UI shows each tool call and its result as a card.
- **Prediction engine** (`packages/engine`): Elo over 24 months of CS2 series, backtested on a held-out window ([docs/BACKTEST.md](docs/BACKTEST.md)).
- **Pick'Em Builder** (`/builder`): 10,000 Monte Carlo runs of a 16-team Swiss stage, an optimiser for safe/balanced/spicy brackets, locks and bans.
- **Team pages and rankings** (`/cs2`, `/cs2/teams/[id]`): form, records, upsets against Clutch's own pre-match predictions, head-to-head, event placements.
- **Live test** (`/major`): Clutch's locked picks against the founder's at the PGL Major.

## Structure

```
apps/web          Next.js 16 app: pages, chat UI, tool-result cards
packages/engine   Pure TS: Elo, backtest, Swiss simulator + optimiser, team stats, ratings
packages/agent    AI SDK agent, tools, system prompt, data sources (PandaScore, seed)
```

## Run it

```bash
pnpm install
cp .env.example apps/web/.env.local   # add PANDASCORE_TOKEN and ANTHROPIC_API_KEY
pnpm dev                              # http://localhost:3000
```

Without `ANTHROPIC_API_KEY` the chat runs in demo mode: the same tools, routed by simple rules, with no AI explanation.

```bash
pnpm typecheck
pnpm test
pnpm build
```

Source: PandaScore. Clutch is a non-commercial fan project and is not affiliated with Valve.
