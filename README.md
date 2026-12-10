# Chat With Your Documents

Sign up, upload your documents, and ask questions answered with retrieval-augmented generation (RAG), with citations back to the source.

> Work in progress. Sections below get filled in as the build lands.

## Run it

Needs Node 22+, pnpm, and Postgres with the pgvector extension.

```bash
cp .env.example .env   # point DATABASE_URL at your Postgres
pnpm install
pnpm dev               # web on :3000, api on :4000; migrations run on api start
```

## Stack (all on free tiers)

| Part | Choice | Hosted on |
|---|---|---|
| Frontend | Next.js 15 + Tailwind 4 | Vercel |
| API | Express 5 (TypeScript) | Render |
| Database + vectors | Postgres 17 + pgvector, Drizzle ORM | Neon |
| Auth | Email + password (argon2id), opaque session token in an httpOnly cookie | — |

The web app proxies `/api/*` to the API, so the session cookie stays first-party even though web and API live on different domains.

## How it works
_TBD_

## Decisions and trade-offs
_TBD_

## Not built (and why)
_TBD_

## Biggest risks
_TBD_

## AI setup
_TBD: CLAUDE.md, main prompts, one place the AI was wrong._
