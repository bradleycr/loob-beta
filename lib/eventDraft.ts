// Turns "I want to have a birthday party, I need a speaker stack and a
// photographer" into the shape the host-an-event flow already understands.
//
// The LLM is asked for raw JSON, but nothing it says is trusted blindly:
// normalizeEventDraft maps needs onto the real EVENT_NEEDS ids, drops
// anything that does not match, and returns null when there is no event to
// set up. No I/O here so it stays unit-testable.

import { EVENT_NEEDS } from './motifs';

export type EventDraftConfidence = 'high' | 'low';

export interface EventDraft {
  name: string;
  needIds: string[];
  customNeeds: string[];
  confidence: EventDraftConfidence;
}

const MAX_NAME = 60;
const MAX_NEED_LEN = 60;
const MAX_CUSTOM = 6;
const MAX_NEEDS = 20;

/** One line per need id, for the extraction prompt. */
export function eventNeedGlossary(): string {
  return EVENT_NEEDS.map((need) => `${need.id} = ${need.name} (${need.kind})`).join('\n');
}

/** Index of the '}' that closes the '{' at `start`, honouring JSON strings. */
function findMatchingBrace(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const DRAFT_HINTS = ['event', 'draft', 'name', 'eventName', 'needs', 'needIds', 'customNeeds'];

/**
 * Pull the draft object out of a model reply, fences and chatter included.
 * Tries every '{' in turn so a stray brace in prose before the JSON cannot
 * swallow the real object.
 */
export function parseDraftJson(text: string): any | null {
  if (!text || typeof text !== 'string') return null;
  let firstValid: any | null = null;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '{') continue;
    const end = findMatchingBrace(text, i);
    if (end === -1) continue;
    let parsed: any;
    try {
      parsed = JSON.parse(text.slice(i, end + 1));
    } catch {
      continue;
    }
    if (parsed && typeof parsed === 'object' && DRAFT_HINTS.some((key) => key in parsed)) return parsed;
    if (firstValid === null) firstValid = parsed;
  }
  return firstValid;
}

/**
 * Accepts the model's `{ event: {...} | null }` envelope (or a bare draft) and
 * returns a clean draft, or null when there is nothing worth offering.
 */
export function normalizeEventDraft(raw: any): EventDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const inner = raw.event !== undefined ? raw.event : raw.draft !== undefined ? raw.draft : raw;
  if (!inner || typeof inner !== 'object') return null;

  const name = String(inner.name ?? inner.eventName ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME);
  if (!name) return null;

  const rawIds: unknown[] = Array.isArray(inner.needIds)
    ? inner.needIds
    : Array.isArray(inner.needs)
      ? inner.needs
      : [];
  const needIds: string[] = [];
  for (const item of rawIds) {
    const key = String(item ?? '').trim().toLowerCase();
    if (!key) continue;
    const match = EVENT_NEEDS.find((need) => need.id === key || need.name.toLowerCase() === key);
    if (match && !needIds.includes(match.id)) needIds.push(match.id);
    if (needIds.length >= MAX_NEEDS) break;
  }

  const rawCustom: unknown[] = Array.isArray(inner.customNeeds) ? inner.customNeeds : [];
  const reservedNames = new Set(
    needIds.map((id) => EVENT_NEEDS.find((need) => need.id === id)?.name.toLowerCase() || id)
  );
  const customNeeds: string[] = [];
  for (const item of rawCustom) {
    const value = String(item ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_NEED_LEN);
    if (!value) continue;
    const lower = value.toLowerCase();
    if (reservedNames.has(lower)) continue;
    if (customNeeds.some((existing) => existing.toLowerCase() === lower)) continue;
    customNeeds.push(value);
    if (customNeeds.length >= MAX_CUSTOM) break;
  }

  if (needIds.length === 0 && customNeeds.length === 0) return null;

  return {
    name,
    needIds,
    customNeeds,
    confidence: inner.confidence === 'high' ? 'high' : 'low',
  };
}

/** Human labels for a draft, in the order the person will see them. */
export function eventDraftLabels(draft: EventDraft): string[] {
  const labels: string[] = [];
  for (const id of draft.needIds) {
    const need = EVENT_NEEDS.find((item) => item.id === id);
    if (need) labels.push(need.name);
  }
  return [...labels, ...draft.customNeeds];
}
