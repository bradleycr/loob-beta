# Chat interface

The companion chat is a progressive-disclosure surface built from small, local
React primitives rather than a heavyweight chat framework. The current
implementation lives in `components/ChatModal.tsx`, `components/ChatAnswer.tsx`,
and `components/ChatModal.css`; it reuses the existing `GenUICard`, companion
icons, Markdown stack, and Headless UI disclosure primitives.

## Structure

- **Original chat skin** — the shell, welcome message, reply bubbles and
  composer use the app's original dark palette: a `#121212` desktop stage with
  the soft radial dark gradient, a `#1a1b27` unified chat panel, translucent
  dark assistant bubbles, warm rose/peach user bubbles, pastel pill starter
  prompts, and the peach-to-rose gradient **Send** button. Accents stay warm
  (rose, peach, ember orange) with green as the supporting accent; no saturated
  blue or purple accents. No blueprint grid, mono micro-labels, pixel frames or
  offset shadows in the chat itself. The boxed 800–900px desktop panel and
  full-bleed mobile sheet are kept. These rules live at the end of
  `ChatModal.css` under *Companion chat — original chat skin* and only restyle
  the `.chat-redesign` markup. Large chat surfaces keep their dark gradient
  static; only compact controls animate (see
  [Visual language](visual-language.md)).
- **Shell and identity** — `ChatModal` renders a `.chat-shell` with a compact
  companion identity trigger (opens `CompanionManager`) and a **New chat**
  action. The active companion's `accent` is still passed into the shell as
  `--companion-accent` for existing components.
- **Welcome** — `ChatWelcome` shows the companion avatar, greeting and
  description in one assistant-style bubble, three starter prompts from the
  companion definition (`lib/companions.ts`, with a fallback for base/unknown
  companions), and a collapsed **Meet {name}** row for traits. Starter prompts
  are pastel pills that wrap, not numbered command cards. The prompts are
  framed around the chat's four main jobs — planning events, finding things,
  adding things to the Loobrary, and starting or updating a Loobricate — while
  each companion keeps its own voice.
- **Messages** — `ChatUserBubble` renders right-aligned peach user messages
  without a redundant visible handle. `ChatAnswer` renders Markdown through
  `react-markdown` + `remark-gfm`, wraps tables, opens external links in a new
  tab with `noreferrer noopener`, and keeps a compact copy action that appears
  on hover/focus (always visible on touch).
- **Progressive disclosure** — Answers longer than 420 characters or 9 non-empty
  lines start collapsed (`Continue reading` / `Show less`). DeepSeek-style
  `<think>` / `<thinking>` blocks are split out with `splitReasoning()`, shown
  only when the user's `showThinking` setting is on, and hidden behind
  **Show reasoning**. `Meet {name}` uses the same Headless UI disclosure pattern.
- **Generative-UI bridge** — `ChatAnswer` reuses `GenUICard` for memory-created
  messages (`message.ui.type === 'memory-created'`). `ChatAnswer` still accepts
  a `followUps` prop for contextual chips supplied by a caller, but the live
  chat no longer invents "Keep going" chips from starter prompts. Clicking a
  card or memory-card action sends it through the same `handlePrompt` path.
- **Composer** — An auto-growing textarea (capped at 140px) sends on `Enter`;
  `Shift+Enter` inserts a line break; IME composition is respected. The send
  button is disabled only when the input is empty or the companion is busy, and
  shows a sending label while streaming. The keyboard hint stays available to
  screen readers but is visually hidden.

## Layout notes

- Desktop: the existing boxed panel (800px at 768px+, up to 900px on large
  screens) centered in the page chrome; the scroll area owns vertical overflow
  so the composer stays docked.
- Mobile (`max-width: 768px`): full-bleed shell; the container reserves 48px
  plus the safe-area inset for the global bottom navigation, and the composer
  wrapper is kept in normal flow so the input is never covered.
- All styles are namespaced under `.chat-redesign` in `ChatModal.css`; old
  rules remain for other surfaces that still use `Bubble`/`GenUICard` styling.

## Open-source pieces

| Piece | License | Use here |
| --- | --- | --- |
| `@headlessui/react` | MIT | Accessible `Disclosure` for **Meet {name}** and reasoning panels |
| `react-markdown` + `remark-gfm` | MIT | Safe Markdown, GFM tables, lists, links |
| `lucide-react` | ISC | Consistent icon set for send, chevrons, copy, reasoning |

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
