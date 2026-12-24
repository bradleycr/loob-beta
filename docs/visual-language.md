# Visual language

Loob uses a dark neutral interface with warm accents. The surfaces stay close to
the original dark scheme: near-black page tokens, the dark chat panel and the
soft radial gradient on desktop. Buttons, pills, highlights and status details
use rose, peach, ember orange and a fresh green. Deep purple and saturated blue
are avoided as accents; the muted dark panel values in the original skin stay
because they read as neutral black at UI scale.

## Palette

| Role | Token / value |
| --- | --- |
| Page ink | `--background-primary: #0F0F0F` |
| Secondary surface | `--background-secondary: #1A1A1A` |
| Soft surface | `--background-soft: #1e1e1e` |
| Chat panel | `--background-unified: #1a1b27` (original token, reads as dark charcoal) |
| Primary rose | `--primary-color: #FF93A4` |
| Primary rose dark | `--primary-color-dark: #E57C8C` |
| Green accent | `--accent-color: #61FFAE` |
| Error / destructive | `--error-color: #FF93A4` |
| Desktop chat stage | `#121212` plus `radial-gradient(circle at center, rgba(40,40,40,0.6), rgba(20,20,20,0.8))` |

Artwork still follows its own palettes: the pixel-art companions in
`public/creatures/pixel/`, the Host an event motifs in `public/motifs/`, the
avatar options in `lib/avatar.ts` (including the named Violet and Sky choices),
and inline generative-UI illustrations keep their original colours. Only
saturated blue and purple accents in the app chrome are swapped for warm or
green equivalents.

## Gradients and motion

Warm four-stop gradients are reserved for accents, not page backgrounds:

```css
linear-gradient(-45deg, #ff7a59, #ff5f8f, #ffb07a, #ffd2bd)
```

`app/globals.css` exposes the compact accent stops as `--liquid-gradient` and
`--liquid-gradient-soft`; buttons and titles keep the existing `gradient-shift`
idiom. The `loob-liquid-pan` and `loob-liquid-flow` keyframes drive small
animated accents such as primary buttons, progress bars and active pills.

Rules for motion:

- Large surfaces (page shells, chat canvas, profile, Loobrary, AboutTour page)
  keep static dark backgrounds and gradients. No page-wide colour washes.
- Animate only compact elements: tab pills, primary buttons, titles, progress
  bars, active tour steps, small status dots.
- Prefer `transform` / `opacity` or `background-position` on small boxes; avoid
  animated `filter: blur(...)` and avoid `background-attachment: fixed` with
  animation.
- Keep `prefers-reduced-motion: reduce` blocks in every component that adds an
  animation.
- The public tour's active step strip snaps into view with `behavior: 'auto'`
  so the highlighted step is never left offscreen while a scroll animation
  catches up.

## Purple and blue guardrail

The original dark skin contains a few near-black blue-grey values (chat panel
`#1a1b27`, dark slate borders and surfaces). Keep those neutral darks, but do
not add saturated blue or purple accents: primary actions use rose/orange,
success and informational highlights use green `#61FFAE`, and focus rings use
warm peach.

`tailwind.config.js` is back to the original tokens (`primary #a2577f`,
`secondary #985d6f`, `accent #674265`). Prefer CSS variables and explicit warm
or green stops in new UI code. If a cool literal is unavoidable, check that it
is a dark neutral surface rather than a visible blue or purple accent.
