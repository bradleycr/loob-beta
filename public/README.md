# Public assets

Static files served at the root of the app by Next.js.

- `LoobLogo.png` — product logo used on the login screen, README and app icons.
- `creatures/pixel/*.png` — Bespoke pixel-art companion sprites for `logis`, `harmoni`,
  `nexus`, `ash`, `scout` and `civis` (24×24 grids, exported 8×). These are the live
  icons in `lib/companions.ts` and the Loobrary unlock targets; the older
  `creatures/*.svg` portraits are kept for legacy references.
- `motifs/*.png` — the eight Bespoke Party kit collectibles (32×32 grids, exported 8×):
  `speaker-stack`, `microphone`, `dj-decks`, `disco-ball`, `singer`, `dancer`,
  `main-hall` and `basement-bar`. See [`docs/party-kit.md`](../docs/party-kit.md).
- `manifest.json` — PWA manifest (`Loob`, tagline `reducing friction`, theme `#FF93A4`).
- `README.md` (this file) — explains the directory; not part of the app.

Do not add user uploads here. Uploaded and generated images go through
`lib/imageStorage.ts` (IPFS → Blob → local disk); see
[`docs/IMAGE_STORAGE.md`](../docs/IMAGE_STORAGE.md).
