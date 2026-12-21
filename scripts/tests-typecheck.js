#!/usr/bin/env node
/**
 * Per-file baseline check for the test-projects typecheck.
 *
 *   node scripts/tests-typecheck.js            # check vs scripts/tests-typecheck-baseline.json
 *   node scripts/tests-typecheck.js --update   # rewrite the baseline from the current tree
 *
 * Why per-file: several sessions share this working tree, so the raw total
 * drifts while someone else edits. The check fails when a file creates NEW
 * error lines vs the baseline (or when a masked line comes back), and reports
 * decreases without failing.
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const baselinePath = path.join(__dirname, 'tests-typecheck-baseline.json');

const res = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '--noEmit', '-p', 'tsconfig.tests.json'],
  { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
);
const out = (res.stdout || '') + (res.stderr || '');

/** @type {Record<string, string[]>} file -> sorted "line:col TSxxxx" keys */
const current = {};
for (const line of out.split('\n')) {
  // Key on code + message text, not line:col — edits above shift lines and
  // would otherwise read as brand-new errors while another session works.
  const m = line.match(/^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/);
  if (!m) continue;
  const file = path.relative(root, path.resolve(root, m[1])).split(path.sep).join('/');
  (current[file] ||= []).push(`${m[4]} ${m[5].trim()}`);
}
for (const f of Object.keys(current)) current[f].sort();

const total = Object.values(current).reduce((n, a) => n + a.length, 0);

if (process.argv.includes('--update')) {
  const sorted = Object.fromEntries(Object.keys(current).sort().map((k) => [k, current[k]]));
  fs.writeFileSync(baselinePath, JSON.stringify(sorted, null, 2) + '\n');
  console.log(`baseline written: ${Object.keys(sorted).length} files, ${total} errors -> ${path.relative(root, baselinePath)}`);
  process.exit(0);
}

let baseline = {};
try {
  baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
} catch {
  console.error('no baseline found; run: node scripts/tests-typecheck.js --update');
  process.exit(2);
}

const added = [];
const removed = [];
for (const file of new Set([...Object.keys(baseline), ...Object.keys(current)])) {
  const before = baseline[file] || [];
  const after = current[file] || [];
  for (const key of after) if (!before.includes(key)) added.push(`${file} ${key}`);
  for (const key of before) if (!after.includes(key)) removed.push(`${file} ${key}`);
}

const baseTotal = Object.values(baseline).reduce((n, a) => n + a.length, 0);
console.log(`test typecheck: ${total} errors in ${Object.keys(current).length} files (baseline ${baseTotal} in ${Object.keys(baseline).length})`);
if (removed.length) {
  console.log(`fixed since baseline (${removed.length}) — update the baseline when convenient:`);
  for (const r of removed) console.log('  - ' + r);
}
if (added.length) {
  console.log(`NEW errors vs baseline (${added.length}):`);
  for (const a of added) console.log('  + ' + a);
  process.exit(1);
}
console.log('no new errors vs baseline');
process.exit(0);
