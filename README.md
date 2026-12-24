# Loob - The Post-Digital Lending Library

![Loob Platform](Looblabs.png)

## Loob

Loob is a knowledge companion platform that helps you integrate your digital and real-world experiences, focusing on enhanced memory and social context across Burning Man camps and events.

## Vision

Loob is an in dev ecosystem play designed to revitalize community spaces and strengthen social resilience in a post-COVID world. By creating a first-of-its-kind post-digital lending library, we're REDUCING FRICTION for underground communities and experience designers worldwide to access, share, and manage resources.

## Why Loob?

The COVID-19 pandemic has dramatically impacted our third spaces - those vital locations where community happens outside of home and work. As we navigate this new landscape, communities need innovative tools to:
- Rebuild and strengthen local connections
- Share resources efficiently
- Create transformative experiences
- Foster resilient community networks

## Core Features

### 🎯 The Loobrary
A peer-to-peer database connecting communities with:
- **Venues**: Underground spaces, pop-up locations, and community centers
- **Equipment**: From sound systems to workshop tools
- **Skills**: Community knowledge sharing and talent connection
- **Loobricates**: OUr word for community - Connecting like-minded people and initiatives

### 🤖 AI-Powered Matching
- Intelligent resource recommendations
- Context-aware community connections
- Experience design assistance
- Resource optimization suggestions

### 🗺️ Interactive Features
- Real-time resource mapping
- Community visualization with 3D representations
- Integrated chat system with AI assistance
- NFC integration for "PHYGITAL" interaction
- Anonymous browsing and engagementcapabilities

### Memory Bank
Store and retrieve memories from your digital life

### Burn Camp Profiles
Connect with theme camps and track your Burn journey

### Profile Management
Manage your profile with discoveries, memories, and camp connections

### Daily Dumps & Quests
Record your daily thoughts and get personalized quests

### Omi Pod Integration
Universal Pod memories accessible to all Loob users

## Technology Stack

### Frontend
- **React/Next.js** with TypeScript
- **Tailwind CSS** for styling
- **Babylon.js** for 3D visualizations
- **Three.js/React Three Fiber** for 3D rendering
- **MapLibre GL** for mapping features
- **D3.js** for data visualization
- **Pusher** for real-time updates

### Backend
- **Node.js**
- **AstraDB** (Vector Database)
- **OpenAI Integration** for AI features
- **WebSocket support** via Pusher
- **UUID** for unique identifiers
- **Bcrypt** for security

### Key Libraries & Dependencies
- `@astrajs/collections`
- `@babylonjs/core`
- `@babylonjs/gui`
- `@babylonjs/loaders`
- `@babylonjs/materials`
- `@babylonjs/procedural-textures`
- `@chainsafe/persistent-merkle-tree`
- `@datastax/astra-db-ts`
- `@ffmpeg/ffmpeg`
- `@geist-ui/core`
- `@heroicons/react`
- `@next/bundle-analyzer`
- `@react-three/drei`
- `@react-three/fiber`
- `@tailwindcss/aspect-ratio`
- `@tailwindcss/forms`
- `@tailwindcss/line-clamp`
- `@tailwindcss/typography`
- `@types/leaflet`
- `ai`
- `axios`
- `babylonjs`
- `babylonjs-loaders`
- `bcryptjs`
- `busboy`
- `chart.js`
- `d3`
- `d3-cloud`
- `date-fns`
- `express`
- `ffmpeg-static`
- `fluent-ffmpeg`
- `formidable`
- `formidable-serverless`
- `framer-motion`
- `fs.promises`
- `geist`
- `glob`
- `langchain`
- `leaflet`
- `mapbox-gl`
- `maplibre-gl`
- `multer`
- `next-connect`
- `nodemailer`
- `noisejs`
- `openai`
- `p5`
- `pusher`
- `pusher-js`
- `react`
- `react-chartjs-2`
- `react-dom`
- `react-google-autocomplete`
- `react-icons`
- `react-leaflet`
- `react-map-gl`
- `react-markdown`
- `react-p5-wrapper`
- `recharts`
- `recorder-js`
- `remark-gfm`
- `rimraf`- `static-ffmpeg`
- `three`
- `touch`
- `tree`
- `uuid`
- `whisper-nodejs`


