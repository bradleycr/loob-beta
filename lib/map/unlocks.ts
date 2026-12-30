// Unlocked Loobricate landmarks on the Map.
//
// Guest unlocks live in localStorage (one key, device-wide so signing out keeps
// them). Signed-in unlocks are also saved to the account via /api/map/unlocks
// so they follow the person across devices and reloads.

export const UNLOCK_STORAGE_KEY = 'loobMapUnlockedLoobricates';

export function sanitizeUnlockIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const id = value.trim();
    if (!id || id.length > 120) continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

export function readLocalUnlocks(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(UNLOCK_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeUnlockIds(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function writeLocalUnlocks(ids: string[]): string[] {
  const next = sanitizeUnlockIds(ids);
  if (typeof window === 'undefined' || !window.localStorage) return next;
  try {
    window.localStorage.setItem(UNLOCK_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode / quota: in-memory state still holds for this visit.
  }
  return next;
}

/** Fired on window whenever a place is unlocked, so anything open updates. */
export const UNLOCK_EVENT = 'loob:loobricate-unlocked';

export function addLocalUnlock(id: string): string[] {
  const next = writeLocalUnlocks([...readLocalUnlocks(), id]);
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(UNLOCK_EVENT, { detail: id }));
    } catch {
      // An older browser without CustomEvent still keeps the unlock saved.
    }
  }
  return next;
}

export async function fetchServerUnlocks(): Promise<string[]> {
  try {
    const res = await fetch('/api/map/unlocks', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    return sanitizeUnlockIds(data?.unlocked);
  } catch {
    return [];
  }
}

export async function saveServerUnlock(id: string): Promise<string[]> {
  try {
    const res = await fetch('/api/map/unlocks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ loobricateId: id }),
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    return sanitizeUnlockIds(data?.unlocked);
  } catch {
    return [];
  }
}
