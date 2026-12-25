# Authentication

Loob has no passwords. People enter with an email magic link; external agents enter the
Memory API with a personal token minted by the signed-in account. The app is served in
production at <https://loob.vercel.app>.

## 1. Signing in: email magic link

**Endpoints**

- `POST /api/auth/magic-link` with `{ "email": "you@example.com" }`
- `GET /api/auth/magic-link/verify?token=<raw token>`
- `GET /api/auth/session` — current session snapshot
- `POST /api/auth/logout` — clears the session cookie

On `POST /api/auth/magic-link`:

1. The address is validated and normalised. If no `userAccount` exists for it, a
   passwordless account is created on the spot, so sign-up and sign-in are one step.
   No `password` field is stored.
2. A 32-byte random token is generated. The database stores only its SHA-256 hash
   (`magicTokenHash`) plus `magicTokenExpiresAt` (15 minutes).
3. The link is emailed. The endpoint always returns the same generic message, so it
   does not reveal whether an account exists.
4. Bursts are limited to 12 requests per 15 minutes per IP + email; over the limit
   returns `429` with `Retry-After`.
5. Only when `NODE_ENV !== 'production'` the response also includes `devLink` so local
   development works without an inbox. Production never returns it.

On `GET /api/auth/magic-link/verify`:

- The hash is looked up. A missing, unknown or expired token redirects to
  `/?signin=1&magic=invalid`.
- A valid token is burned before the session is issued (single use); any legacy
  `password`, `resetToken` and `resetTokenExpiry` fields on older accounts are removed
  at the same time.
- The response sets the session cookie and redirects to `/`.

Email delivery uses Gmail when the `LOOB_GMAIL_*` variables are present, and Resend
(`RESEND_API_KEY` + `EMAIL_FROM`) as a fallback. Check server logs if a link does not
arrive; never log the raw token.

## 2. Browser session

- Cookie name: `loob_session` (HttpOnly; Secure in production).
- Format: `<base64url(JSON session)>.<base64url(HMAC-SHA256)>`, signed with
  `SESSION_SECRET`.
- `SESSION_SECRET` must be at least 32 characters. In production, if it is missing or
  too short, the app **fails closed**: issuing a cookie throws and no unsigned cookie is
  accepted. In local dev/tests it warns once and falls back to the old unsigned format.
- Unsigned legacy cookies (`{"userId":...}`) are honoured only until
  `SESSION_UNSIGNED_CUTOFF` / the default cutoff (`2027-01-20T00:00:00Z`) so existing
  browsers get one chance to be re-issued a signed cookie.
- Runtime status is exposed without the secret via `sessionSigningStatus()`.

Call `POST /api/auth/logout` from the UI so the cookie is expired client-side.

## 3. Admin and operator routes

`/api/admin/*` is a separate gate with its own `admin_session` cookie and bcrypt
password check. The cookie is an HMAC-signed 24h token issued by
`POST /api/admin/auth`; raw user ids and unsigned JSON cookies are rejected, and
`POST /api/admin/logout` clears the cookie server-side. Seed or rotate the admin
account with `ADMIN_PASSWORD` (at least 12 characters) via
`npx tsx scripts/setup-admin.ts`; there is no default password.
It is not linked from the public product and is not a substitute for user sessions.
Operational mutation paths in the Loobrary graph use their own env keys:

- `LOOB_UNLOCK_ADMIN_KEY` — mint/revoke headless unlock tags (send `x-loob-admin-key`).
- `LOOBRARY_API_KEY` — optional shared key for `/api/loobrary/*` (send `x-loobrary-key`).

Set `LOOB_UNLOCK_ADMIN_KEY` on any public deployment. Leaving it unset opens unlock
minting, which is only appropriate for local graphs and tests.

## 4. Account API routes require a signed-in session

Beyond the memory API, these browser-facing mutations now require a non-anonymous
session and act only on the session's own `userId` (they return `401` when signed
out and `403` when a caller names another account):

