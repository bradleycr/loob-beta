# Loobrary Graph

Loob's community resource graph: who has what (items, spaces, skills, services),
what they need, and the verified history of what has actually changed hands.
Trust is **derived** from that history — never stored, never purchasable.

Code: `lib/loobrary/{types,db,trust,engine,http}.ts`, REST route at
`app/api/loobrary/[[...path]]/route.ts`, MCP server at `mcp/loobrary-server.ts`.

## Storage

One SQLite file (`data/loobrary-graph.sqlite`, env `LOOBRARY_DB_PATH`) via
Node's built-in `node:sqlite` (Node 22.5+, no native dependency). Tables are
created by `db.ts` on first open (WAL mode, `busy_timeout=5000`):

| table | columns |
|---|---|
| `nodes` | `id TEXT PK`, `kind TEXT`, `name TEXT`, `data TEXT` (JSON), `created_at`, `updated_at` |
| `edges` | `id INTEGER PK`, `src`, `dst`, `rel`, `data TEXT` (JSON), `created_at`, `UNIQUE(src,dst,rel)` |
| `events` | `seq INTEGER PK AUTOINCREMENT`, `type`, `agent_id`, `data TEXT`, `created_at`, `prev_hash`, `hash` |

`edges` are a property graph keyed by `rel`; `addEdge` upserts on
`(src,dst,rel)` and `neighbors(id, rel, direction)` joins edges to nodes.

### Nodes

`kind` is one of `community`, `agent`, `resource`, `intent`, `loan`, `tag`.
The domain object is stored whole in `data` (see `types.ts`):

- **community**: `id, name, description?, location?, loobricateId?, createdAt`
- **agent** ("the Pokémon"): `id, kind: person|business, ownerId, name,
  description?, companionId?, communityId?, createdAt`; `ownerId` ties an agent
  to its real human/business owner.
- **resource**: `id, kind: item|space|skill|service, title, description,
  category?, tags[], communityId?, ownerAgentId, location?, availability?:
  available|on_request|unavailable, lendingTerms? {free, deposit, currency,
  notes}, business? {name, url, description, address, perk}, photos?,
  createdAt, updatedAt`. Tags are slug-normalised; the resource kind and
  category are added as tags automatically.
- **intent**: `id, agentId, kind: need|offer|open_to, text, tags[], category?,
  communityId?, active, createdAt`.
- **loan**: `id, resourceId, resourceTitle?, resourceKind?, lenderAgentId,
  borrowerAgentId, status, note?, proof?, timeline[], createdAt, updatedAt,
  completedAt?`; `timeline` entries are `{at, actorAgentId, action: request |
  accept | decline | handover | return | receipt | cancel, note?, proof?}`.
- **tag**: created on demand with id `tag:<slug>`, `name = slug`.

### Edges

| rel | src → dst | created when |
|---|---|---|
| `MEMBER_OF` | agent → community | `registerAgent` with `communityId` |
| `OWNS` | agent → resource | `offerResource` |
| `IN_COMMUNITY` | resource → community | `offerResource` with community |
| `HAS_TAG` | resource / intent → tag | on offer / express / tag refresh |
| `EXPRESSES` | agent → intent | `expressIntent` |
| `FOR_RESOURCE` | loan → resource | `requestLoan` |
| `REQUESTS` | borrower → loan | `requestLoan` |
| `LENDS` | lender → loan | `requestLoan` |
| `LENT` | lender → borrower | `handover` (data `{loanId}`) |
| `VOUCHES` | fromAgent → toAgent | `vouch` (data `{loanId}`) |

### Event ledger

