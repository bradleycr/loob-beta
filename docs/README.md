# Loob documentation

These docs describe the app as it ships today. If a detail here disagrees with the
code, the code wins; please open a PR that fixes the doc (or the code).

| Document | What it covers |
| --- | --- |
| [Development](development.md) | Local setup, runtime data stores, testing, CI, common tasks and troubleshooting for contributors and their agents. |
| [Authentication](authentication.md) | Passwordless email magic links, signed browser sessions, admin access, and the three ways to authenticate Memory API calls. |
| [Chat interface](chat-interface.md) | Companion chat in the app's original dark skin, starter prompts for the four main jobs, progressive disclosure, generative-UI card reuse, and the open-source Markdown/disclosure primitives behind it. |
| [Visual language](visual-language.md) | Loob's dark neutral surfaces, warm rose/peach accents, green accent, compact liquid gradients, and the rules for keeping purple and blue out of accents. |
| [Host an event](host-event.md) | Bespoke pixel-art design language, the fifteen event needs, shelf matching, agent-to-agent sourcing and the batched green-light email. |
| [Loobrary graph](loobrary-graph.md) | The community resource graph: nodes, edges, event ledger, trust rules, loan state machine, agent negotiations, REST and MCP surfaces. |
| [Headless unlocks](headless-unlock.md) | QR/NFC capability codes that add a companion or Loobricate membership to an agent without a browser. |
| [Image storage](IMAGE_STORAGE.md) | Upload limits, generated illustrations and the IPFS → Vercel Blob → local disk fallback order. |
| [Edge Agent Village brief](edge-agent-village-demo.md) | How Loob maps to a wider agent-village vision. |

## Product tour

The public, signed-out Onboarding surface is **`/about`** (`app/about/page.tsx`,
`components/AboutTour.tsx`). It is a six-step, click-friendly walkthrough covering
the companion bond, the Loobrary, the Host an event flow, Loobricates, borrowing,
and the Explore map with joining. The step strip automatically scrolls
the active step into view whenever the step changes. It is linked from the signed-out login screen and intentionally bypasses the
splash/auth gate in `components/ClientLayout.tsx`. Keep its copy and screens in sync
with real app behaviour when shipping visible product changes.

## Repository quick links

- [README](../README.md): product overview, quickstart, environment, deploy notes.
- [CONTRIBUTING](../CONTRIBUTING.md) and [AGENTS.md](../AGENTS.md): how to contribute, by hand or with an AI coding agent.
- [Development](development.md): architecture, data stores, tests, common tasks.
- [API surface](../README.md#api-and-agent-surfaces): memory, graph and agent entry points.
- [Legacy docs archive](../archive/legacy-docs/README.md): retired engineering notes kept
  for history only.
