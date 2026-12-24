# Chat interface

The companion chat is a progressive-disclosure surface built from small, local
React primitives rather than a heavyweight chat framework. The current
implementation lives in `components/ChatModal.tsx`, `components/ChatAnswer.tsx`,
and `components/ChatModal.css`; it reuses the existing `GenUICard`, companion
icons, Markdown stack, and Headless UI disclosure primitives.

## Structure

- **Bespoke pastel-tech skin** — the shell, welcome card, reply cards and composer
  use the same foundation as Host an event: deep indigo surfaces, pastel lavender /
  mint / blush / butter accents, hard 1px frames, offset pixel shadows, mono
  micro-labels, blueprint grid details, and `image-rendering: pixelated`
  companion sprites. Welcome is a compact left-aligned companion card with a
  framed pixel portrait and a three-tile command deck, not a centred hero with
  oversized type. The composer is a flat console panel with a chunky mint send
  key. These overrides live at the end of `ChatModal.css` under *Bespoke
  pastel-tech pass*; keep them when editing the earlier chat rules.
- **Shell and identity** — `ChatModal` renders a `.chat-shell` with a compact
  companion identity trigger (opens `CompanionManager`) and a **New chat**
  action. The active companion's `accent` is still passed into the shell as
  `--companion-accent` for existing components, but the Bespoke pass uses the
  fixed pastel palette so the chat matches the rest of the app.
- **Welcome** — `ChatWelcome` shows the companion avatar, greeting, description,
  three starter cards from the companion definition (`lib/companions.ts`, with a
  fallback for base/unknown companions), and a collapsed **Meet {name}** row
  for traits. Starter prompts are equal cards in a grid, not an inline chip row
  with an orphaned third item.
- **Messages** — `ChatUserBubble` renders right-aligned user messages without a
  redundant visible handle. `ChatAnswer` renders Markdown through
  `react-markdown` + `remark-gfm`, wraps tables, opens external links in a new
  tab with `noreferrer noopener`, and keeps a compact copy action.
- **Progressive disclosure** — Answers longer than 420 characters or 9 non-empty
  lines start collapsed (`Continue reading` / `Show less`). DeepSeek-style
  `<think>` / `<thinking>` blocks are split out with `splitReasoning()`, shown
  only when the user's `showThinking` setting is on, and hidden behind
  **Show reasoning**. `Meet {name}` uses the same Headless UI disclosure pattern.
- **Generative-UI bridge** — `ChatAnswer` reuses `GenUICard` for memory-created
  messages (`message.ui.type === 'memory-created'`). The latest answer can show
  up to two follow-up chips drawn from the companion's starter prompts, excluding
  the prompt just used. Clicking a card, follow-up chip, or memory-card action
  sends it through the same `handlePrompt` path.
- **Composer** — An auto-growing textarea (capped at 132px) sends on `Enter`;
  `Shift+Enter` inserts a line break; IME composition is respected. The send
  button is disabled only when the input is empty or the companion is busy, and
  shows a sending indicator while streaming.

## Layout notes

- Desktop: a centered 900px shell inside the existing page chrome; the scroll
  area owns vertical overflow so the composer stays docked.
- Mobile (`max-width: 767px`): full-bleed shell; the bottom padding accounts for
  the 48px global bottom navigation so the composer is never covered. The
  scrollbar is hidden on touch layouts.
- All new styles are namespaced under `.chat-redesign` in `ChatModal.css`; old
  rules remain for other surfaces that still use `Bubble`/`GenUICard` styling.

## Open-source pieces

| Piece | License | Use here |
| --- | --- | --- |
| `@headlessui/react` | MIT | Accessible `Disclosure` for **Meet {name}** and reasoning panels |
| `react-markdown` + `remark-gfm` | MIT | Safe Markdown, GFM tables, lists, links |
| `lucide-react` | ISC | Consistent icon set for send, chevrons, copy, sparkles |

Heavier agent-UI frameworks surveyed (OpenUI, assistant-ui, CopilotKit/AG-UI,
shadcn AI Elements, prompt-kit, Ant Design X) were not added: their thread
runtimes duplicate the existing streaming `useChat`/`/api/chat` path and would
add a large dependency surface to an AGPL-3.0-only app. The local primitives
above cover the same interaction patterns without locking the chat runtime.

## Tests

`components/__tests__/ChatAnswer.test.tsx` covers reasoning splitting, long-reply
thresholds, welcome prompt callbacks, the companion disclosure, Markdown link
safety, answer collapse/expand, reasoning disclosure gating, latest-only
follow-ups, copying, and typing/user-message states. Run it with:

```bash
npx jest components/__tests__/ChatAnswer.test.tsx --runInBand
```

The Jest config keeps the ESM Markdown dependency chain
(`react-markdown`, `remark-gfm`, `unified`, `micromark`, etc.) in the transform
allow-list.