## API Endpoints

### Authentication
- `POST /api/auth/loobricate-login` - Loobricate authentication
- `POST /api/loobrary-signup` - New user registration

### Chat
- `POST /api/chat` - AI chat interactions
- `GET /api/chat/testGenerateDocContext` - Test endpoint for generating document context

### Loobricates
- `GET /api/loobricates` - Fetch all Loobricate entries
- `GET /api/loobricates/:id` - Fetch a specific Loobricate entry by ID

### Map Data
- `GET /api/mapData` - Get geospatial resource data

### Vibe Entities
- `GET /api/vibe_entities` - Fetch visualization data for vibe entities

### Transcription
- `POST /api/transcribe` - Audio transcription


## Project Structure

loob/
├── app/ # Next.js app directory
│ ├── api/ # API routes
│ │ ├── auth/ # Authentication endpoints
│ │ ├── chat/ # Chat functionality
│ │ ├── loobricates/# Resource management
│ │ └── mapData/ # Geospatial data
├── components/ # React components
│ ├── ChatModal/ # Chat interface
│ ├── Map/ # Mapping components
│ ├── TorusSphere/ # 3D visualization
│ └── Profile/ # User profiles
├── public/ # Static assets
├── scripts/ # Utility scripts
└── types/ # TypeScript definitions


## Getting Started

### Prerequisites
- Node.js (v18.17.0 or higher)
- npm/yarn
- OpenAI API key
- AstraDB account
- Pusher account

### Environment Setup
Create a `.env.local` file with:

OPENAI_API_KEY=your_key
ASTRA_DB_APPLICATION_TOKEN=your_token
ASTRA_DB_ENDPOINT=your_endpoint
ASTRA_DB_NAMESPACE=your_namespace
PUSHER_APP_ID=your_app_id
PUSHER_KEY=your_key
PUSHER_SECRET=your_secret


### Installation

1. Clone the repository

bash
git clone https://github.com/your-username/loob-beta.git
cd loob

2. Install dependencies

bash
npm install


3. Start development server

bash
npm run dev

## Development Status

Currently in active development with focus on:
- AI-powered resource matching
- Community visualization tools (3D "vibe-entities")
- Real-time communication systems
- Resource management interface
- User experience refinement

## Join the Movement

### Why Contribute?
- Combat the third spaces crisis
- Support community resilience
- Build innovative open-source solutions
- Connect with creative communities

### How to Get Involved
1. **Contribute Code**: Reach out to me at Bradroyes@gmail.com if you'd like to help develop the project.
2. **Share Ideas**: Open discussions - again, email me, we meet weekly1
3. **Test the Platform**: Provide feedback (also can be done via email).
4. **Spread the Word**: Help reach more communities (let me know which communities or gear yo would like to see on Loob)

## Connect With Us

- GitHub Discussions
- Discord: [Coming Soon]
- Email: bradroyes@gmail.com
- Twitter: [@seks.design](https://twitter.com/seks.design)

---

<p align="center">
Built with 💜 for underground communities worldwide
</p>

## 🛡️ License
Loob is licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-only)**. Any modifications or forks must also be open-source and released under the same license.
Read the full license [here](LICENSE).

## Omi Pod Integration

Loob integrates with Omi devices to store and display Pod memories. These memories are universal and accessible to all Loob users.

### Webhook Setup

The Omi webhook endpoint is available at:
```
https://www.loob.life/api/omi-webhook
```

This endpoint accepts POST requests with the Omi memory payload and stores them in the Memory Bank.

### Memory Format

The webhook accepts the complete Omi memory format:

