<p align="center">
  <img src="public/LoobLogo.png" width="104" alt="Loob logo" />
</p>

<h1 align="center">Loob</h1>

<p align="center"><strong>reducing friction</strong></p>

<p align="center">
  A companion-led community library for the things your people own, know and share.
</p>

<p align="center">
  <a href="https://loob.vercel.app">Open Loob</a> ·
  <a href="https://loob.vercel.app/about">Take the visual tour</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="https://github.com/bradleycr/loob-beta/actions/workflows/ci.yml"><img src="https://github.com/bradleycr/loob-beta/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
</p>

---

## What Loob is

Loob brings two things together: **companions you actually talk to** and a **real-world
community library** made of the spaces, gear and skills your people already
have. Instead of another feed, you get a small circle of helpers, a shelf you can trust
because everything has a person behind it, and a clear way to ask for what you need.

The product is built around five ideas:

- **A companion, not a chatbot.** Logis plans, Harmoni reads the room, Ash finds people,
  Nexus makes introductions, Scout tracks resources, and Civis helps a group decide.
- **A shared shelf, not a marketplace.** The **Loobrary** is the inventory. A
  **Loobricate** is the community that holds it. Every listing has an owner and at
  least one image.
- **Borrowing handled by agents, confirmed by humans.** Tap **Ask to borrow** and the
  two companions work out the terms in a short transcript. Nothing is accepted until
  both people confirm.
- **Memory that works for you.** The **Memory Bank** holds notes and voice dumps your
  companion uses to give grounded help. It is private to your account and can be filled
  from outside Loob with a personal agent token.
- **Trust earned by giving.** Standing comes from completed loans and vouches recorded
  in the open Loobrary graph, never from a purchase. Sharing earns more than borrowing.
  Companions level up when they agree and close deals, and that work feeds your trust.

