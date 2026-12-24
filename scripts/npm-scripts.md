# npm scripts

Run scripts from the repository root with `npm run <name>`. The table is a quick map;
`package.json` is the source of truth.

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js dev server on `http://localhost:3000`. |
| `npm run build` | Production build. |
| `npm run start` | Serve the production build locally. |
| `npm run lint` | Run ESLint. |
| `npm run loobrary:mcp` | Start the stdio MCP server (`mcp/loobrary-server.ts`) for agents. |
| `npm run loob:remember -- "<text>"` | Push a note from an external agent into a Loob account's Memory Bank. Requires `LOOB_INGEST_KEY` and `LOOB_USER_ID` (or `--email`). |

Tests are currently run directly with Jest:

```bash
npx jest --runInBand
```

To typecheck the app and tests:

```bash
npx tsc --noEmit -p tsconfig.json
```

The MCP server has its own TypeScript project:

```bash
npx tsc --noEmit -p mcp/tsconfig.json
```

## Memory ingest examples

```bash
# single note
LOOB_INGEST_KEY=loob_mem_… LOOB_USER_ID=<uuid> \
  npm run loob:remember -- "Prefers borrowing tools on Sundays; has a car."

# structured batch from a file
LOOB_INGEST_KEY=loob_mem_… LOOB_USER_ID=<uuid> \
  node scripts/loob-remember.mjs --source claude-code --file context.json

# from stdin
echo "Pat is working on the January event" | \
  LOOB_INGEST_KEY=loob_mem_… LOOB_USER_ID=<uuid> \
  node scripts/loob-remember.mjs --stdin
```

`LOOB_API_URL` defaults to `http://localhost:3000`; point it at
`https://loob.vercel.app` for production. The script prints how many notes were saved
and how many duplicates were skipped, and exits non-zero on auth or validation errors.

## Other directories

- `scripts/` contains seeding, ingest and maintenance utilities. Prefer adding a small
  script here over one-off shell history.
- `data/` is local-only runtime state (`data/local-db`, `data/uploads`, the SQLite
  graph). It is git-ignored; never commit it.
