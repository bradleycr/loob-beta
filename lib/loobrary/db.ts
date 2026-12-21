// Loobrary Graph — storage layer
//
// A property graph stored in a single SQLite file using Node's built-in
// node:sqlite (no native dependency, one portable file). Nodes and edges live
// in two tables; graph walks use recursive CTEs. Every state change appends to
// a hash-chained event ledger so trust can always be recomputed and audited.
//
// Swap path: the engine only touches the helpers below (nodes/edges/events),
// so moving to Kuzu, SurrealDB or any Cypher/graph engine is a new adapter
// file, not a rewrite. See docs/loobrary-graph.md.

// Pull in the ambient declaration for node:sqlite so scripts run through
// ts-node (which compiles file-by-file) see the module too.
/// <reference path="../../types/node-sqlite.d.ts" />

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Loaded via require so bundlers don't try to polyfill a Node builtin, and so
// the type comes from our ambient declaration in types/node-sqlite.d.ts.
// eslint-disable-next-line @typescript-eslint/no-var-requires
let sqliteModule: typeof import('node:sqlite');
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  sqliteModule = require('node:sqlite');
} catch {
  throw new Error(
    'Loobrary Graph needs Node 22.5+ (node:sqlite). Run with Node 22.5 or newer.'
  );
}

export type Sqlite = import('node:sqlite').DatabaseSync;

let _db: Sqlite | null = null;
let _path: string | null = null;

export function defaultDbPath(): string {
  return (
    process.env.LOOBRARY_DB_PATH ||
    path.join(process.cwd(), 'data', 'loobrary-graph.sqlite')
  );
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS edges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  src TEXT NOT NULL,
  dst TEXT NOT NULL,
  rel TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  UNIQUE(src, dst, rel)
);
CREATE INDEX IF NOT EXISTS idx_edges_src ON edges(src, rel);
CREATE INDEX IF NOT EXISTS idx_edges_dst ON edges(dst, rel);
CREATE INDEX IF NOT EXISTS idx_nodes_kind ON nodes(kind);
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  agent_id TEXT,
  data TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(type);
