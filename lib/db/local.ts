// lib/db/local.ts
// A small, file-backed document store that implements the subset of the
// Astra DB collection API this app uses (find/findOne/insert/update/delete,
// vector ranking, and basic Mongo-style operators).
//
// The original Astra DB database behind this project no longer resolves, so
// development uses this store instead. Data lives in one JSON file per
// collection under LOOB_DATA_DIR (default: <cwd>/data/local-db).

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type Doc = Record<string, any>;

export interface FindOptions {
  limit?: number;
  skip?: number;
  sort?: Record<string, any>;
  projection?: Record<string, 0 | 1 | boolean>;
  includeSimilarity?: boolean;
}

export interface WriteResult {
  acknowledged: boolean;
  insertedId?: string;
  insertedCount?: number;
  matchedCount: number;
  modifiedCount: number;
  deletedCount?: number;
  upsertedId?: string;
}

const COLLECTION_NAME_RE = /^[A-Za-z0-9_$-]+$/;

function dataDir(): string {
  return process.env.LOOB_DATA_DIR || path.join(process.cwd(), 'data', 'local-db');
}

function collectionPath(name: string): string {
  if (!COLLECTION_NAME_RE.test(name)) {
    throw new Error(`Invalid collection name: ${name}`);
  }
  return path.join(dataDir(), `${name}.json`);
}

export const clone = <T>(value: T): T =>
  value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

// --- per-process write serialization -------------------------------------
const locks = new Map<string, Promise<unknown>>();

function withLock<T>(name: string, fn: () => T | Promise<T>): Promise<T> {
  const prev = locks.get(name) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(
    name,
    next.then(
      () => undefined,
      () => undefined
    )
  );
  return next as Promise<T>;
}

function readAll(name: string): Doc[] {
  const file = collectionPath(name);
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err: any) {
    if (err && err.code === 'ENOENT') return [];
    // A corrupt file should be loud but not take the whole request down.
    console.error(`[local-db] failed to read collection "${name}":`, err);
    return [];
  }
}

function writeAll(name: string, docs: Doc[]): void {
  const file = collectionPath(name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(docs, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

// --- query engine ---------------------------------------------------------

function getPath(doc: any, pathStr: string): any {
  const parts = pathStr.split('.');
  let current = doc;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    current = current[part];
  }
  return current;
}

function setPath(doc: any, pathStr: string, value: any): void {
  const parts = pathStr.split('.');
  let current = doc;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (current[part] === null || typeof current[part] !== 'object') {
      current[part] = {};
    }
    current = current[part];
  }
  current[parts[parts.length - 1]] = value;
}

function unsetPath(doc: any, pathStr: string): void {
  const parts = pathStr.split('.');
  let current = doc;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (current[part] === null || typeof current[part] !== 'object') return;
    current = current[part];
  }
  delete current[parts[parts.length - 1]];
}

function isOperatorObject(value: any): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value instanceof Date) {
    return false;
  }
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((k) => k.startsWith('$'));
}

function deepEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function toComparable(value: any): any {
  if (value instanceof Date) return value.getTime();
  return value;
}

