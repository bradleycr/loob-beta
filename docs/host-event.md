# Bespoke host an event

The Loobrary is Loob's **lending library**: gear, spaces, skills and services shared by
people nearby. **Host an event** is the planning layer inside Profile: the host names an
event, picks pixel-art needs, and their companion goes out to source real listings and
negotiate with other owners' agents.

## The Bespoke look

- **Pastel tech**: lavender (`#b9a7ff`), sky (`#9bd8ff`), mint (`#9fe8d4`), blush
  (`#ffb7d5`) and butter (`#ffe6a3`) on deep navy (`#20233d`), with hard 1px outlines
  and offset pixel shadows.
- **Pixel first**: sprites are hard-edged grids rendered crisp with
  `image-rendering: pixelated`; no gradients inside the art.
- Companion sprites use a **24×24** logical grid; object/space needs use **32×32** so
  the props stay readable at card size. They are exported at 8× (192px / 256px PNG).

## Assets

| Path | Contents |
| --- | --- |
| `public/creatures/pixel/{harmoni,logis,nexus,ash,scout,civis}.png` | Pixel companion sprites; `lib/companions.ts` points every picker, chat avatar, map marker and unlock target at these. The older `public/creatures/*.svg` files are kept for legacy references. |
| `public/motifs/*.png` | Fifteen event needs: `main-hall`, `basement-bar`, `catering`, `bar-service`, `speaker-stack`, `microphone`, `dj-decks`, `party-lights`, `disco-ball`, `tables-seating`, `singer`, `dancer`, `photographer`, `volunteers`, `first-aid`. |

The art is static, versioned and served from `/public`; it never goes through image
storage and is not user-uploaded.

## Need model

`lib/motifs.ts` is the single source of truth:

- `EVENT_NEEDS` — fifteen needs with id, name, kind (`Space` / `Gear` / `Talent` /
  `Food & drink` / `Crew`), blurb, image path, match rule and keywords.
- `matchKinds` + `keywords` — how a need recognises its real-world listing on the shelf.
  Matching is kind-aware (a space cannot satisfy a gear need) and scans title,
  description, category and tags.
- `matchingResources(need, resources)` and `buildHostPrompt(...)` are pure helpers.
  The prompt builder stays in the library for companion/chat surfaces and tests.
- Adding a need means adding its PNG under `public/motifs/` and one entry in
  `EVENT_NEEDS`; the picker, tour and need grid pick it up automatically.

## How it works in the app

`components/Profile.tsx` shows a **Host an event** card above the profile hub. Clicking
it opens `components/HostEvent.tsx`:

1. **Name the event** and **pick what you need** from the fifteen icon tiles. Tiles
   show an **On shelf · N** badge when current Loobrary listings match.
2. **Add your own needs** (up to eight) when the catalogue misses something.
3. **Send {companion} to source & negotiate** posts to
   `POST /api/loobrary/host-events` with the event name, owner id and one need per
   selected tile/custom item, including the best matching listing id for shelf matches.

The server route (in `lib/loobrary/http.ts`) then:

- finds or registers the host's Loobrary agent by `ownerId`;
- starts one agent-to-agent negotiation per matched shelf listing (idempotent, so a
  repeated briefing reopens the same conversations);
- records unmatched needs (`no_listing`, `listing_missing`, `duplicate_listing`,
  `own_listing`, `negotiation_failed`);
- sends **one batched green-light email** to the host via `notifyHostEventDigest` in
  `lib/loobrary/notify.ts`, listing proposed deals, links and still-needed items. The
  other owner gets the normal single deal nudge.

The result screen shows proposed deals and what is still needed. **Open proposed deals**
switches to the Loobrary Loans tab and opens the first negotiation via the
`loob:open-negotiation` window event. The event name and needs are remembered locally
under `loob.hostEvents.v1` so the profile card can show the last sourcing run.

## Trust gates

The flow is explicit about access: if a venue or object needs a visit, proximity, or a
QR scan at a Loobricate, the companion flags it instead of bypassing it. Host-an-event
does not mint trust or unlock standing; trust still comes only from completed loans and
vouches. No new map gating is introduced in this change — the existing unlock/QR system
remains the source of truth for location-gated access.

## Public tour

The **public tour** (`/about`, `components/AboutTour.tsx`) has eight steps. Step 04,
*Tell your companion what the event needs.*, shows the fifteen pixel-art needs and the
host → source → green-light loop. Keep tour copy in sync if the catalogue changes.

## Guardrails

- No new payment rail or external agent protocol: sourcing reuses the existing Loobrary
  negotiation engine (`lib/loobrary/negotiation.ts`) and its confirmation flow.
- Email is best-effort and batched for the host. If Resend is not configured the deals
  still exist in the graph and the result screen says so.
- Pixel art is original procedural art generated from fixed grids (no AI-generated
  images) to keep the look bespoke and reproducible.
