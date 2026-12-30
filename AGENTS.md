# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Cursor, Hermes, and friends)
and for the people who point them at this repo. Read this before changing code.

## What this repo is

Loob is a companion-led community library: people talk to a personal companion in
chat, lend and borrow real things through a shared inventory called the Loobrary,
and host events that their companion helps organise. It is a Next.js 15 App Router
app (React 19, TypeScript, custom CSS plus Tailwind) deployed on Vercel at
<https://loob.vercel.app>. AGPL-3.0 licensed.

## Set up (copy and paste)

```bash
npm run setup
npm run typecheck
npm test
npm run lint
npm run build
```

- `npm run setup` is idempotent: it checks your Node version, runs `npm ci` if
  `node_modules` is missing, copies `.env.example` to `.env.local` once, and seeds
  the local SQLite Loobrary graph. It never overwrites an existing `.env.local`.
- All five commands above must pass before you open a pull request. They pass on a
  fresh clone with no environment variables at all. You do not need API keys,
  email, a database server, or a Vercel account.
- Node 22.5 or newer is required (`.nvmrc` pins 22). The Loobrary graph uses the
  built-in `node:sqlite`, which exists from 22.5.
- Running `npm run dev` and opening <http://localhost:3000> works with zero config.
  Sign in by entering any email, then click "Open sign-in link (dev)" that the
  login screen shows locally. In production that link is emailed and never shown.

Never create, read, print, or commit real secrets. `.env.local` is ignored and must
stay that way. If a task seems to need a real key, stop and tell the human.

## How to make a change

1. Branch from `main`: `git checkout -b feat/short-name` (prefixes: `feat/`, `fix/`,
   `docs/`, `chore/`, `refactor/`, `test/`).
2. Keep the diff small and single-purpose. One idea per pull request.
3. Features that should not be live yet go behind `lib/featureFlags.ts`. Do not add
   fabricated demo data to real views.
4. Add or update Jest tests. Test files live in `__tests__/` folders next to the
   code they cover. Never bend production code just to make a test pass.
5. If you change visible copy: no em dashes (use commas, colons, or full stops),
   use contractions, keep it plain and specific. The tagline is exactly
   `reducing friction`. Keep the copy and the `/about` tour in step with the app.
6. Run the five commands above, then commit (imperative summary, e.g. "Add event
   card to chat") and push your branch.
7. Open a pull request (`gh pr create --fill` or the GitHub UI), fill in the
   template, and wait for CI. Do not merge; a maintainer reviews and merges.

## Guardrails

- Never push to `main` directly. `main` is production: every merge deploys to
  <https://loob.vercel.app>.
- Never commit secrets, tokens, session cookies, or QA credentials. Never paste them
  into issues, PRs, or chat logs.
- No force-pushes to shared branches and no history rewrites.
- Ask the human before: adding or removing a dependency, changing the SQLite schema
  in `lib/loobrary/db.ts` or the document shape in `lib/db/`, changing environment
  requirements, touching authentication or session code, or editing `.github/`,
  `LICENSE`, or deployment config.
- Agents do not run `vercel`, rotate keys, touch production data, or post test
  content to the live site. Describe any deployment step in the PR instead.
- Leave `archive/` alone. It is retired code kept for history.

## Map of the code

| Path | What lives there |
| --- | --- |
| `app/` | Next.js routes and API endpoints. `app/about/` is the public tour, `app/api/` the HTTP surface. |
| `components/` | React surfaces: chat, Loobrary, map, Memory Bank, onboarding, host event. |
| `lib/companions/` | Companion definitions, system prompts, per-companion context generators. |
| `lib/loobrary/` | The community graph: SQLite storage (`db.ts`), engine, trust, loans, negotiations, unlocks, HTTP router. |
| `lib/db/` | Document store adapters: file-backed locally (`local.ts`), private Vercel Blob in production (`blob.ts`). |
| `lib/openai-client.ts` | Any OpenAI-compatible chat and embedding endpoint, configured through `LLM_*`. |
| `lib/featureFlags.ts` | Flags for work that is not live yet. |
| `mcp/loobrary-server.ts` | Stdio MCP server that exposes the graph, unlocks and memory to agents. |
| `scripts/` | Seeding (`seed-loobrary.ts`), setup (`setup-dev.mjs`), maintenance helpers. |
| `docs/` | Current product and API documentation. Start at `docs/README.md`. |
| `data/` | Local-only runtime files (ignored by git). |

## Definition of done

- Typecheck, tests, lint, and build pass.
- New behaviour has tests; changed UI copy follows the voice rules and `/about`
  still matches.
- No secrets, no leftover QA data, no unrelated files in the diff.
- The PR description explains what changed and how you verified it.
