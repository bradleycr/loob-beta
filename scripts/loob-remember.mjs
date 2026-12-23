#!/usr/bin/env node
// Push context from an outside agent (Claude Code, Codex, Hermes, a cron job)
// into a Loob user's Memory Bank.
//
// Examples:
//   LOOB_USER_ID=<uuid> LOOB_API_URL=https://loob-beta.vercel.app \
//     node scripts/loob-remember.mjs "Prefers borrowing tools on Sundays; has a car."
//
//   node scripts/loob-remember.mjs --source claude-code --file context.json
//   echo "Pat is working on the Berlin AI Node event in January" |
//     LOOB_USER_ID=<uuid> node scripts/loob-remember.mjs --stdin
//
// JSON file / stdin accepts either [{ content, createdAt?, tags?, metadata? }]
// or { "memories": [...] }; plain text is split into one memory per non-empty line.
// Env: LOOB_API_URL (default http://localhost:3000), LOOB_USER_ID, LOOB_USER_EMAIL

import fs from 'node:fs';

function usage() {
  console.log(
    [
      'Usage: loob-remember [options] [memory text ...]',
      '',
      'Options:',
      '  --file <path>       JSON (array or {memories}) or plain-text file (one memory per line)',
      '  --stdin             Read JSON or plain text from standard input',
      '  --user-id <id>      Loob user UUID (default env LOOB_USER_ID)',
      '  --email <email>     Resolve the user by email instead of UUID',
      '  --source <label>    Where this context came from (default external_agent)',
      '  --tag <tag>         Tag every memory (repeatable)',
      '  --api <url>         Loob app URL (default env LOOB_API_URL or http://localhost:3000)',
      '  -h, --help          Show this help',
    ].join('\n')
  );
}

function parseArgs(argv) {
  const opts = {
    file: null,
    stdin: false,
    userId: process.env.LOOB_USER_ID || '',
    email: process.env.LOOB_USER_EMAIL || '',
    source: process.env.LOOB_MEMORY_SOURCE || 'external_agent',
    api: (process.env.LOOB_API_URL || 'http://localhost:3000').replace(/\/$/, ''),
    tags: [],
    texts: [],
  };
  const takesValue = new Set(['--file', '--user-id', '--email', '--source', '--tag', '--api']);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (takesValue.has(arg)) {
      const value = argv[i + 1];
      if (!value) throw new Error(`${arg} needs a value`);
      i += 1;
      if (arg === '--file') opts.file = value;
      else if (arg === '--user-id') opts.userId = value;
      else if (arg === '--email') opts.email = value;
      else if (arg === '--source') opts.source = value;
      else if (arg === '--api') opts.api = value.replace(/\/$/, '');
      else if (arg === '--tag') opts.tags.push(value);
    } else if (arg === '--stdin') {
      opts.stdin = true;
    } else if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown option ${arg}`);
    } else {
      opts.texts.push(arg);
    }
  }
  return opts;
}

function parseInput(raw) {
  const text = raw.trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.memories) ? parsed.memories : null;
    if (list) {
      return list
        .map((item) =>
          typeof item === 'string'
            ? { content: item }
            : item && typeof item === 'object'
              ? item
              : null
        )
        .filter(Boolean);
    }
  } catch {
    /* not JSON */
  }
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((content) => ({ content }));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    usage();
    return;
  }

  const memories = opts.texts.map((content) => ({ content }));
  if (opts.file) memories.push(...parseInput(fs.readFileSync(opts.file, 'utf8')));
  if (opts.stdin) memories.push(...parseInput(fs.readFileSync(0, 'utf8')));
  if (!memories.length) {
    usage();
    process.exitCode = 1;
    return;
  }
  if (opts.tags.length) {
    for (const memory of memories) {
      const tags = Array.isArray(memory.tags) ? memory.tags : [];
      memory.tags = [...new Set([...tags, ...opts.tags])];
    }
  }
  if (!opts.userId && !opts.email) {
    console.error('Missing user: set LOOB_USER_ID, pass --user-id, or pass --email.');
    process.exitCode = 1;
    return;
  }

  const res = await fetch(`${opts.api}/api/memories/ingest`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(process.env.LOOB_INGEST_KEY ? { 'x-loob-ingest-key': process.env.LOOB_INGEST_KEY } : {}),
    },
    body: JSON.stringify({
      userId: opts.userId || undefined,
      email: opts.email || undefined,
      source: opts.source,
      memories,
    }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Loob refused the memory ingest (${res.status}):`, payload?.error || payload);
    process.exitCode = 1;
    return;
  }
  console.log(
    `Saved ${payload.saved ?? 0} memory note(s) to Loob (${payload.duplicates ?? 0} duplicate(s) skipped).`
  );
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exitCode = 1;
});
