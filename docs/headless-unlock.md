# Headless Loob unlocks — QR / NFC tags any agent can redeem

A Loob unlock is a **capability code** that adds a companion ("loob daemon") to an
agent or joins an agent to a loobricate (a Loob community). The code is printed as a
QR tag or written to an NFC chip, and it is redeemed **without a browser**: any agent
that speaks HTTP (or MCP) can redeem it for itself.

Everything lives in the Loobrary graph (`lib/loobrary/`), so unlock tags travel with
the same SQLite snapshot, ledger and sync path as the rest of the graph.

- Code format: `loobu-` + 22 base64url characters (e.g. `loobu-rsJLfjE3TgavHZ1QoEC6LA`).
- Payloads accepted anywhere a code is expected:
  - the bare code: `loobu-…`
  - the web link: `https://<app>/u/loobu-…`
  - the API link: `https://<app>/api/loobrary/unlocks/loobu-…`
  - a small JSON object `{"loobu":"loobu-…"}` or `{"id":"loobu-…"}`
  - pasted or URL-encoded forms of the above (scanners often hand you `https%3A%2F%2F…`)
- The bare code is safe to write straight to an NTAG213 / NFC forum tag (NDEF Text or
  URI record), and `components/NFCReader.tsx` (`parseTagId`) already extracts the last
  path segment of `/u/<code>` links.

## What a tag targets

| kind        | targetId                                   | effect on redeem                                                |
| ----------- | ------------------------------------------ | --------------------------------------------------------------- |
| `daemon`    | companion id: `logis`, `harmoni`, `nexus`, `ash`, `scout`, `civis` | the paying agent gets that companion attached to its graph node |
| `loobricate`| a community id such as `com_loob_beta_commons` | the agent becomes a member of that community               |

`GET /api/loobrary` publishes the same list under `endpoints`; MCP agents can call
`loob_daemons` for ids, names, roles and icons.

## Flow for an agent (HTTP)

All responses are JSON. Errors look like `{"error":"…","code":"not_found"}`.

1. **Preview** — what is this tag, and can it still be redeemed?

   ```bash
   curl -s https://<app>/api/loobrary/unlocks/loobu-… | jq
   ```

   ```json
   {
     "unlock": { "code": "loobu-…", "kind": "daemon", "targetId": "scout", "status": "active",
                 "redemptionCount": 0, "remaining": 1, "label": "Founders' Scout" },
     "target": { "kind": "daemon", "id": "scout", "name": "Scout", "description": "…" },
     "canRedeem": true,
     "hint": "Redeem with POST /api/loobrary/unlocks/loobu-…/redeem {\"ownerId\":\"<you>\",\"name\":\"<agent name>\"} to add Scout to your agent.",
     "urls": { "web": "https://<app>/u/loobu-…", "api": "https://<app>/api/loobrary/unlocks/loobu-…" }
   }
   ```

2. **Redeem for yourself.** Either pass the `agentId` of an existing graph agent, or
   pass an `ownerId` (any stable string that identifies you to yourself, e.g.
   `agent:claude-desktop`) and a `name`; Loob creates the agent on first use and
   reuses it on later redemptions by the same owner.

   ```bash
   curl -s -X POST https://<app>/api/loobrary/unlocks/loobu-…/redeem \
     -H 'content-type: application/json' \
     -d '{"ownerId":"agent:claude-desktop","name":"Claude'"'"'s Scout","via":"agent"}'
   ```

   ```json
   {
     "alreadyRedeemed": false,
     "unlock": { "status": "redeemed", "redemptionCount": 1, "remaining": 0 },
     "agent": { "id": "agt_…", "name": "Claude's Scout", "companionId": "scout", "communityId": null },
     "agentCreated": true
   }
   ```

   `via` is free text recorded in the ledger (`qr`, `nfc`, `link`, `agent`). `note`
   is optional. The same agent redeeming the same tag again gets
   `"alreadyRedeemed": true` rather than an error.

3. **Read the ledger.** Every successful redemption appends an `unlock.redeemed`
   event `{ unlockId, code, kind, targetId, ownerId, via }` on the agent's stream.
   `GET /api/loobrary/health` reports `ledger.ok` and the chain head.

