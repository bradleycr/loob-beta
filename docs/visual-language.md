# Visual language

Loob's interface is warm by design: deep warm ink, rose, peach and ember orange,
with a fresh green used sparingly as the supporting accent. Cool blues, indigos,
purples and cyans are not part of the palette.

## Palette

| Role | Token / value |
| --- | --- |
| Page ink | `--background-primary: #120b0d` |
| Secondary surface | `--background-secondary: #1c1114` |
| Soft surface | `--background-soft: #27171b` |
| Unified chat panel | `--background-unified: #1a1013` |
| Primary rose | `--primary-color: #ff8f9f` |
| Ember orange | `--secondary-color: #ff9d6e` |
| Green accent | `--accent-color: #8ce8b4` |
| Error / destructive | `--error-color: #ff8f9f` |

Artwork follows the same rule: the pixel-art companions in
`public/creatures/pixel/`, the Host an event motifs in `public/motifs/`, the
avatar palettes in `lib/avatar.ts`, and inline generative-UI illustrations do
not carry blue or purple hues.

## Liquid gradients

The signature gradient is the warm four-stop flow:

```css
linear-gradient(-45deg, #ff7a59, #ff5f8f, #ffb07a, #ffd2bd)
```

`app/globals.css` exposes it as `--gradient-primary` / `--liquid-gradient` and
adds `--liquid-gradient-soft` for large-surface washes. Components keep the
existing `gradient-shift` idiom for pill buttons and titles; the global
`loob-liquid-pan` and `loob-liquid-flow` keyframes drive single-layer and
multi-layer flows respectively. Gradient text and artwork use warm stops only.

## Motion and performance rules

Large animated background washes and giant blurred glows were removed after
they made the app feel laggy. Keep these rules when adding motion:

- Large surfaces (page shells, chat canvas, profile, Loobrary, AboutTour page)
  use **static** warm gradients only.
- Animate only compact elements: tab pills, primary buttons, titles, progress
  bars, active tour steps, small glows and status dots.
- Prefer `transform` / `opacity` or `background-position` on small boxes; avoid
  animated `filter: blur(...)` and avoid `background-attachment: fixed` with
  animation.
- Keep `prefers-reduced-motion: reduce` blocks in every component that adds an
  animation.
- The public tour's active step strip snaps into view with `behavior: 'auto'`
  so the highlighted step is never left offscreen while a scroll animation
  catches up.

## Tailwind guardrail

`tailwind.config.js` remaps Tailwind's cool colour families so legacy utility
classes cannot reintroduce blue or purple: `gray` / `slate` / `zinc` /
`neutral` resolve to the warm stone ramp, `blue` / `sky` / `cyan` to orange,
`indigo` / `purple` / `violet` / `fuchsia` to rose, and `teal` to emerald.
Prefer CSS variables and explicit warm stops in new UI code.