- `POST /api/entries` — owner (`createdBy`, `creatorPseudonym`) comes from the session, never the body.
- `PATCH /api/entries/[id]` — only the entry's owner may edit it; only editable fields are accepted.
- `GET|POST /api/daily-dumps` and `GET|POST /api/daily-dumps/today` — session or memory token required.
- `POST /api/users/[userId]/companions` — path `userId` must match the session.
- `POST /api/user-preferences` — body `userId` defaults to the session and must match it if supplied.
- `POST /api/loobricates` — owner/pseudonym come from the session.
- `PUT /api/loobricates/[loobricateId]/members` — a user may only add/remove their own membership.

## 5. Memory API authentication

Every memory endpoint (`/api/memories*`, `/api/memories/query`,
`/api/memories/ingest`, `/api/memories/connections`, `/api/omi-create-memory`) requires
credentials. Unauthenticated calls return `401 {"error":"Authentication required"}`;
authenticated callers may only read or write their own account unless they use the
service key (`403` otherwise).

Three credential types are accepted:

| Credential | How it is sent | Scope |
| --- | --- | --- |
| Signed browser session | `loob_session` cookie automatically | The signed-in account only |
| Personal agent token (`loob_mem_…`) | `Authorization: Bearer <token>`, `x-loob-memory-token: <token>`, or legacy `x-loob-ingest-key: <token>` | The token owner's account only |
| Shared service key (`LOOB_MEMORY_INGEST_KEY`) | `x-loob-ingest-key` (or the bearer forms) | Any account named in the body; for trusted server jobs only |

The check order is token/key first, then browser session. A non-anonymous session is
required; guest sessions (`anon-…`) are rejected for memory access.

### Personal agent tokens

Mint and manage them from **Memory Archive → Agent tokens** in the app, or call the
account API while signed in:

- `GET /api/account/memory-tokens` — list metadata (`id`, `label`, `prefix`, `createdAt`);
  never returns the token value or hash.
- `POST /api/account/memory-tokens` with `{ "label": "Claude Code" }` — returns `201`
  and the raw token **once**. Only its SHA-256 hash is stored, as a document with
  `dataType: "memoryToken"` in `usersandloobricates`.
- `DELETE /api/account/memory-tokens?id=<mtok_…>` — revoke; only the owner can delete
  their own token.

Limits: 10 active tokens per account; label trimmed to 60 characters. Tokens have the
prefix `loob_mem_` followed by 32 random bytes encoded as base64url. Revocation is
immediate (the hash lookup fails on the next request).

### External CLI and MCP

Both the CLI and the MCP server use `x-loob-ingest-key` for the credential. Put a
personal token there:

```bash
export LOOB_API_URL=https://loob.vercel.app
export LOOB_INGEST_KEY=loob_mem_…
export LOOB_USER_ID=<your Loob user id>

npm run loob:remember -- "I prefer borrowing tools on Sundays."
```

Or from the repo directly:

```bash
node scripts/loob-remember.mjs --source claude-code --file context.json
```

The MCP server (`npm run loobrary:mcp`) exposes `loob_remember` and
`loob_recall_memory` using the same `LOOB_INGEST_KEY`. A personal token can act only on
its owner's account, so pass that account's `userId` (or supply `--email` with the
account email). The shared `LOOB_MEMORY_INGEST_KEY` is intended for server-to-server
jobs that explicitly name the target user and must never be handed to a browser or
external agent.

### Memory endpoints

- `POST /api/memories/ingest` — `{ userId | email | username, content? | text? | memories?: [{ content, createdAt?, tags?, metadata? }], source?, pseudonym? }`.
  At most 100 memories per call (`413` above that). Empty input is `400`. Duplicate
  content is skipped and reported in `duplicates` / `duplicateIds`.
- `POST /api/memories/query` — ranked recall for the authenticated account; returns
  matching memories and scores.
- `GET/POST/DELETE /api/memories` — list, create and delete own memories.
- `/api/memories/connections` — create/list links between memories.
- `POST /api/omi-create-memory` — device integration path; same auth guard.

## 5. What is intentionally not exposed

- No password login, password reset, or guest access endpoint is shown by default.
- `FEATURES.guestAccess` and `FEATURES.omiIntegration` in `lib/featureFlags.ts` are off
  unless `NEXT_PUBLIC_ENABLE_GUEST=true` / `NEXT_PUBLIC_ENABLE_OMI=true`.
- Public `/about` is a static informational tour; it reads no account data.