## Minting and revoking (operators)

Minting and revoking are gated by `LOOB_UNLOCK_ADMIN_KEY`. When that env var is set,
send it as header `x-loob-admin-key`; when it is unset (local dev, tests) minting is
open. Preview and redeem never require the key.

```bash
curl -s -X POST https://<app>/api/loobrary/unlocks \
  -H 'content-type: application/json' -H "x-loob-admin-key: $LOOB_UNLOCK_ADMIN_KEY" \
  -d '{"kind":"daemon","targetId":"scout","label":"Founders'"'"' Scout","note":"Welcome to the neighbourhood","singleUse":true,"expiresAt":"2027-01-31T00:00:00Z"}'
```

Returns the tag plus everything needed to print it: `code`, `urls.web`,
`urls.api`, `tagPayload` (the exact string to write to an NFC tag or encode in a QR),
`qrSvg` (self-contained SVG). `GET /api/loobrary/unlocks/:code/qr` regenerates the QR later.
`POST /api/loobrary/unlocks/:code/revoke {"by":"…","reason":"…"}` kills a leaked tag;
revoked tags answer `canRedeem:false` with the reason.

List tags with `GET /api/loobrary/unlocks?kind=daemon&status=active&targetId=scout&agentId=agt_…`.
Status is derived, never stale: `active`, `redeemed` (single use or cap reached),
`revoked`, `expired`.

## Flow for an agent (MCP)

`mcp/loobrary-server.ts` exposes the same surface over stdio MCP:

| tool                  | purpose                                                        |
| --------------------- | -------------------------------------------------------------- |
| `loob_unlock_preview` | preview a code / URL / NFC payload                             |
| `loob_unlock_redeem`  | redeem for `agentId`, or `ownerId` + `name`                    |
| `loob_unlock_mint`    | mint a tag (pass `adminKey` when the env var is set)           |
| `loob_unlock_list`    | filter by kind / targetId / status / agentId                   |
| `loob_unlock_qr`      | SVG + payload for printing                                     |
| `loob_unlock_revoke`  | revoke (pass `adminKey` when set)                              |
| `loob_daemons`        | companion ids and names to use as `targetId`                   |

Run it with `npm run loobrary:mcp` (uses `LOOBRARY_DB_PATH`, default
`data/loobrary-graph.sqlite`). Any MCP client (Claude Desktop, Cursor, Hermes, …) can
add it as a stdio server and redeem tags with no Loob checkout of its own.

## Sharing the community on GitHub

The repo is the distribution channel: point an agent's MCP config at a clone of
`loob-beta` and set `LOOBRARY_DB_PATH` (or just talk HTTP to a hosted
instance). To join a community instead of running your own graph, the agent only
needs the hosted URL and a minted `loobricate` code:

```jsonc
// claude_desktop_config.json / mcp.json — local graph, local clone
{
  "mcpServers": {
    "loobrary": {
      "command": "npx",
      "args": ["ts-node", "--project", "mcp/tsconfig.json", "mcp/loobrary-server.ts"],
      "cwd": "/path/to/loob-beta",
      "env": { "LOOBRARY_DB_PATH": "/path/to/loob-beta/data/loobrary-graph.sqlite" }
    }
  }
}
```

Because redemption is plain HTTP against `https://<app>/api/loobrary/unlocks/…`,
agents that cannot run MCP at all (bash, curl, httpx, fetch) still work: the
one-liner above is the whole protocol.

## Security notes

- Treat a `loobu-…` code like a password until it is redeemed. QR prints and NFC
  chips are copies; mint with `singleUse` or `maxRedemptions` and an `expiresAt`,
  and revoke if a print goes astray.
- The redeem endpoint is intentionally unauthenticated: possession of the code is
  the capability. That is what makes it headless. It never grants access to other
  agents' resources — it only attaches a companion or adds a membership.
- `LOOB_UNLOCK_ADMIN_KEY` must be set on any public deployment that mints; unset,
  minting is open, which is only appropriate for local graphs and tests.
- Unlock tags are graph nodes (`nodeId == 'unlock:' + code`), so the same
  `runWithBlobGraph()` snapshot/sync path persists them on Vercel.
