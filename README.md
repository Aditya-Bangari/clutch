# Clutch

AI co-pilot for esports Pick'Ems and fantasy. By players, for players. **No betting, ever.**

Chat with Clutch about upcoming matches and it builds your pick'em with you: real data through tool calls, answers rendered as rich UI.

> 🚧 POC in progress. See [docs/BRIEF.md](docs/BRIEF.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

## Structure

```
apps/web          Next.js chat app (Vercel AI SDK, useChat)
packages/agent    Agent, tools, prompts, Zod schemas, data sources
```

## Run it

```bash
pnpm install
cp .env.example apps/web/.env.local   # add your ANTHROPIC_API_KEY
pnpm dev                              # http://localhost:3000
```

```bash
pnpm typecheck
pnpm test
pnpm build
```

Data is currently **fictional sample data** (`packages/agent/src/data/seed`). PandaScore comes next.
