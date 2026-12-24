# Public assets

Static files served at the root of the app by Next.js.

- `LoobLogo.png` — product logo used on the login screen, README and app icons.
- `creatures/*.svg` — companion art for `logis`, `harmoni`, `nexus`, `ash`, `scout` and
  `civis`. These IDs match `lib/companions.ts` and the Loobrary unlock targets.
- `manifest.json` — PWA manifest (`Loob`, tagline `reducing friction`, theme `#FF93A4`).
- `README.md` (this file) — explains the directory; not part of the app.

Do not add user uploads here. Uploaded and generated images go through
`lib/imageStorage.ts` (IPFS → Blob → local disk); see
[`docs/IMAGE_STORAGE.md`](../docs/IMAGE_STORAGE.md).
