# Public assets

Static files served at the root of the app by Next.js.

- `LoobLogo.png` — product logo used on the login screen, README and app icons.
- `creatures/pixel/*.png` — Bespoke pixel-art companion sprites for `logis`, `harmoni`,
  `nexus`, `ash`, `scout` and `civis` (24×24 grids, exported 8×). These are the live
  icons in `lib/companions.ts` and the Loobrary unlock targets; the older
  `creatures/*.svg` portraits are kept for legacy references.
- `motifs/*.png` — the fifteen Bespoke host-an-event needs (32×32 grids, exported 8×):
  `main-hall`, `basement-bar`, `catering`, `bar-service`, `speaker-stack`, `microphone`,
  `dj-decks`, `party-lights`, `disco-ball`, `tables-seating`, `singer`, `dancer`,
  `photographer`, `volunteers` and `first-aid`.
  See [`docs/host-event.md`](../docs/host-event.md).
- `manifest.json` — PWA manifest (`Loob`, tagline `reducing friction`, theme `#FF93A4`).
- `README.md` (this file) — explains the directory; not part of the app.

Do not add user uploads here. Uploaded and generated images go through
`lib/imageStorage.ts` (IPFS → Blob → local disk); see
[`docs/IMAGE_STORAGE.md`](../docs/IMAGE_STORAGE.md).
