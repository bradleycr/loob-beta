# Contributing to Loob

Thanks for being here. Loob is a community project: a companion-led library where
people chat with a personal companion, share real things through the Loobrary, and
host events together. The code lives at
<https://github.com/bradleycr/loob-beta>.

You do not need to be an experienced open source contributor, and you can bring an
AI coding agent along for the ride. This page tells you and your agent everything
needed to go from zero to a merged pull request.

## Ground rules

- Be kind and direct. Explain your reasoning, ask questions early.
- Small, single-purpose pull requests get reviewed fast. Split big ideas.
- Working code and clear notes beat perfect code and silence.
- Never commit secrets, tokens, real email threads, or test data pulled from the live
  site. Use the local dev login instead.
- By contributing you agree your work is licensed under AGPL-3.0, the same licence
  as the project.

## 1. Set up

You need [Node 22.5 or newer](https://nodejs.org) and git. A GitHub CLI (`gh`) is
handy but optional.

```bash
git clone https://github.com/bradleycr/loob-beta.git
cd loob-beta
npm run setup
npm run dev
```

`npm run setup` installs dependencies, creates `.env.local` from `.env.example`, and
seeds the local Loobrary graph. No API keys are required: the app runs with built-in
defaults, a file-backed datastore under `data/`, and a local sign-in link.

Open <http://localhost:3000>, enter any email address, and click the
**Open sign-in link (dev)** shortcut that appears on the login screen. (In production
that link is emailed and never returned in the response.)

Want optional integrations (real emails, LLM replies)? Fill values into `.env.local`.
The file lists every option and is ignored by git. See `docs/README.md` for what each
one unlocks.

## 2. Using an AI coding agent

Paste a prompt like this into Claude Code, Codex, Cursor, or whichever agent you use,
from inside the repo:

> Read AGENTS.md and CONTRIBUTING.md. Run `npm run setup`, then implement <your
> idea>. Follow the voice rules, add tests, run typecheck, tests, lint, and build,
> then open a pull request from a new branch.

`AGENTS.md` holds the rules agents must follow: branch naming, the five commands that
must pass, guardrails, and where code lives. Agents should read it unprompted.

## 3. Pick something to work on

- Browse the open issues and pick one, or open an issue describing what you want to
  build before writing code for anything large. That saves rework.
- Docs, tests, accessibility, copy fixes, and bug reports count as contributions.
- Not sure where to start? Ask in the issue, or open a draft PR and say so.

## 4. Make the change

1. Sync with `main` and make a branch:

   ```bash
   git checkout main && git pull
   git checkout -b feat/event-card
   ```

   Prefixes: `feat/`, `fix/`, `docs/`, `chore/`, `refactor/`, `test/`.

2. If you are not a collaborator on the repo, fork it first and clone your fork.
3. Write the change. Features not ready for everyone go behind `lib/featureFlags.ts`.
4. Add tests near the code (`__tests__/` folders). Never change production behaviour
   just to make an existing test go green; explain the conflict in your PR instead.
5. Check your work:

   ```bash
   npm run typecheck
   npm test
   npm run lint
   npm run build
   ```

   All four must pass before CI will look at your PR. They pass on a clean checkout
   with no env vars, so a failure is about your change, not your setup.

6. Commit with a short imperative line and push:

   ```bash
   git commit -m "Add event card to chat"
   git push -u origin feat/event-card
   ```

7. Open a pull request: `gh pr create --fill`, or use the green button on GitHub.
   Fill in the template and include screenshots for UI changes.

## 5. How changes reach production

Loob used to move fast and loose: commits went straight to `main`, which deploys to
production within minutes. That is how a solo project ships, but it is not how a
group should work. Now:

- `main` is production. It is protected: no direct pushes, and every change arrives
  through a pull request.
- Every pull request runs CI: typecheck, Jest, lint, and a production build.
- Every pull request gets a Vercel preview URL so you can click through your change
  before it ships.
- A maintainer reviews. When it looks right, they squash-merge it, and the change goes
  live. If something breaks, the fix is a revert PR or a Vercel rollback, not a
  scramble.
- Keep `main` releasable at every moment. If a change needs follow-up work, land it
  behind a flag.

## 6. What reviewers look for

- The problem is clear and the fix is the smallest one that solves it.
- Behaviour has tests; existing tests keep passing.
- Copy follows the voice rules below, and the `/about` tour still matches the app if
  you changed what the app does.
- No new dependency unless it earns its place. Ask first in the issue.
- No secrets, no live-site QA leftovers, no unrelated files.

## 7. Style notes

- TypeScript and React function components. Follow surrounding patterns before
  inventing new ones.
- Tests: Jest with ts-jest. Run one file with `npx jest path/to/file.test.tsx`.
  The baseline is 110 suites and 763 tests. See `docs/development.md` for the layout
  and the mocks in `jest.setup`.
- Visible copy: no em dashes (use commas, colons, full stops), use contractions,
  keep it plain. The tagline is exactly `reducing friction`. Update the app and
  `/about` together so they do not drift.
- No fabricated demo data in real views. The local seed in `scripts/seed-loobrary.ts`
  is the only place sample data comes from.
- CSS: Tailwind utilities and `globals.css` custom properties. Jest does not resolve
  CSS, so check CSS changes with `npm run build` and in the browser.

## 8. Maintainer notes (deployment)

- Production is the Vercel project `loob` at <https://loob.vercel.app>, built from
  `main`. Merging a PR deploys it.
- Persistent data lives in a private Vercel Blob store (`loob-db`) and the Blob
  document store; the Loobrary graph runs on `node:sqlite` at
  `/tmp/loobrary-graph.sqlite` in production and is hydrated from blob storage.
- Environment variables live in Vercel project settings. `.env.example` lists them.
- Deploy from a clean checkout of `main`, not a dirty working tree.
- Rollback: revert the PR on GitHub (preferred) or promote the previous deployment in
  Vercel.

## Questions

Open an issue or a draft pull request. There are no bad questions.
