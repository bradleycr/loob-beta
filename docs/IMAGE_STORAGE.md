# Image storage

Every listing in the **Loobrary** can carry up to **five images**. A listing with no
uploaded image gets a deterministic generated cover so the shelf never shows blanks.

## Limits and accepted files

- Maximum size: **5 MB** per image (`MAX_IMAGE_BYTES`).
- Accepted upload types: **JPEG, PNG, WebP, GIF** (`image/jpeg`, `image/png`,
  `image/webp`, `image/gif`). SVG is allowed only for Loob's own generated art, never
  for user uploads.
- Maximum images per item: **5** (`MAX_IMAGES_PER_ITEM`).

Constants live in `lib/imageStorage.ts`; the upload handler is
`POST /api/upload` (`app/api/upload/route.ts`).

## Upload contract

`POST /api/upload` expects `multipart/form-data`:

| Field | Required | Meaning |
| --- | --- | --- |
| `file` | yes | Image file, one of the accepted types, ≤ 5 MB |
| `userId` | yes | Non-anonymous Loob user id (`anon-…` is rejected with `401`) |
| `bucket` | no | Logical bucket, default `entry-photos` |
| `path` | no | Sub-folder, default `misc` |

Successful response (`201`):

```json
{
  "url": "/api/images/loob-images/entry-photos/misc/<hash>-cover.jpg",
  "path": "loob-images/entry-photos/misc/<hash>-cover.jpg",
  "provider": "blob",
  "contentType": "image/jpeg"
}
```

IPFS responses also include a `cid` and an absolute gateway `url`.

## Where bytes go

`storeImage()` tries providers in this order and falls back on failure:

1. **Pinata / IPFS** when `PINATA_JWT` is set. Files are uploaded to
   `https://uploads.pinata.cloud/v3/files`; the returned CID becomes the URL
   (`IPFS_GATEWAY`, else `PINATA_GATEWAY`, else `https://gateway.pinata.cloud/ipfs/<cid>`).
2. **Vercel Blob** when `BLOB_READ_WRITE_TOKEN` is set. Objects are stored privately
   under `loob-images/<bucket>/<path>/<content-name>` and served through the app's
   proxy at `/api/images/<path>`. The proxy only reads keys inside `loob-images/`,
   buffers the object (up to the 5 MB limit) and serves it with immutable caching.
3. **Local disk** in development: `data/uploads/...`, served by `/api/uploads/<path>`.
   `data/` is git-ignored and must not be committed.

Every storage key is derived from the SHA-256 of the bytes plus a sanitised filename
(`<digest-slice>-<name>.<ext>`), so retries and re-uploads of the same file do not
create duplicate objects.

## Generated art

- Companion art is static and versioned in `public/creatures/pixel/<id>.png`
  (`ash`, `civis`, `harmoni`, `logis`, `nexus`, `scout`). The older
  `public/creatures/<id>.svg` portraits remain for legacy references. Host an event need
  art is likewise static under `public/motifs/` (see `docs/host-event.md`).
- Generated listing covers are deterministic SVGs rendered by `lib/generatedImages.ts`
  from the item's id/title/category, and go through the same `storeImage()` path with
  `allowSvg: true`.

## Deployment notes

- Set `BLOB_READ_WRITE_TOKEN` in Vercel Production/Preview so uploads survive
  deployments. Without it, production falls back to local disk, which is ephemeral on
  Vercel.
- Set `PINATA_JWT` if you want uploads publicly content-addressed on IPFS; the Blob and
  local fallbacks remain available when Pinata fails or is not configured.
- Do not expose `BLOB_READ_WRITE_TOKEN`, `PINATA_JWT` or a private store URL to the
  client. Browsers only ever see `/api/images/...` or the gateway URL.
