# Image storage and generated art

Every Loobricate has a profile image and every Loobrary resource has 1–5 images.
Uploads are optional: when nothing suitable is supplied, the server generates a
deterministic Loob SVG cover (or monogram avatar for Loobricates) and persists
its URL with the record.

## Provider order (`lib/imageStorage.ts`)

1. **IPFS via Pinata** when `PINATA_JWT` is present — uploads to
   `https://uploads.pinata.cloud/v3/files` on the public IPFS network and returns
   `https://gateway.pinata.cloud/ipfs/<cid>` (override with `IPFS_GATEWAY` or
   `PINATA_GATEWAY`). Free Pinata plan: 1 GB / 500 files.
2. **Vercel Blob** when `BLOB_READ_WRITE_TOKEN` is present (production). The
   project store is private, so images are served through `/api/images/...`.
3. **Local disk** (`data/uploads/loob-images/...`) for development, served by
   `/api/uploads/...`.

The upload route is `POST /api/upload` (multipart `file`, `userId`; JPEG/PNG/WebP/GIF,
max 5 MB). Generated SVGs are uploaded internally and never accepted from users.

## Generated images (`lib/generatedImages.ts`)

- Loobricate avatar: 512×512 monogram on plum/coral/peach orb.
- Loobrary cover: 1200×800 card with kind icon, wrapped title and tags.
- Deterministic from name/type/title/seed; no external AI image call.
- If upload fails, the stored URL falls back to an inline `data:image/svg+xml` URI.

## Enabling IPFS

Create a free Pinata account, create an API key (JWT), and add it to Vercel
Production/Preview as `PINATA_JWT`. No code change is needed: new uploads and
newly generated art switch to IPFS automatically. Existing Blob/local URLs keep
working.
