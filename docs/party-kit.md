# Bespoke Party kit (Loobrary)

The Loobrary is Loob's **lending library**: gear, spaces, skills and services shared by
people nearby. The **Bespoke Party kit** is its collectible layer — a set of pixel-art
motifs you gather while planning a party, and then turn into real borrowing.

## The Bespoke look

- **Pastel tech**: lavender (`#b9a7ff`), sky (`#9bd8ff`), mint (`#9fe8d4`), blush
  (`#ffb7d5`) and butter (`#ffe6a3`) on deep navy (`#20233d`), with chunky 1px outlines
  and a soft dark base shadow.
- **Pixel first**: sprites are hard-edged grids rendered crisp with
  `image-rendering: pixelated`; no gradients inside the art. This is deliberately less
  polished than the old SVG companion portraits.
- Companion sprites use a **24×24** logical grid; object/space motifs use **32×32** so
  the props stay readable at card size. They are exported at 8× (192px / 256px PNG).

## Assets

| Path | Contents |
| --- | --- |
| `public/creatures/pixel/{harmoni,logis,nexus,ash,scout,civis}.png` | Pixel companion sprites; `lib/companions.ts` points every picker, chat avatar, map marker and unlock target at these. The older `public/creatures/*.svg` files are kept for legacy references. |
| `public/motifs/*.png` | The eight Party kit motifs: `speaker-stack`, `microphone`, `dj-decks`, `disco-ball`, `singer`, `dancer`, `main-hall`, `basement-bar`. |

The art is static, versioned and served from `/public`; it never goes through image
storage and is not user-uploaded.

## Motif model

`lib/motifs.ts` is the single source of truth:

- `PARTY_MOTIFS` — id, name, kind (`Gear` / `Talent` / `Space`), blurb, image path,
  match rule and hunt prompt.
- `matchKinds` + `keywords` — how a motif recognises its real-world version on the shelf.
  Matching is kind-aware (a space cannot satisfy a gear motif) and scans title,
  description, category and tags.
- `matchingResources(motif, resources)` and `motifCompletion(ids)` are pure helpers.
- Adding a motif means adding its PNG under `public/motifs/` and one entry in
  `PARTY_MOTIFS`; the kit grid, tour and progress count pick it up automatically.

## How it works in the app

`components/LoobraryView.tsx` adds a **Party kit** tab inside the Loobrary:

- **Collect** a motif to add it to your kit. The kit persists per browser in
  `localStorage` under `loob.partyKit.v1` as a list of motif ids.
- Each card shows its kind and an **On shelf · N** badge when the current Loobrary
  listings match it (for example the seed `PA sound system` matches `speaker-stack`, and
  the `60 m² studio` matches `main-hall`).
- **Find real one** opens the hunt modal:
  - lists matching real listings on the shelf, with **Ask to borrow** starting the normal
    agent-to-agent negotiation;
  - **Share one** opens the share form prefilled with the motif's kind, title, blurb and
    starter tags;
  - **Send {companion} hunting** closes Loobrary, switches to chat and sends the motif's
    `huntPrompt` through the `loob:chat-prompt` window event. `ChatModal` listens for it
    and appends it as a user turn.
- The Browse tab carries a compact Party kit banner that returns to the kit tab.
- The hero eyebrow reads **Bespoke lending library** and the subtitle names the Loobrary
  as a lending library.

The **public tour** (`/about`, `components/AboutTour.tsx`) has eight steps now: the new
step 04, *Collect the motifs. Then find the real thing.*, shows the eight motifs and how
the kit turns into an agent hunt. Later step numbers were shifted; keep the tour copy in
sync if the kit changes.

## Guardrails

- Motifs are for planning and collecting only. They never confer trust or unlock
  standing: trust on the shelf is earned only by completed lending.
- No new API routes or database collections were added; collection state is local, and
  real-world actions reuse the existing Loobrary negotiation and share endpoints.
- Pixel art is original procedural art generated from fixed grids (no AI-generated
  images) to keep the look bespoke and reproducible.
