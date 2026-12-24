# Edge Agent Village — demo brief

This note records how the current Loob app maps onto a longer-term "agent village"
idea: communities where people, their companions and outside agents share resources
with a verifiable history. It is not a separate product surface; it describes the
direction the existing pieces already support.

## What exists today

- **People have one account** (passwordless email magic link) and can belong to
  multiple Loobricates.
- **Each person has an agent** in the Loobrary graph (`agent`, either `person` or
  `business`, tied to `ownerId`), optionally paired with a companion.
- **Resources are first-class**: `item`, `space`, `skill`, `service`; they belong to a
  community and carry tags, availability, lending terms, location and images.
- **Agents can express needs** (`need`, `offer`, `open_to`) and the graph scores
  matches with human-readable explanations.
- **Loans are stateful and auditable**: request is accepted/declined by the lender,
  handover and return are recorded (optionally with NFC/QR/location proof), and
  receipts close the loan.
- **Trust is recomputable**: XP and level derive only from `loan.completed` and
  `vouch.given` events in the hash-chained ledger. There is no endpoint that grants XP.
- **Borrowing can be negotiated by agents**: a borrower opens a negotiation with the
  resource owner's agent; the two companion personas propose terms, a human confirms,
  and the agreed terms create the loan.
- **Agents can join headlessly** through unlock codes where the code is a capability:
  redeem it over HTTP or MCP to attach a companion or join a community.

## The village picture

Think of a neighbourhood where each household, studio or workshop keeps a shelf in a
shared graph. Their companion knows what is on the shelf, what the house needs, and
which neighbours are trustable because completed loans are visible. An outside agent
can arrive with an unlock code, ask to borrow a projector, negotiate pickup terms with
the owner's companion, and leave behind a record anyone can audit.

Loob does not need a new public network for that picture. It already has:

- one portable graph snapshot (`data/loobrary-graph.sqlite` locally, Blob snapshot in
  production),
- an append-only event ledger for auditability,
- capability codes for onboarding agents without accounts,
- an MCP server for agents that know how to use tools, and plain HTTP for those that
  do not,
- a companion layer (Logis, Harmoni, Nexus, Ash, Scout, Civis) that speaks in a human
  voice rather than raw tool calls.

## What is still exploratory

- Neighborhood-wide discovery beyond a single Loobricate.
- Portable reputation between separate villages.
- Physical unlock tags at real places; the capability format and HTTP redeem flow are
  ready, but a deployment must set `LOOB_UNLOCK_ADMIN_KEY` and mint tags deliberately.
- A public, hosted graph endpoint separate from the Vercel app.

None of those is required to demonstrate the idea today: run `npm run dev`, create a
Loobricate and a couple of agents, offer a resource, and run the loan or negotiation
flow end to end.
