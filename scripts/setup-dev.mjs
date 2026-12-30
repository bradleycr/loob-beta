#!/usr/bin/env node
// One-command setup for a fresh checkout: npm run setup
// Safe to run more than once. It never overwrites .env.local and never touches
// committed files. Humans and coding agents can both rely on it.

import { spawnSync } from 'node:child_process';
import { existsSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const args = new Set(process.argv.slice(2));
const skipSeed = args.has('--no-seed') || process.env.SKIP_SEED === '1';

function run(cmd, cmdArgs, label) {
  const printable = [cmd, ...cmdArgs].join(' ');
  console.log(`\n> ${printable}`);
  const result = spawnSync(cmd, cmdArgs, { stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`\n${label || 'Command'} failed (exit ${result.status}).`);
    process.exit(result.status || 1);
  }
}

function npm() {
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

// 1. Node version. node:sqlite (the Loobrary graph) exists from 22.5 onwards.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) {
  console.error(
    `Node ${process.versions.node} is too old. Loob uses node:sqlite, which needs Node 22.5 or newer. ` +
      'Install Node 22 LTS (see .nvmrc) and run npm run setup again.'
  );
  process.exit(1);
}
console.log(`Node ${process.versions.node} ok`);

// 2. Dependencies.
if (!existsSync(join(root, 'node_modules', 'next'))) {
  run(npm(), ['ci', '--no-audit', '--no-fund'], 'npm ci');
} else {
  console.log('node_modules already present, skipping npm ci');
}

// 3. Environment file. Zero config already works; this only gives you a place
//    to paste keys when you want email or an LLM.
if (!existsSync(join(root, '.env.local'))) {
  if (existsSync(join(root, '.env.example'))) {
    copyFileSync(join(root, '.env.example'), join(root, '.env.local'));
    console.log('\nCreated .env.local from .env.example (all values optional for local dev).');
  }
} else {
  console.log('.env.local already exists, leaving it untouched');
}

// 4. Seed the local Loobrary graph so the library is not empty.
const graphPath = process.env.LOOBRARY_DB_PATH || join(root, 'data', 'loobrary-graph.sqlite');
if (skipSeed) {
  console.log('Skipping Loobrary seed (--no-seed)');
} else if (existsSync(graphPath)) {
  console.log(`Loobrary graph already exists at ${graphPath}`);
} else if (existsSync(join(root, 'node_modules', '.bin', 'ts-node'))) {
  run(npm(), ['run', 'seed:loobrary'], 'Seeding the Loobrary graph');
  if (existsSync(graphPath)) {
    const kb = Math.round(statSync(graphPath).size / 1024);
    console.log(`Seeded ${graphPath} (${kb} KB). The seed is idempotent.`);
  }
}

console.log(`
Setup complete.

  npm run dev        Start the app at http://localhost:3000
  npm run typecheck  TypeScript check
  npm test           Jest suite (110 suites, 763 tests)
  npm run lint       ESLint via next lint
  npm run build      Production build (works with no env vars)

To sign in locally without email: open the app, enter any email, and click the
"Open sign-in link (dev)" shortcut the login screen shows. In production that
link is emailed and never returned.

Next: read CONTRIBUTING.md before opening a pull request. Working with an AI
coding agent? Point it at AGENTS.md.
`);
