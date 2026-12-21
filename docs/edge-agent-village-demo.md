# Loob x Edge Agent Village Demo Brief

Last updated: April 29, 2026

## Product Read

Loob is closest to a **resource-sharing companion layer for real-world communities**. The strongest current demo is not full agent-to-agent governance yet; it is a credible slice of the future:

- A person enters Loob as themselves or anonymously.
- They pick or summon a companion persona.
- The companion helps them understand local resources, needs, memories, and community context.
- Map/resource/profile surfaces suggest how real-world place, trust, and access could become part of the agent's operating context.

For Edge Esmeralda, this can be framed as a prototype of the **human-facing side** of an Agent Village: the personal representative that knows its principal, resources, location context, and community graph.

## What Exists Today

- Companion personas with different roles (`Loob`, `Logis`, `Harmoni`, `Nexus`, `Ash`).
- A chat interface with model fallback plumbing and companion context hooks.
- Resource-sharing concepts: Loobrary entries, Loobricates, map views, add-entry flows.
- Location-aware mechanics: map UI, companion discovery locations, LoobCache treasure/radius patterns.
- Memory surfaces: Daily Dumps, Memory Bank, Smithery memory graph proxy routes.
- External channels: Telegram and Omi integrations that can be revived later for field use.

## What Does Not Exist Yet

Loob does **not** currently contain a true multi-agent coordination protocol. Missing pieces:

- Agent identities that can represent humans independently of a browser session.
- Structured requests, offers, counteroffers, commitments, expirations, and revocations.
- A negotiation ledger or interaction log suitable for research instrumentation.
- Governance workflows such as polls, deliberation summaries, coalition tracking, or allocation proposals.
- Human override/review surfaces for agent actions.

## Recommended Demo Narrative

Use Loob as a **living mock of a participant's personal village agent**:

1. The attendee opens Loob and continues anonymously or signs in.
2. They meet their companion and ask for help finding or offering a resource.
3. Loob shows how a companion could use profile, memory, map, and resource context.
4. Explain the next layer: in Edge mode, each participant's companion would also talk to other companions through a structured coordination protocol.

This keeps the demo honest: Loob is not yet the full plaza, but it is a working front door for one.

## MVP To Build For Edge

The smallest credible Edge pilot should add:

- `AgentProfile`: principal, goals, constraints, public/private preferences.
- `AgentRequest`: a structured need, offer, proposal, or governance question.
- `AgentMessage`: logged agent-to-agent interaction with participants, intent, payload, and outcome.
- `HumanReview`: a queue where a user can approve, reject, or revise their agent's proposed actions.
- `VillageGraph`: relationship/trust edges between humans, agents, resources, groups, and decisions.

These should start as simple database-backed API routes and admin/demo UI, not an overbuilt autonomous system.

## Production Readiness Priorities

- Keep anonymous demo access working so the app can be opened without database/user setup.
- Treat Telegram, Omi, Smithery, and admin tools as optional advanced channels.
- Hide or gate test/debug routes before a public pilot.
- Unify auth around one session model before real users rely on it.
- Keep build/deploy independent of live seed scripts or sleeping databases.