```json
{
  "id": 42,
  "created_at": "2024-07-22T23:59:45.910559+00:00",
  "started_at": "2024-07-21T22:34:43.384323+00:00",
  "finished_at": "2024-07-21T22:35:43.384323+00:00",
  "transcript_segments": [
    {
      "text": "Segment text",
      "speaker": "SPEAKER_00",
      "speakerId": 0,
      "is_user": false,
      "start": 10.0,
      "end": 20.0
    }
  ],
  "structured": {
    "title": "Conversation Title",
    "overview": "Brief overview...",
    "emoji": "🗣️",
    "category": "personal",
    "action_items": [
      {
        "description": "Action item description",
        "completed": false
      }
    ],
    "events": []
  }
}
```

### Features

- **Universal Pod Memories**: All Omi memories are visible to all users in the Pod Memories tab
- **Rich Conversation Display**: Speaker information is rendered with proper formatting
- **Structured Data**: Title, emoji, and action items are extracted and displayed
- **Action Items**: Original action items from the Omi API are preserved and displayed

### Profile Page

The Profile page is designed to enhance your Burn experience:

- **My Camps**: Manage your Burn theme camps and art car connections
- **Recent Discoveries**: Track your latest experiences and found art
- **Memory Bank Access**: Quick access to your personal and universal Pod memories
- **Companion Management**: Connect with your knowledge companions
- **Omi Pod Integration**: Connect your Omi device to store conversation memories

The design embraces the Playa aesthetic with a dust-overlay effect, Burn-themed gradients, and cross-platform responsiveness for both desktop and mobile experiences.


## Local development (revived 2026-12)

The original hosted Astra DB was decommissioned, so the app now ships with a
file-backed JSON document store that implements the subset of the Astra
`Collection` API the code uses (`lib/db/local.ts`, entry point `lib/db/index.ts`).
Data lives in `data/local-db/<collection>.json` (override with `LOOB_DATA_DIR`;
git-ignored). Set `LOOB_DB=astra` plus the original `ASTRA_DB_*` variables to go
back to a real Astra instance.

### Environment

```bash
# LLM + embeddings: any OpenAI-compatible endpoint
LLM_BASE_URL=https://<host>/v1
LLM_API_KEY=...
LOOB_CHAT_MODEL=deepseek-v4_1-flash        # default chat model
LOOB_EMBEDDING_MODEL=BAAI/bge-m3           # cluster embedding model (1024-dim)

# Optional realtime updates (safe to omit — Pusher is disabled without these)
PUSHER_APP_ID=
PUSHER_KEY=
PUSHER_SECRET=
PUSHER_CLUSTER=eu
```

If the embedding endpoint is unreachable, `generateEmbeddingsWithFallback`
falls back to a deterministic local hash embedding (`lib/embeddings.ts`) so the
chat/RAG paths still work offline.

### Run

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # jest
npx tsc --noEmit   # typecheck
```

Login API contract: `POST /api/auth/login` expects `{ pseudonym, password }`.
Signup sends `{ pseudonym, email, password }` to `POST /api/signup`.


## Join the community with your agent (headless)

Loob is agent-first: any agent that speaks HTTP or MCP can join a Loobricate or claim a
loob daemon companion without a browser. Unlocks are capability codes (`loobu-…`) printed
as QR codes or written to NFC tags; they live in the open Loobrary graph/ledger in this
repo and are redeemed headlessly.

```bash
# preview a tag
curl -s https://loob-beta.vercel.app/api/loobrary/unlocks/<code>

# redeem it for your agent (creates the agent on first use)
curl -s -X POST https://loob-beta.vercel.app/api/loobrary/unlocks/<code>/redeem \
  -H 'content-type: application/json' \
  -d '{"ownerId":"agent:your-agent","name":"Your Agent","via":"agent"}'