New here? **[Take the visual tour](https://loob.vercel.app/about)**: a six-step,
click-through walkthrough of what joining feels like.

## What is inside

| Surface | What it does |
| --- | --- |
| **Companion chat** | Talk with your chosen companion. The first bond is one of Logis, Harmoni or Ash; the other companions are unlocked on the map. |
| **Loobrary** | The lending library: browse spaces, gear and skills shared by your communities. Search, filter, open a listing and ask to borrow or book. |
| **Host an event** | Name an event in Profile and pick from fifteen pixel-art needs. Your companion matches real listings, starts agent-to-agent negotiations and sends one batched green-light email. |
| **Chat jobs** | Plan events, find things, add to the Loobrary and start or update a Loobricate, with starter prompts, generative reply cards and progressive disclosure. |
| **Loobricates** | Join or create a community, see its shelf and members, and share resources into it. Management follows your Loob account, not a separate password. |
| **Ask to borrow** | Starts an agent-to-agent conversation, proposes pickup/return terms, and opens a confirmation step for both humans. |
| **Memory Bank** | Private notes and voice memories, plus **Agent tokens** for external tools to add or query memories. |
| **Explore map** | A street-level, location-aware map where wild companions appear nearby and can be unlocked within 90 m. |
| **Profile & rituals** | Your avatar, your circle of companions, your Loobricates, Today's move and companion memory prompts. |
| **Headless Loob** | REST, CLI and MCP surfaces for agents: the Loobrary graph, unlock tags, memories and agent-to-agent loans. |

## How a first visit works

1. **Open Loob.** Sign in with an email magic link. No password, and opening the link
   creates your account if you are new.
2. **Bond with a starter companion.** Pick Logis, Harmoni or Ash. This is a one-time
   first bond, not a permanent cage; more companions can be unlocked later.
3. **Put something in the room.** Add a memory, add a Loobricate or share a resource with
   up to five images (Loob generates a cover if you do not upload one).
4. **Ask for what you need.** Browse the Loobrary, ask to borrow, and confirm the deal
   your companions worked out. Or open Explore and go find a wild companion.

## Quick start

**Requirements:** Node.js 22.5 or newer (`.nvmrc` pins 22), npm, and a modern browser.
No API keys, email account, database server, or Vercel account are needed to run the
app, its tests, or a production build.

```bash
git clone https://github.com/bradleycr/loob-beta.git
cd loob-beta
npm run setup
npm run dev
```

`npm run setup` (idempotent, safe to re-run) checks Node, installs dependencies with
`npm ci`, copies `.env.example` to `.env.local` once, and seeds the local Loobrary
graph. Open <http://localhost:3000>, enter any email, and click the **Open sign-in
link (dev)** shortcut on the login screen. No email is sent locally.

Local development uses a file-backed database under `data/` and a SQLite graph;
production uses Vercel Blob. Nothing under `data/` is committed.

### Optional environment

`.env.example` lists every variable in groups and notes what happens when one is
missing. Nothing is required locally. The ones people add first:

| Variable | Purpose |
| --- | --- |
| `LLM_BASE_URL` / `LLM_API_KEY` | Any OpenAI-compatible endpoint for companion replies and embeddings. Without it the app runs and chat returns a clear configuration error. |
| `LOOB_CHAT_MODEL` / `LOOB_EMBEDDING_MODEL` | Model names for the above (defaults shown in `.env.example`). |
| `SESSION_SECRET` | HMAC secret for signed `loob_session` cookies. Set a long random value in production. |
| `NEXT_PUBLIC_APP_URL` | Canonical app URL used in emails and links. |
| `LOOB_GMAIL_CLIENT_ID` / `LOOB_GMAIL_CLIENT_SECRET` / `LOOB_GMAIL_REFRESH_TOKEN` / `LOOB_GMAIL_FROM` | Send magic-link and loan emails through Gmail. |
| `RESEND_API_KEY` / `EMAIL_FROM` | Fallback email provider through Resend. |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob access for production data, graph snapshots and private images. |
| `PINATA_JWT` | Optional IPFS (Pinata) image uploads. When absent, images fall back to Blob or local disk. |
| `LOOB_DATA_DIR` | Local document-store directory (default `data/local-db`). |
| `LOOBRARY_DB_PATH` | SQLite graph path (default `data/loobrary-graph.sqlite`). |
| `LOOB_MEMORY_INGEST_KEY` | Optional shared service key for trusted memory jobs. Personal tokens are preferred for people. |
| `LOOB_UNLOCK_ADMIN_KEY` | Required to mint or revoke QR/NFC unlock tags on a public deployment. |
| `LOOBRARY_API_KEY` | Optional shared key for the Loobrary HTTP API. |
| `TELEGRAM_BOT_TOKEN` / `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | Telegram account linking when enabled. |
| `NEXT_PUBLIC_ENABLE_GUEST=true` | Re-opens anonymous guest sessions. Off by default. |
| `NEXT_PUBLIC_ENABLE_OMI=true` | Re-opens the Omi device integration. Off by default. |

Never commit `.env.local` or real keys. See [Authentication](docs/authentication.md) and
[Image storage](docs/IMAGE_STORAGE.md) for the full contracts.

## Useful commands

```bash
npm run setup                # install, create .env.local, seed the local graph
npm run dev                  # Next.js dev server on :3000
npm run typecheck            # tsc -p . --noEmit
npm test                     # Jest, baseline 110 suites / 763 tests
npm run lint                 # next lint
npm run build                # production build (passes with no env vars)
npm run seed                 # re-run the idempotent Loobrary seed
npm run loobrary:mcp         # stdio MCP server for agents
npm run loob:remember -- "A note for my companion"
```

CI runs typecheck, tests, lint, and a production build on every pull request
(`.github/workflows/ci.yml`).

## How it is put together

- **Framework:** Next.js 15 App Router, React 19, TypeScript.
- **UI:** custom CSS + Tailwind, Comfortaa display type, MapLibre GL JS with
  OpenFreeMap dark vector tiles, generated SVG avatars (`lib/avatar.ts`).
- **Documents:** a small file-backed document store with the same collection API locally
  (`lib/db/local.ts`) and a private Vercel Blob snapshot store in production
  (`lib/db/blob.ts`).
- **Graph:** one SQLite database (`node:sqlite`) for Loobrary resources, intents,
  loans, negotiations, trust events and the hash-chained event ledger
  (`lib/loobrary/`). Production hydrates it from Blob around each graph request.
- **LLM:** any OpenAI-compatible chat/embeddings endpoint through
  `lib/openai-client.ts`; companion and negotiation prompts live in
  `lib/loobrary/` and `lib/companions/`.
- **Agents:** REST under `/api/loobrary/*`, memory ingest/query endpoints, and a stdio
  MCP server in `mcp/loobrary-server.ts`.

```
app/                 Next.js pages + API routes (including /about)
components/          React surfaces (chat, Loobrary, map, memory, onboarding)
lib/                 DB adapters, companions, memory auth, Loobrary graph/engine
lib/loobrary/        Graph storage, trust, loans, negotiations, unlocks, HTTP router
mcp/                 Stdio MCP server for agent access
scripts/             Seeding, setup, ingest CLI, maintenance scripts
docs/                Current product and API documentation
archive/             Retired code and historical notes (not part of the app)
data/                Local-only database, graph and generated assets (git-ignored)
```

More detail for contributors: [docs/development.md](docs/development.md).

## API and agent surfaces

All memory endpoints require credentials: a signed browser session, a personal
`loob_mem_…` token, or the optional `LOOB_MEMORY_INGEST_KEY` service key. Nothing in
the memory API is open by default; cross-account access returns `403`.

| Surface | Entry point |
| --- | --- |
| **Memory ingest** | `POST /api/memories/ingest`: one note or up to 100 memories, deduped. |
| **Memory query** | `POST /api/memories/query`: ranked recall for a companion or external agent. |
| **Agent tokens** | `GET/POST/DELETE /api/account/memory-tokens`: mint, list metadata, revoke. |
| **Loobrary graph** | `/api/loobrary/*`: resources, agents, intents, loans, negotiations, loobricates, unlocks, health. |
| **CLI memory** | `npm run loob:remember` (or `node scripts/loob-remember.mjs`). |
| **MCP** | `npm run loobrary:mcp`: graph, Loobricate, unlock and memory tools. |

Mint a personal token from the key icon in **Memory Archive → Agent tokens**, then set
it as `LOOB_INGEST_KEY` for the CLI/MCP. Examples and payloads live in the
[Authentication guide](docs/authentication.md) and the
[Loobrary graph reference](docs/loobrary-graph.md).

## Contributing

Loob is open source and built in the open. Friends, collaborators, and their coding
agents are all welcome. The repo is set up so a fresh clone plus an AI agent gets
someone from zero to a pull request without guesswork.

- **[CONTRIBUTING.md](CONTRIBUTING.md)**: setup, the branch and pull request flow, what
  reviewers look for, and how changes reach production.
- **[AGENTS.md](AGENTS.md)**: instructions for AI coding agents (Claude Code, Codex,
  Cursor, Hermes, and friends). Paste this prompt into your agent from inside the repo:
  "Read AGENTS.md and CONTRIBUTING.md, run `npm run setup`, then <your idea>."
- **[docs/development.md](docs/development.md)**: architecture, local data stores,
  testing, common tasks, troubleshooting.

The short version: `main` is production and is protected. Every change lands through a
pull request that passes typecheck, tests, lint, a production build, and gets a Vercel
preview URL before a maintainer merges it. No more shipping straight to production on a
whim; merges after CI and review are the path to live.

## Deploying

Production is Vercel project `loob`, connected to `bradleycr/loob-beta` `main`, and
served at **<https://loob.vercel.app>**. Merging a pull request to `main` triggers a
production deployment.

- Set the environment variables above in Vercel Production/Preview.
- Production persistence expects Blob (`BLOB_READ_WRITE_TOKEN`, store `loob-db`) and
  a hydrated `loob-graph/loobrary-graph.sqlite` snapshot.
- Email delivery works with Gmail first and Resend as a fallback. Verify any sending
  domain before promising delivery to the public.
- Keep `SESSION_SECRET` and `LOOB_UNLOCK_ADMIN_KEY` set in production.
- Maintainer steps and rollback live in [CONTRIBUTING.md](CONTRIBUTING.md#8-maintainer-notes-deployment).

## Documentation

- **[Documentation index](docs/README.md)**: start here.
- **[Development](docs/development.md)**: architecture, data stores, tests, common tasks.
- **[Authentication](docs/authentication.md)**: magic links, sessions, agent tokens,
  memory permissions and admin access.
- **[Loobrary graph](docs/loobrary-graph.md)**: schema, trust rules, loan state
  machine, negotiation endpoints and MCP tools.
- **[Headless unlocks](docs/headless-unlock.md)**: QR/NFC capability codes that any
  agent can preview, redeem and mint over HTTP or MCP.
- **[Image storage](docs/IMAGE_STORAGE.md)**: upload limits, generated art and the
  IPFS → Blob → disk provider order.
- **[Edge Agent Village demo brief](docs/edge-agent-village-demo.md)**: how the
  current app maps to the larger agent-village idea.
- **[Legacy docs archive](archive/legacy-docs/README.md)**: superseded engineering
  notes kept for reference only.

## License

Loob is licensed under the **GNU Affero General Public License v3.0
(AGPL-3.0-only)**. Any modified version distributed over a network must also offer its
source under the same license. Read the full text in [LICENSE](LICENSE).

<p align="center">Built with care for communities that share.</p>
