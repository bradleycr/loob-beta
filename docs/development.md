# Development

How Loob is put together and how to work on it locally. For the contributor
workflow (branches, pull requests, CI) read [CONTRIBUTING](../CONTRIBUTING.md). If
you are an AI agent, read [AGENTS.md](../AGENTS.md) first.

## Quick start

```bash
npm run setup     # Node check, npm ci, .env.local from .env.example, seed graph
npm run dev       # http://localhost:3000
```

Sign in with any email and click the "Open sign-in link (dev)" shortcut that the
login screen shows. No email is sent and no key is required. Details in
[Authentication](authentication.md).

Checks that must pass before a pull request:

| Command | What it does |
| --- | --- |
| `npm run typecheck` | `tsc -p . --noEmit` |
| `npm test` | Jest (110 suites, 763 tests; about 6 seconds) |
| `npm run lint` | `next lint` (warnings allowed, errors fail) |
| `npm run build` | `next build`, works with an empty environment |

`npm run build:clean` removes `.next` first. `npm run seed` (or `seed:loobrary`)
re-runs the idempotent Loobrary seed.

CI runs exactly these commands on every pull request
(`.github/workflows/ci.yml`), plus a production build.

## Stack

- Next.js 15 App Router with React 19 and TypeScript, deployed on Vercel.
- Styling: `globals.css` custom properties plus Tailwind utilities. Two visual
  systems ship side by side: the dark app chrome and the pixel-art host event
  surfaces. See [Visual language](visual-language.md).
- Maps: MapLibre GL JS against the keyless OpenFreeMap dark style. No token.
- LLM: any OpenAI-compatible endpoint via `LLM_BASE_URL` / `LLM_API_KEY` (see
  `lib/openai-client.ts`). Chat companions, memory extraction and embeddings all go
  through it. Without it the app runs and chat answers with a clear error.
- Tests: Jest with ts-jest and jsdom; `jest.setup.js` installs web `Request` /
  `Response` globals and mocks `next/navigation`.

## Runtime data (all local by default)

| Store | Local development | Production |
| --- | --- | --- |
| Documents (users, messages, memories, entries) | `lib/db/local.ts`, JSON files under `data/local-db/` (`LOOB_DATA_DIR`) | `lib/db/blob.ts`, private Vercel Blob under the `loob-db/` prefix (`BLOB_READ_WRITE_TOKEN`), chosen automatically on Vercel or with `LOOB_DB=blob` |
| Loobrary graph | `lib/loobrary/db.ts` SQLite at `data/loobrary-graph.sqlite` (`LOOBRARY_DB_PATH`) | Same schema in `/tmp/loobrary-graph.sqlite`, hydrated from and written back to the blob `loob-graph/loobrary-graph.sqlite` (`lib/loobrary/blob-store.ts`, controlled by `LOOBRARY_BLOB_SYNC`) |
| Uploads | `data/uploads/` | Pinata IPFS, then Vercel Blob, then local disk (`lib/imageStorage.ts`, see [Image storage](IMAGE_STORAGE.md)) |

All of `data/` is ignored by git. Delete it to return to a clean local state:

```bash
rm -rf data .next
npm run setup
```

There is no external database to install. The document store and the graph schema
create themselves on first use; `lib/loobrary/db.ts` uses
`CREATE TABLE IF NOT EXISTS`, so adding a column means adding an idempotent
migration there (ask first, see AGENTS.md).

## Where code lives

- `app/`: pages and API routes. `app/api/**/route.ts` are the HTTP endpoints;
  companion chat is `app/api/chat/route.ts`.
- `components/`: client surfaces. `ClientLayout.tsx` owns the splash/auth gate,
  `AuthPanel.tsx` the login form, `HomePage.tsx` the companion home with its chat
  (`ChatModal.tsx` renders the thread), `LoobraryView` the library, `HostEvent.tsx`
  the pixel flow for hosting an event.
- `lib/companions/`: companion definitions and per-companion context generators.
- `lib/loobrary/`: the graph engine (`engine.ts`), SQLite layer (`db.ts`), trust and
  loans, negotiations, unlocks, and the HTTP router (`http.ts`).
- `lib/featureFlags.ts`: flags for unreleased features. Currently `omiIntegration`
  (`NEXT_PUBLIC_ENABLE_OMI`) and `guestAccess` (`NEXT_PUBLIC_ENABLE_GUEST`), both
  off by default.
- `mcp/loobrary-server.ts`: stdio MCP server exposing the graph, unlocks and memory
  reads to agents. `npm run loobrary:mcp` starts it.
- `scripts/seed-loobrary.ts`: idempotent seed for the local graph: community
  Loobricates, commons listings, a few people, and a demo event.

## Common tasks

**Add an API route.** Create `app/api/<name>/route.ts` exporting `GET` / `POST`.
Read the session with the helpers in `lib/auth.ts`, and never read env vars at
module top level: a route must import cleanly without keys so `next build` works.
Return 503 with a short message when an optional integration is unconfigured (see
`app/api/telegram/route.ts`).

**Add a client surface.** Put it in `components/`, fetch through the existing
routes, and respect the dark visual language. Do not add demo data to real views.
Unreleased work goes behind a flag in `lib/featureFlags.ts`.

**Change the graph schema.** Append guarded statements at the end of the schema
block in `lib/loobrary/db.ts`. Quote new seed rows in `scripts/seed-loobrary.ts`.
The graph docs ([Loobrary graph](loobrary-graph.md)) describe the tables and rules.

**Touch the companion prompts.** `lib/companions/companionSystem.ts` and
`contextGenerators.ts`. Keep the voice rules from `visual-language.md` and the
"reducing friction" tagline.

**Add a test.** Co-locate it in a `__tests__/` folder: most files live in
`app/api/__tests__/`, `lib/**/__tests__/`, and `components/__tests__/`. Run one file
with `npx jest path/to/file.test.tsx -t "name"`. Mocks for `next/navigation` and
browser APIs live in `jest.setup.js`.

## Environment variables

Everything is optional for local development. `.env.example` documents the groups
(core, LLM, email, storage, agents, optional integrations) and what happens when a
value is missing. Highlights:

- `SESSION_SECRET` signs session cookies; production requires it.
- `LLM_BASE_URL`, `LLM_API_KEY`, `LOOB_CHAT_MODEL`, `LOOB_EMBEDDING_MODEL` enable
  LLM chat and embeddings.
- `LOOB_GMAIL_*` or `RESEND_API_KEY` send magic-link email. Without them the
  magic-link API returns `devLink` and `devCode` in the JSON response outside
  production.
- `BLOB_READ_WRITE_TOKEN`, `PINATA_JWT`, `TELEGRAM_BOT_TOKEN`, `PUSHER_*`,
  `NEXT_PUBLIC_ENABLE_*` are optional integrations.

## Troubleshooting

- **Node version error or `node:sqlite` missing**: use Node 22.5+ (`.nvmrc` pins 22).
- **`next build` fails on a missing env var**: a module is reading env at import
  time. Make the client lazy, as `lib/supabase/client.ts` and `app/api/telegram/route.ts`
  do.
- **Tests fail after editing CSS**: Jest does not load CSS. Check the build and the
  browser instead.
- **Empty Loobrary**: run `npm run seed` or `rm -rf data && npm run setup`.
- **Port in use**: `PORT=3001 npm run dev`.
