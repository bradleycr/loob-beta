// Wild companions on the Map ("Look around").
//
// One stable roll per person per day: about one day in five a single wild
// companion (Nexus, Scout or Civis) is around to be found. The rest of the time
// the map is quiet — wild companions are rare, not scattered everywhere.

import { WILD_COMPANIONS } from '@/lib/companions';

/** One day in this many, a wild companion turns up. */
export const WILD_COMPANION_CHANCE = 5;

/** Test window hook, read only when NODE_ENV !== 'production'. */
export const WILD_COMPANION_TEST_WINDOW_KEY = '__loobWildCompanionOverride';

let testOverride: string[] | null = null;

/** Local calendar day, e.g. 2026-12-25. */
export function wildDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Small deterministic string hash (FNV-1a, 32-bit). */
export function wildHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** The wild companion id for this person on this day, or null when none is out. */
export function wildCompanionForDay(dayKeyValue: string, personKey: string): string | null {
  if (!personKey) return null;
  const seed = `${personKey}|${dayKeyValue}`;
  if (wildHash(`${seed}|roll`) % WILD_COMPANION_CHANCE !== 0) return null;
  if (WILD_COMPANIONS.length === 0) return null;
  const index = wildHash(`${seed}|pick`) % WILD_COMPANIONS.length;
  return WILD_COMPANIONS[index].id;
}

/**
 * The wild companions to draw today (zero or one). Tests may force the rare
 * case with `setWildCompanionOverrideForTests` or, in a browser driven by
 * Playwright, `window.__loobWildCompanionOverride = ['nexus']` (or `[]` for a
 * quiet day). Both are ignored in production builds.
 */
export function resolveWildCompanionIds(
  dayKeyValue: string,
  personKey: string
): string[] {
  if (process.env.NODE_ENV !== 'production') {
    if (testOverride !== null) return validWildIds(testOverride);
    if (typeof window !== 'undefined') {
      const raw = (window as any)[WILD_COMPANION_TEST_WINDOW_KEY];
      if (raw === 'none') return [];
      if (Array.isArray(raw)) return validWildIds(raw);
    }
  }
  const id = wildCompanionForDay(dayKeyValue, personKey);
  return id ? [id] : [];
}

function validWildIds(raw: unknown[]): string[] {
  const allowed = new Set(WILD_COMPANIONS.map((c) => c.id));
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    if (allowed.has(value) && !out.includes(value)) out.push(value);
    if (out.length >= WILD_COMPANIONS.length) break;
  }
  return out;
}

/** Test seam (jest): null clears the override. No-op in production. */
export function setWildCompanionOverrideForTests(ids: string[] | null): void {
  if (process.env.NODE_ENV === 'production') return;
  testOverride = ids ? [...ids] : null;
}