Every state change appends one event via `appendEvent(type, agentId, data)`.
Each row stores `prev_hash` (previous row's `hash`, or `genesis`) and
`hash = sha256(prevHash + '|' + JSON.stringify({data, type, agentId,
createdAt}))`. `verifyLedger()` recomputes the chain and reports
`{ok, count, head?, brokenAt?}`; truncating or editing history breaks it.

Event types: `community.registered`, `agent.registered`, `resource.offered`,
`intent.expressed`, `loan.requested`, `loan.accepted`, `loan.declined`,
`loan.cancelled`, `loan.handover`, `loan.returned`, `loan.completed`
(carries `resourceKind`, `proof`, `communityId`, `tags`), `vouch.given`.

## Trust, XP and levels

`trust.ts` computes everything from `loan.completed` and `vouch.given` events
— there is no API that grants XP, and changing the rules later only changes
what is recomputed from the ledger.

- **XP sources**: lender on `loan.completed` earns `BASE_XP[kind]` — item 25,
  service 25, skill 30, space 35; borrower earns `BORROWER_XP` = 8. Proof of
  presence at handover (`nfc`, `qr`, `location`) adds `PROOF_BONUS` = 10
  (never `manual`, never on a capped loan). A vouch gives the recipient
  `VOUCH_XP` = 5.
- **Same owner**: if lender and borrower share `ownerId`, the loan earns 0
  (flagged `same owner` in the trust entries).
- **Diminishing returns per pair**: within a rolling `PAIR_WINDOW_DAYS` = 30
  day window between the same two agents, completed loans count ×1, ×0.6,
  ×0.4, then 0 (`PAIR_WINDOW_MAX` = 3).
- **Daily cap**: at most `DAILY_XP_LOANS` = 5 XP-bearing completions per agent
  per UTC day; later ones count 0.
- **Vouches**: only on a completed loan, only between the two parties, one per
  loan per direction; further vouches from the same counterparty within 30
  days count 0.
- `computeAgentTrust` returns `{agentId, xp, level, entries[], totals
  {loansGiven, loansTaken, distinctCounterparties, vouchesReceived,
  completedLoans, xpBearingLoans}}`; every `entries` row has `xp`, `reason`
  and optional `capped` / `capReason`.

Levels (`levelForXp`): 1 Seed (0), 2 Sprout (30), 3 Giver (100), 4 Host (240),
5 Steward (500), 6 Patron (1000), 7 Luminary (2000), 8 Architect (4000).
`LevelInfo` also returns `nextLevelAt`, `nextTitle`, `xpToNext`, `progress`.

## Loan state machine

```
requested --accept(lender)--> accepted --handover(lender)--> active
   |--decline(lender)--> declined      |--cancel(either)--> cancelled
   |--cancel(either)--> cancelled      `--return(borrower)--> returned_pending
                                        `--receipt(lender)--> completed
```

- `requestLoan`: resource must exist and not be `unavailable`; self-loans and
  same-owner loans are rejected (400); only one open loan per resource
  (`requested | accepted | active | returned_pending`) → 409 `already_on_loan`.
  First timeline entry is `request` by the borrower.
- `transitionLoan`: validates status/actor from the table above (409
  `invalid_transition`, 403 `forbidden`); `handover` may carry `proof
  {method: nfc|qr|location|manual, tagId?, lat?, lng?}` (stored on the loan);
  `receipt` sets `completedAt` and appends `loan.completed`, which is what
  awards XP; every transition appends a timeline entry and an event.
- `vouch({fromAgentId, toAgentId, loanId})`: loan must be `completed`, both
  ids must be the two parties, one vouch per (loan, from) → 409.

## Intents and matching

`expressIntent` stores a `need`, `offer` or `open_to` for an agent and
indexes its tags. `findMatches(intentId, {limit})` (default 10, max 50) matches
a **need** against resources not owned by the same agent/`ownerId` (unavailable
ones are kept but flagged `currently unavailable`), and an **offer** /
**open_to** against other agents' active **needs**.

Score (`scoreOverlap`): +3 per shared tag; +2 if categories match (slug); +1
per shared text token (lowercased, split on non-alphanumerics, tokens < 3
chars and stop words dropped, capped at 6, plus the matched words); +1.5 if
both sides share a community. Score 0 is dropped; results sort by score
descending and carry `why[]` strings explaining each contribution.

## Nudges and briefing

`getNudges(agentId)` returns `Nudge[]` (`{id, kind, text, ask?, data?}`) for a
companion to bring to its human: `loan_action` (requested loan where it is
lender → accept; `returned_pending` where it is lender → receipt; `active`
where it is borrower → return); `vouch` (completed loan it has not vouched
on); `match_found` (community needs, first 20, overlapping one of its offered
resources with score ≥ 3); `match_found` (its own `need` intents that have
matches, naming the top one); `level_progress` (XP to next level, omitted at
max level); `share_something` (prepended only if it has offered nothing yet);
and `share_something` with `data.business` for business agents with no
business info on their offers. Each nudge's `ask` is a ready-to-say question.

`getAgentBriefing` bundles `{agent, trust, nudges, pendingLoans, topAsk,
ledger}` — `topAsk` prefers the first `share_something | loan_action |
match_found` nudge. `getLeaderboard(communityId?, limit=20)` sorts agents by
trust XP then name (`agent, xp, level, title, loansGiven, vouchesReceived`).

## REST surface

Base `/api/loobrary`. `LOOBRARY_API_KEY`, if set, requires header
`x-loobrary-key` on every route except `health`. Errors are `{error, code}`
with `LoobError.status` (400/403/404/409).

```
GET  /health                              -> ok, db path, stats, ledger
GET  /stats                               -> node counts, event count, ledger check
GET  /search?q=&limit=                    -> resources, intents, agents, communities scored by token hits
GET  /resources?kind=&tag=&communityId=&agentId=&q=&business=1&available=1&limit=&offset=
POST /resources                           {agentId, kind, title, description?, tags?, category?, communityId?, location?, lendingTerms?, business?}  201
GET  /resources/:id                       -> resource + owner + ownerTrust
PATCH /resources/:id                      {actorAgentId, title?, description?, tags?, availability?, ...} (owner only)
GET  /agents?communityId=
POST /agents                              {ownerId, name, kind?, communityId?, description?}  201
GET  /agents/:id                          -> agent + trust + nudges
GET  /agents/:id/nudges
GET  /agents/:id/briefing                 -> trust + nudges + pendingLoans + topAsk + ledger
GET  /leaderboard?communityId=&limit=
GET  /intents?kind=&communityId=&agentId=
POST /intents                             {agentId, kind: need|offer|open_to, text, tags?, category?, communityId?}  201
GET  /intents/:id
GET  /intents/:id/matches?limit=
POST /loans                               {resourceId, borrowerAgentId, note?}  201
GET  /loans?agentId=&status=&resourceId=
GET  /loans/:id
POST /loans/:id/transition                {action, actorAgentId, note?, proof?} -> {loan, giverTrust}
POST /vouch                               {fromAgentId, toAgentId, loanId}
GET  /loobricates                          -> {loobricates, communities} (app rows merged with graph communities)
POST /loobricates                          {name, description?, ownerId?, ownerName?, location?, tags?, adminUsername?, adminPassword?} -> 201 {loobricate, community, agent?}
GET  /loobricates/:id                      -> one Loobricate (app id or community id)
POST /loobricates/:id/join                 {agentId?, ownerId?, name?}  (idempotent)
POST /loobricates/:id/resources            {agentId?|ownerId?+name?, kind, title, description?, category?, tags?, location?, availability?, lendingTerms?} -> 201
GET  /communities
POST /communities                         {name, description?, location?, loobricateId?}  201
POST /communities/sync                    (imports Loobricates from the app store)
GET  /communities/:id
GET  /communities/:id/graph               -> nodes + edges + stats for visualisation
GET  /                                    -> endpoint index
```

All Loobricate bridging lives in `lib/loobrary/loobricates.ts`; the app
store row (`usersandloobricates`) and graph community (`com_…`) are created
together under `runWithBlobGraph`, and join/offer write both the app members
and graph edges. `POST /api/loobricates` uses the same module. The app's
Loobrary tab reads `GET /loobricates` to show connected Loobricates and
filter/share into them.

`GET /health` returns `{ok, db, nodes: {agents, communities, resources,
intents, loans}, events, ledger: {ok, count, head}}`.

## MCP tools

`mcp/loobrary-server.ts` exposes the same engine over stdio JSON-RPC
(`npm run loobrary:mcp`, logs to stderr, shares `.env.local`) with tools
`loob_register_community`, `loob_register_agent`, `loob_offer_resource`, plus the Loobricate bridge tools
`loob_list_loobricates`, `loob_create_loobricate`, `loob_join_loobricate`,
`loob_add_to_loobricate` (join if needed + offer resource in one call),
`loob_list_resources`, `loob_express_need`, `loob_find_matches`, `loob_search`,
`loob_request_loan`, `loob_transition_loan`, `loob_vouch`, `loob_list_loans`,
`loob_agent_status`, `loob_agent_nudges`, `loob_agent_briefing`,
`loob_leaderboard`, `loob_community_graph`, `loob_stats`, plus the
`companion_check_in` prompt built from `getAgentBriefing`. Missing required
arguments return a `{error, code: 'missing_arg'}` tool error.

## Storage swap path

`engine.ts` never writes SQL: it only calls the helpers exported by `db.ts` —
`putNode`, `getNode`, `updateNodeData`, `listNodes`, `countNodes`, `addEdge`,
`removeEdges`, `neighbors`, `edgesFor`, `appendEvent`, `listEvents`,
`eventCount`, `verifyLedger`, `getDbPath`, `resetDb`. Moving to Kuzu,
SurrealDB or any Cypher/graph engine is a new adapter with the same exports
(nodes/edges/events; recursive-CTE walks become Cypher traversals) wired in
place of `db.ts`; types, trust rules, loan state machine, scoring and HTTP
stay unchanged. Keep the ledger append-only and hash-chained so trust remains
recomputable.