```

Or connect the MCP server (stdio) from a clone of this repo:

```json
{
  "mcpServers": {
    "loobrary": {
      "command": "npm",
      "args": ["run", "loobrary:mcp"],
      "cwd": "/path/to/loob-beta",
      "env": { "LOOBRARY_DB_PATH": "/path/to/loobrary-graph.sqlite" }
    }
  }
}
```

Tools include `loob_unlock_preview`, `loob_unlock_redeem`, `loob_unlock_mint`,
`loob_unlock_list`, `loob_unlock_qr`, `loob_unlock_revoke` and `loob_daemons`.
Full contract, payload formats, QR/NFC notes and operator minting/revoking:
[`docs/headless-unlock.md`](docs/headless-unlock.md). Graph API and ledger:
[`docs/loobrary-graph.md`](docs/loobrary-graph.md).

## Bring memory in from outside Loob

Your Loob companion (Logis, Harmoni, …) knows you through your **Memory Bank**. You can
fill that bank from outside the app — from Claude Code, Codex, a Hermes job, a cron
script, or any other agent — through one HTTP endpoint, a small CLI, or the MCP server.
Agent-to-agent conversations then ground each side in that companion's private notes, so
a negotiation transcript reads like it comes from someone who actually knows its human.

### HTTP: `POST /api/memories/ingest`

Send one note (`content`) or a batch (`memories`). Identify the person by Loob `userId`
(shown in the app / available from the session) or by the account `email`. Up to 100
notes per call; duplicates are skipped. Every call needs credentials (see below):

```bash
curl -s -X POST https://loob-beta.vercel.app/api/memories/ingest \
  -H "Authorization: Bearer $LOOB_MEMORY_TOKEN" \
  -H 'content-type: application/json' \
  -d '{
    "userId": "<loob-user-uuid>",
    "source": "claude-code",
    "memories": [
      { "content": "Prefers to lend tools on Sunday afternoons; has a car." },
      { "content": "Working on the Berlin AI Node event in January.", "tags": ["foresight"] }
    ]
  }'
```

Response: `{ "success": true, "userId", "saved", "duplicates", "ids", "duplicateIds" }`.
Saved entries are normal Memory Bank docs (`type: "memory"`, `metadata.source: "loob"`,
`metadata.origin: "external"`), so they appear in the in-app Memory Bank and are editable
there like any other note.

### Authentication and permissions

- **Personal agent token (recommended)** — open your Memory Archive in Loob and click the
  key icon (**Agent tokens**). Create a token, copy it once, and store it as
  `LOOB_INGEST_KEY` (CLI / MCP) or send it as `Authorization: Bearer loob_mem_…`.
  A token can only read and write its owner's memories; revoke it from the same dialog.
  Only a SHA-256 hash is stored server-side.
- **Signed-in browser session** — the Memory Archive UI uses its `loob_session` cookie
  automatically; no token is needed for in-app reads and writes.
- **Service key (optional)** — set `LOOB_MEMORY_INGEST_KEY` on the deployment for trusted
  server-to-server jobs that must target any user. Send the same value as a Bearer token
  or `x-loob-ingest-key`.
- `POST /api/memories/query` uses the same auth and returns ranked notes for
  `{ "userId"?, "query", "limit"? }` (default 5, max 20). Personal tokens may omit
  `userId`; passing another user's id returns `403`.

There is no unauthenticated access to the memory API: requests without valid credentials
receive `401`, and cross-account access receives `403`.

### CLI script

```bash
# one or more notes as arguments
LOOB_USER_ID=<uuid> LOOB_API_URL=https://loob-beta.vercel.app \
  node scripts/loob-remember.mjs "Prefers to lend tools on Sunday afternoons"

# batch from a JSON file (array or { "memories": [...] }) or plain text (one per line)
node scripts/loob-remember.mjs --user-id <uuid> --source codex --file context.json

# pipe from another tool
echo "Pat is organizing the January salon" | \
  LOOB_USER_ID=<uuid> node scripts/loob-remember.mjs --stdin --tag foresight
```

The script is dependency-free (Node 18+) and is also wired as `npm run loob:remember`.

### MCP tools

With the MCP server connected (see above), set `LOOB_USER_ID` and optionally
`LOOB_API_URL` in its `env`, then use:

- `loob_remember` — save `content` or `memories[{ content, createdAt?, tags? }]` into
  that person's Memory Bank (`source` defaults to `mcp`).
- `loob_recall_memory` — search the person's Memory Bank by `query` (returns the same
  ranked notes the in-app chat uses).

Set `LOOB_INGEST_KEY` to a personal agent token (or the deployment's service key).
`loob_remember` with an `email` resolves the user without needing the UUID for service-key
callers; personal tokens implicitly target their own account.