function compareValues(a: any, b: any): number {
  a = toComparable(a);
  b = toComparable(b);
  if (a === b) return 0;
  if (a === undefined || a === null) return 1;
  if (b === undefined || b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  return String(a).localeCompare(String(b));
}

function matchOperator(fieldValue: any, op: string, operand: any, wholeDoc: Doc, fieldExists: boolean): boolean {
  const values = Array.isArray(fieldValue) ? fieldValue : [fieldValue];
  switch (op) {
    case '$eq':
      return values.some((v) => deepEqual(v, operand));
    case '$ne':
      return !values.some((v) => deepEqual(v, operand));
    case '$gt':
      return values.some((v) => v !== null && v !== undefined && compareValues(v, operand) > 0);
    case '$gte':
      return values.some((v) => v !== null && v !== undefined && compareValues(v, operand) >= 0);
    case '$lt':
      return values.some((v) => v !== null && v !== undefined && compareValues(v, operand) < 0);
    case '$lte':
      return values.some((v) => v !== null && v !== undefined && compareValues(v, operand) <= 0);
    case '$in': {
      if (!Array.isArray(operand)) return false;
      return values.some((v) => operand.some((o) => deepEqual(v, o)));
    }
    case '$nin': {
      if (!Array.isArray(operand)) return true;
      return !values.some((v) => operand.some((o) => deepEqual(v, o)));
    }
    case '$exists':
      return Boolean(operand) === fieldExists;
    case '$regex': {
      const flags = typeof operand === 'object' && operand instanceof RegExp ? operand.flags : '';
      const pattern = operand instanceof RegExp ? operand.source : String(operand);
      const re = new RegExp(pattern, flags);
      return values.some((v) => typeof v === 'string' && re.test(v));
    }
    case '$options':
      return true; // handled alongside $regex
    case '$size':
      return Array.isArray(fieldValue) && fieldValue.length === operand;
    case '$all':
      return Array.isArray(fieldValue) && Array.isArray(operand) && operand.every((o) => fieldValue.some((v) => deepEqual(v, o)));
    case '$not':
      return !matchCondition(fieldValue, operand, wholeDoc, fieldExists);
    case '$elemMatch':
      return Array.isArray(fieldValue) && fieldValue.some((item) => item && typeof item === 'object' && matches(item, operand));
    case '$type':
      // Not needed by this app; treat as non-matching rather than crashing.
      return false;
    default:
      throw new Error(`[local-db] unsupported operator: ${op}`);
  }
}

function matchCondition(fieldValue: any, condition: any, wholeDoc: Doc, fieldExists: boolean): boolean {
  if (isOperatorObject(condition)) {
    let regexFlags = '';
    if (typeof condition.$options === 'string') regexFlags = condition.$options;
    for (const [op, operand] of Object.entries(condition)) {
      if (op === '$options') continue;
      if (op === '$regex') {
        const pattern = operand instanceof RegExp ? operand.source : String(operand);
        const flags = operand instanceof RegExp ? operand.flags : regexFlags;
        const re = new RegExp(pattern, flags);
        const values = Array.isArray(fieldValue) ? fieldValue : [fieldValue];
        if (!values.some((v) => typeof v === 'string' && re.test(v))) return false;
        continue;
      }
      if (!matchOperator(fieldValue, op, operand, wholeDoc, fieldExists)) return false;
    }
    return true;
  }

  // Plain equality, with array containment semantics.
  if (Array.isArray(fieldValue) && !Array.isArray(condition)) {
    return fieldValue.some((v) => deepEqual(v, condition));
  }
  return deepEqual(fieldValue, condition);
}

export function matches(doc: Doc, filter: any): boolean {
  if (!filter || typeof filter !== 'object') return true;
  for (const [key, condition] of Object.entries(filter)) {
    if (key === '$or') {
      if (!Array.isArray(condition) || !condition.some((sub) => matches(doc, sub))) return false;
      continue;
    }
    if (key === '$and') {
      if (!Array.isArray(condition) || !condition.every((sub) => matches(doc, sub))) return false;
      continue;
    }
    if (key === '$nor') {
      if (Array.isArray(condition) && condition.some((sub) => matches(doc, sub))) return false;
      continue;
    }
    if (key === '$comment') continue;
    if (key.startsWith('$')) {
      throw new Error(`[local-db] unsupported top-level operator: ${key}`);
    }
    const fieldValue = getPath(doc, key);
    const fieldExists = fieldValue !== undefined;
    if (condition === undefined) {
      // Serialization drops undefined values; treat as "no constraint".
      continue;
    }
    if (!matchCondition(fieldValue, condition, doc, fieldExists)) return false;
  }
  return true;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function applyProjection(doc: Doc, projection?: Record<string, 0 | 1 | boolean>): Doc {
  if (!projection) return doc;
  const entries = Object.entries(projection);
  if (entries.length === 0) return doc;
  const includes = entries.filter(([, v]) => v).map(([k]) => k);
  const excludes = entries.filter(([, v]) => !v).map(([k]) => k);
  if (includes.length > 0) {
    const out: Doc = {};
    const keys = new Set([...includes, ...(projection._id === 0 ? [] : ['_id'])]);
    for (const key of keys) {
      const value = getPath(doc, key);
      if (value !== undefined) setPath(out, key, value);
    }
    return out;
  }
  const out = clone(doc);
  for (const key of excludes) unsetPath(out, key);
  return out;
}

export function sortDocs(docs: Doc[], sort?: Record<string, any>, includeSimilarity = false): Doc[] {
  if (!sort) return docs;
  const keys = Object.keys(sort);
  if (keys.length === 0) return docs;

  if (typeof sort.$vector !== 'undefined') {
    const vector = sort.$vector as number[];
    const direction = sort.$meta === 'vector' ? -1 : 1; // default: most similar first
    const scored = docs.map((doc) => {
      const docVector = doc.$vector;
      const similarity = Array.isArray(docVector) ? cosineSimilarity(vector, docVector) : -Infinity;
      // Astra exposes `$similarity`; older @astrajs code in this app reads `_similarity`.
      const sim = similarity === -Infinity ? null : similarity;
      const copy = includeSimilarity ? { ...doc, $similarity: sim, _similarity: sim } : doc;
      return { doc: copy, similarity };
    });
    scored.sort((a, b) => {
      if (a.similarity === b.similarity) return 0;
      return direction >= 0 ? b.similarity - a.similarity : a.similarity - b.similarity;
    });
    return scored.map((s) => s.doc);
  }

  const sorted = [...docs].sort((a, b) => {
    for (const key of keys) {
      const dir = Number(sort[key]) < 0 ? -1 : 1;
      const cmp = compareValues(getPath(a, key), getPath(b, key));
      if (cmp !== 0) return cmp * dir;
    }
    return 0;
  });
  return sorted;
}

// --- cursor ---------------------------------------------------------------

export class LocalCursor {
  private docs: Doc[];
  private opts: FindOptions;
  private offset = 0;

  constructor(docs: Doc[], opts: FindOptions = {}) {
    this.docs = docs;
    this.opts = { ...opts };
  }

  sort(spec: Record<string, any>): this {
    this.opts.sort = spec;
    return this;
  }

  limit(n: number): this {
    this.opts.limit = n;
    return this;
  }

  skip(n: number): this {
    this.opts.skip = n;
    return this;
  }

  project(spec: Record<string, 0 | 1 | boolean>): this {
    this.opts.projection = spec;
    return this;
  }

  private resolve(): Doc[] {
    const { sort, skip, limit, projection } = this.opts;
    const includeSimilarity = Boolean(this.opts.includeSimilarity);
    let result = sortDocs(this.docs.map(clone), sort, includeSimilarity);
    if (skip) result = result.slice(skip);
    if (typeof limit === 'number' && limit >= 0) result = result.slice(0, limit);
    result = result.map((doc) => applyProjection(doc, projection));
    return result;
  }

  async toArray(): Promise<Doc[]> {
    return this.resolve();
  }

  async next(): Promise<Doc | null> {
    const rows = this.resolve();
    if (this.offset >= rows.length) return null;
    return rows[this.offset++];
  }

  async hasNext(): Promise<boolean> {
    return this.offset < this.resolve().length;
  }

  async forEach(fn: (doc: Doc) => void): Promise<void> {
    const rows = this.resolve();
    for (const row of rows) fn(row);
  }

  async map<T>(fn: (doc: Doc) => T): Promise<T[]> {
    return this.resolve().map(fn);
  }

  async count(): Promise<number> {
    return this.resolve().length;
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<Doc> {
    for (const doc of this.resolve()) yield doc;
  }
}

// --- collection -----------------------------------------------------------

export function applyUpdate(doc: Doc, update: Doc): Doc {
  const next = clone(doc);
  const hasOperators = Object.keys(update).some((k) => k.startsWith('$'));
  if (!hasOperators) {
    // Treat a bare document as a $set of its fields.
    update = { $set: update };
  }
  for (const [op, payload] of Object.entries(update)) {
    switch (op) {
      case '$set':
        for (const [k, v] of Object.entries(payload as Doc)) setPath(next, k, clone(v));
        break;
      case '$unset':
        for (const k of Object.keys(payload as Doc)) unsetPath(next, k);
        break;
      case '$inc':
        for (const [k, v] of Object.entries(payload as Doc)) {
          const current = getPath(next, k);
          setPath(next, k, (typeof current === 'number' ? current : 0) + Number(v));
        }
        break;
      case '$push':
        for (const [k, v] of Object.entries(payload as Doc)) {
          const current = getPath(next, k);
          const arr = Array.isArray(current) ? current : [];
          if (v && typeof v === 'object' && Array.isArray((v as any).$each)) {
            arr.push(...clone((v as any).$each));
          } else {
            arr.push(clone(v));
          }
          setPath(next, k, arr);
        }
        break;
      case '$addToSet':
        for (const [k, v] of Object.entries(payload as Doc)) {
          const current = getPath(next, k);
          const arr = Array.isArray(current) ? current : [];
          const items = v && typeof v === 'object' && Array.isArray((v as any).$each) ? (v as any).$each : [v];
          for (const item of items) {
            if (!arr.some((existing) => deepEqual(existing, item))) arr.push(clone(item));
          }
          setPath(next, k, arr);
        }
        break;
      case '$pull':
        for (const [k, cond] of Object.entries(payload as Doc)) {
          const current = getPath(next, k);
          if (Array.isArray(current)) {
            setPath(next, k, current.filter((item) => !matchCondition(item, cond, item && typeof item === 'object' ? item : {}, true)));
          }
        }
        break;
      default:
        throw new Error(`[local-db] unsupported update operator: ${op}`);
    }
  }
  return next;
}

export function normalizeForStorage(doc: any): Doc {
  // JSON round-trip turns Date into ISO strings, matching how the data is persisted
  const out: Doc = {};
  for (const [k, v] of Object.entries(doc)) {
    if (v instanceof Date) out[k] = v.toISOString();
    else out[k] = v;
  }
  return out;
}

export class LocalCollection {
  readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  find(filter: any = {}, options: FindOptions = {}): LocalCursor {
    const docs = readAll(this.name).filter((doc) => matches(doc, filter));
    return new LocalCursor(docs, options);
  }

  async findOne(filter: any = {}, options: FindOptions = {}): Promise<Doc | null> {
    const docs = readAll(this.name).filter((doc) => matches(doc, filter));
    const rows = await new LocalCursor(docs, { ...options, limit: 1 }).toArray();
    return rows.length > 0 ? rows[0] : null;
  }

  /** Astra-style alias for countDocuments. */
  async count(filter: any = {}): Promise<number> {
    return this.countDocuments(filter);
  }

  async countDocuments(filter: any = {}): Promise<number> {
    return readAll(this.name).filter((doc) => matches(doc, filter)).length;
  }

  async insertOne(doc: Doc): Promise<WriteResult> {
    return withLock(this.name, () => {
      const docs = readAll(this.name);
      const toInsert = { ...normalizeForStorage(doc) };
      if (!toInsert._id) toInsert._id = crypto.randomUUID();
      if (docs.some((existing) => existing._id === toInsert._id)) {
        throw new Error(`Duplicate _id: ${toInsert._id}`);
      }
      docs.push(toInsert);
      writeAll(this.name, docs);
      return { acknowledged: true, insertedId: toInsert._id, insertedCount: 1, matchedCount: 0, modifiedCount: 0 };
    });
  }

  async insertMany(docs: Doc[]): Promise<WriteResult & { insertedIds: string[] }> {
    return withLock(this.name, () => {
      const rows = readAll(this.name);
      const insertedIds: string[] = [];
      for (const doc of docs) {
        const toInsert = { ...normalizeForStorage(doc) };
        if (!toInsert._id) toInsert._id = crypto.randomUUID();
        if (rows.some((existing) => existing._id === toInsert._id)) {
          throw new Error(`Duplicate _id: ${toInsert._id}`);
        }
        rows.push(toInsert);
        insertedIds.push(toInsert._id);
      }
      writeAll(this.name, rows);
      return {
        acknowledged: true,
        insertedCount: insertedIds.length,
        insertedIds,
        matchedCount: 0,
        modifiedCount: 0,
      };
    });
  }

  async updateOne(filter: any, update: Doc, options: { upsert?: boolean } = {}): Promise<WriteResult> {
    return withLock(this.name, () => {
      const docs = readAll(this.name);
      const index = docs.findIndex((doc) => matches(doc, filter));
      if (index === -1) {
        if (options.upsert) {
          const base = normalizeForStorage(update.$set ?? update);
          const toInsert = { ...filter, ...base };
          if (!toInsert._id) toInsert._id = crypto.randomUUID();
          docs.push(toInsert);
          writeAll(this.name, docs);
          return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedId: toInsert._id };
        }
        return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
      }
      docs[index] = normalizeForStorage(applyUpdate(docs[index], update));
      writeAll(this.name, docs);
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
    });
  }

  async updateMany(filter: any, update: Doc): Promise<WriteResult> {
    return withLock(this.name, () => {
      const docs = readAll(this.name);
      let modifiedCount = 0;
      let matchedCount = 0;
      for (let i = 0; i < docs.length; i++) {
        if (!matches(docs[i], filter)) continue;
        matchedCount++;
        docs[i] = normalizeForStorage(applyUpdate(docs[i], update));
        modifiedCount++;
      }
      if (matchedCount > 0) writeAll(this.name, docs);
      return { acknowledged: true, matchedCount, modifiedCount };
    });
  }

  async replaceOne(filter: any, replacement: Doc, options: { upsert?: boolean } = {}): Promise<WriteResult> {
    return withLock(this.name, () => {
      const docs = readAll(this.name);
      const index = docs.findIndex((doc) => matches(doc, filter));
      if (index === -1) {
        if (options.upsert) return this.insertOne(replacement);
        return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
      }
      const next = { ...normalizeForStorage(replacement), _id: replacement._id ?? docs[index]._id };
      docs[index] = next;
      writeAll(this.name, docs);
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
    });
  }

  async deleteOne(filter: any = {}): Promise<WriteResult> {
    return withLock(this.name, () => {
      const docs = readAll(this.name);
      const index = docs.findIndex((doc) => matches(doc, filter));
      if (index === -1) return { acknowledged: true, matchedCount: 0, modifiedCount: 0, deletedCount: 0 };
      docs.splice(index, 1);
      writeAll(this.name, docs);
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1, deletedCount: 1 };
    });
  }

  async deleteMany(filter: any = {}): Promise<WriteResult> {
    return withLock(this.name, () => {
      const docs = readAll(this.name);
      const remaining = docs.filter((doc) => !matches(doc, filter));
      const deletedCount = docs.length - remaining.length;
      if (deletedCount > 0) writeAll(this.name, remaining);
      return { acknowledged: true, matchedCount: deletedCount, modifiedCount: deletedCount, deletedCount };
    });
  }

  async bulkWrite(operations: any[]): Promise<WriteResult> {
    // Delegate sequentially so each operation sees the previous one's result.
    const result: WriteResult = { acknowledged: true, matchedCount: 0, modifiedCount: 0, deletedCount: 0, insertedCount: 0 };
    for (const op of operations) {
      if (op.insertOne) {
        const res = await this.insertOne(op.insertOne.document);
        result.insertedCount = (result.insertedCount ?? 0) + 1;
        result.insertedId = res.insertedId;
      } else if (op.updateOne) {
        const res = await this.updateOne(op.updateOne.filter, op.updateOne.update, op.updateOne.upsert ? { upsert: true } : {});
        result.matchedCount += res.matchedCount;
        result.modifiedCount += res.modifiedCount;
        if (res.upsertedId) result.upsertedId = res.upsertedId;
      } else if (op.updateMany) {
        const res = await this.updateMany(op.updateMany.filter, op.updateMany.update);
        result.matchedCount += res.matchedCount;
        result.modifiedCount += res.modifiedCount;
      } else if (op.deleteOne) {
        const res = await this.deleteOne(op.deleteOne.filter);
        result.deletedCount = (result.deletedCount ?? 0) + 1;
      } else if (op.deleteMany) {
        const res = await this.deleteMany(op.deleteMany.filter);
        result.deletedCount = (result.deletedCount ?? 0) + (res.deletedCount ?? 0);
      } else if (op.replaceOne) {
        const res = await this.replaceOne(op.replaceOne.filter, op.replaceOne.replacement ?? op.replaceOne.update);
        result.matchedCount += res.matchedCount;
        result.modifiedCount += res.modifiedCount;
      } else {
        throw new Error(`[local-db] unsupported bulkWrite operation: ${Object.keys(op).join(', ')}`);
      }
    }
    return result;
  }
}

export class LocalDB {
  async collection(name: string): Promise<LocalCollection> {
    return new LocalCollection(name);
  }

  async createCollection(name: string, _options?: any): Promise<LocalCollection> {
    const file = collectionPath(name);
    if (!fs.existsSync(file)) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      writeAll(name, []);
    }
    return new LocalCollection(name);
  }

  async listCollections(): Promise<{ name: string }[]> {
    try {
      return fs
        .readdirSync(dataDir())
        .filter((f) => f.endsWith('.json'))
        .map((f) => ({ name: f.replace(/\.json$/, '') }));
    } catch {
      return [];
    }
  }

  async dropCollection(name: string): Promise<void> {
    try {
      fs.unlinkSync(collectionPath(name));
    } catch (err: any) {
      if (err?.code !== 'ENOENT') throw err;
    }
  }
}