CREATE INDEX IF NOT EXISTS idx_events_agent ON events(agent_id);
`;

export function getDb(): Sqlite {
  if (_db) return _db;
  const p = defaultDbPath();
  if (p !== ':memory:') fs.mkdirSync(path.dirname(p), { recursive: true });
  const db = new sqliteModule.DatabaseSync(p);
  if (p !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  _db = db;
  _path = p;
  return db;
}

export function getDbPath(): string | null {
  return _path;
}

/** Close and forget the connection. `path` lets tests point at a fresh file. */
export function resetDb(pathOverride?: string): void {
  if (_db) {
    try {
      _db.close();
    } catch {
      /* ignore */
    }
  }
  _db = null;
  _path = null;
  if (pathOverride) process.env.LOOBRARY_DB_PATH = pathOverride;
}

export interface GraphNode<T = any> {
  id: string;
  kind: string;
  name: string;
  data: T;
  createdAt: string;
  updatedAt: string;
}

export interface GraphEdge {
  src: string;
  dst: string;
  rel: string;
  data: any;
  createdAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function parseRow<T>(row: any): GraphNode<T> | null {
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    data: JSON.parse(row.data || '{}') as T,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function putNode<T extends Record<string, any>>(
  id: string,
  kind: string,
  name: string,
  data: T
): GraphNode<T> {
  const db = getDb();
  const ts = nowIso();
  const existing = db.prepare('SELECT created_at FROM nodes WHERE id = ?').get(id);
  if (existing) {
    db.prepare(
      'UPDATE nodes SET kind = ?, name = ?, data = ?, updated_at = ? WHERE id = ?'
    ).run(kind, name || '', JSON.stringify(data), ts, id);
    return {
      id,
      kind,
      name: name || '',
      data,
      createdAt: existing.created_at,
      updatedAt: ts,
    };
  }
  db.prepare(
    'INSERT INTO nodes (id, kind, name, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, kind, name || '', JSON.stringify(data), ts, ts);
  return { id, kind, name: name || '', data, createdAt: ts, updatedAt: ts };
}

export function getNode<T = any>(id: string): GraphNode<T> | null {
  const row = getDb().prepare('SELECT * FROM nodes WHERE id = ?').get(id);
  return parseRow<T>(row);
}

export function updateNodeData<T extends Record<string, any>>(
  id: string,
  patch: Partial<T>
): GraphNode<T> {
  const node = getNode<T>(id);
  if (!node) throw new Error(`Node not found: ${id}`);
  const data = { ...(node.data as any), ...patch };
  return putNode(id, node.kind, node.name, data);
}

export function listNodes<T = any>(
  kind: string,
  where?: (data: T, node: GraphNode<T>) => boolean
): GraphNode<T>[] {
  const rows = getDb()
    .prepare('SELECT * FROM nodes WHERE kind = ? ORDER BY created_at ASC')
    .all(kind);
  const out: GraphNode<T>[] = [];
  for (const row of rows) {
    const n = parseRow<T>(row);
    if (!n) continue;
    if (!where || where(n.data, n)) out.push(n);
  }
  return out;
}

export function countNodes(kind?: string): number {
  const row = kind
    ? getDb().prepare('SELECT COUNT(*) AS c FROM nodes WHERE kind = ?').get(kind)
    : getDb().prepare('SELECT COUNT(*) AS c FROM nodes').get();
  return Number(row?.c || 0);
}

export function addEdge(
  src: string,
  dst: string,
  rel: string,
  data: Record<string, any> = {}
): void {
  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM edges WHERE src = ? AND dst = ? AND rel = ?')
    .get(src, dst, rel);
  if (existing) {
    db.prepare('UPDATE edges SET data = ? WHERE id = ?').run(
      JSON.stringify(data),
      existing.id
    );
    return;
  }
  db.prepare(
    'INSERT INTO edges (src, dst, rel, data, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(src, dst, rel, JSON.stringify(data), nowIso());
}

export function removeEdges(src: string, rel: string): void {
  getDb().prepare('DELETE FROM edges WHERE src = ? AND rel = ?').run(src, rel);
}

export function neighbors(
  id: string,
  rel: string,
  direction: 'out' | 'in' = 'out'
): GraphNode[] {
  const col = direction === 'out' ? 'src' : 'dst';
  const other = direction === 'out' ? 'dst' : 'src';
  const rows = getDb()
    .prepare(
      `SELECT n.* FROM edges e JOIN nodes n ON n.id = e.${other}
       WHERE e.${col} = ? AND e.rel = ? ORDER BY e.id ASC`
    )
    .all(id, rel);
  return rows.map((r: any) => parseRow(r)).filter(Boolean) as GraphNode[];
}

export function edgesFor(id: string, rel?: string): GraphEdge[] {
  const db = getDb();
  const rows = rel
    ? db
        .prepare('SELECT * FROM edges WHERE (src = ? OR dst = ?) AND rel = ? ORDER BY id')
        .all(id, id, rel)
    : db.prepare('SELECT * FROM edges WHERE src = ? OR dst = ? ORDER BY id').all(id, id);
  return rows.map((r: any) => ({
    src: r.src,
    dst: r.dst,
    rel: r.rel,
    data: JSON.parse(r.data || '{}'),
    createdAt: r.created_at,
  }));
}

// ---------------------------------------------------------------------------
// Event ledger (append-only, hash-chained)
// ---------------------------------------------------------------------------

export interface LedgerEvent<T = any> {
  seq: number;
  type: string;
  agentId?: string;
  data: T;
  createdAt: string;
  prevHash: string;
  hash: string;
}

function hashEvent(
  prevHash: string,
  type: string,
  agentId: string | null,
  data: any,
  createdAt: string
): string {
  // Stable key order so verification is deterministic.
  const canonical = JSON.stringify({ data, type, agentId, createdAt });
  return crypto
    .createHash('sha256')
    .update(prevHash + '|' + canonical)
    .digest('hex');
}

export function appendEvent<T = any>(
  type: string,
  agentId: string | null,
  data: T,
  at: string = nowIso()
): LedgerEvent<T> {
  const db = getDb();
  const prev = db.prepare('SELECT hash FROM events ORDER BY seq DESC LIMIT 1').get();
  const prevHash = prev?.hash || 'genesis';
  const hash = hashEvent(prevHash, type, agentId, data, at);
  db.prepare(
    'INSERT INTO events (type, agent_id, data, created_at, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(type, agentId, JSON.stringify(data), at, prevHash, hash);
  const row = db.prepare('SELECT * FROM events ORDER BY seq DESC LIMIT 1').get();
  return rowToEvent(row);
}

function rowToEvent(row: any): LedgerEvent {
  return {
    seq: Number(row.seq),
    type: row.type,
    agentId: row.agent_id || undefined,
    data: JSON.parse(row.data || '{}'),
    createdAt: row.created_at,
    prevHash: row.prev_hash,
    hash: row.hash,
  };
}

export function listEvents(filter?: {
  types?: string[];
  agentId?: string;
}): LedgerEvent[] {
  const db = getDb();
  let rows: any[];
  if (filter?.types?.length) {
    const marks = filter.types.map(() => '?').join(',');
    rows = db
      .prepare(`SELECT * FROM events WHERE type IN (${marks}) ORDER BY seq ASC`)
      .all(...filter.types);
  } else {
    rows = db.prepare('SELECT * FROM events ORDER BY seq ASC').all();
  }
  let events = rows.map(rowToEvent);
  if (filter?.agentId) {
    const id = filter.agentId;
    events = events.filter(
      (e) =>
        e.agentId === id ||
        e.data?.lenderAgentId === id ||
        e.data?.borrowerAgentId === id ||
        e.data?.fromAgentId === id ||
        e.data?.toAgentId === id
    );
  }
  return events;
}

/** Recompute the hash chain and report the first broken link, if any. */
export function verifyLedger(): {
  ok: boolean;
  count: number;
  brokenAt?: number;
  head?: string;
} {
  const events = listEvents();
  let prevHash = 'genesis';
  for (const e of events) {
    const expected = hashEvent(prevHash, e.type, e.agentId ?? null, e.data, e.createdAt);
    if (expected !== e.hash || e.prevHash !== prevHash) {
      return { ok: false, count: events.length, brokenAt: e.seq };
    }
    prevHash = e.hash;
  }
  return { ok: true, count: events.length, head: prevHash };
}

export function eventCount(): number {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM events').get();
  return Number(row?.c || 0);
}
