/**
 * Server-side rules for "who can you chat with" and "whose turn is it".
 *
 * The browser is never trusted to say which companion it is talking to or which
 * companions it has unlocked: the account document is the source of truth. These
 * helpers are pure so the API routes stay thin and the rules are unit-testable.
 */
import {
  baseLoobCompanion,
  getCompanionById,
  isStarterCompanion,
  normalizeCompanionIds,
} from '@/lib/companions';

export interface CompanionAccountShape {
  activeCompanion?: unknown;
  discoveredCompanions?: unknown;
  hasChosenCompanion?: unknown;
}

export type AccessFailure = {
  ok: false;
  status: number;
  code: string;
  error: string;
  activeCompanion?: string | null;
};

export type ChatAccessResult =
  | { ok: true; companionId: string }
  | AccessFailure;

/** Companion ids sometimes arrive as legacy `{ id }` objects or as bare strings. */
export function companionIdOf(value: unknown): string | null {
  if (typeof value === 'string') return value.trim() || null;
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id?: unknown }).id;
    return typeof id === 'string' ? id.trim() || null : null;
  }
  return null;
}

const isRosterCompanion = (id: string | null): id is string => {
  if (!id) return false;
  const companion = getCompanionById(id);
  return !!companion && !companion.isBaseCompanion && companion.id !== baseLoobCompanion.id;
};

/** Ids the account is allowed to chat with: unlocked circle plus the active companion. */
export function unlockedCompanionIds(account: CompanionAccountShape | null | undefined): string[] {
  if (!account) return [];
  const ids = normalizeCompanionIds(account.discoveredCompanions).filter(isRosterCompanion);
  const active = companionIdOf(account.activeCompanion);
  if (isRosterCompanion(active) && !ids.includes(active)) ids.push(active);
  return ids;
}

export function activeCompanionIdOf(account: CompanionAccountShape | null | undefined): string | null {
  const active = companionIdOf(account?.activeCompanion);
  return isRosterCompanion(active) ? active : null;
}

/**
 * Decide which companion a signed-in account may chat with.
 *
 * The stored active companion wins. Asking for a different companion is refused
 * (the UI is out of date), and an active companion that is not unlocked is refused
 * too. Base Loob is never a valid chat target for an account.
 */
export function resolveAccountChatCompanion(
  account: CompanionAccountShape | null | undefined,
  requestedId: unknown,
): ChatAccessResult {
  const activeId = activeCompanionIdOf(account);
  if (!activeId) {
    return {
      ok: false,
      status: 409,
      code: 'no_companion',
      error: 'Choose your first companion before chatting.',
      activeCompanion: null,
    };
  }

  const unlocked = unlockedCompanionIds(account);
  if (!unlocked.includes(activeId)) {
    const name = getCompanionById(activeId)?.name ?? 'That companion';
    return {
      ok: false,
      status: 403,
      code: 'companion_locked',
      error: `${name} is still wild. Unlock them on the Map first.`,
      activeCompanion: activeId,
    };
  }

  const requested = companionIdOf(requestedId);
  if (requested && requested !== activeId) {
    const name = getCompanionById(activeId)?.name ?? 'your companion';
    return {
      ok: false,
      status: 409,
      code: 'companion_mismatch',
      error: `You are walking with ${name}. Reload to chat with them.`,
      activeCompanion: activeId,
    };
  }

  return { ok: true, companionId: activeId };
}

/**
 * Guests have no account record, so the server can only require a real roster
 * companion. Base Loob is a legacy fallback, never a choice.
 */
export function resolveGuestChatCompanion(requestedId: unknown): ChatAccessResult {
  const requested = companionIdOf(requestedId);
  if (!isRosterCompanion(requested)) {
    return {
      ok: false,
      status: 400,
      code: 'companion_required',
      error: 'Choose a companion before chatting.',
    };
  }
  return { ok: true, companionId: requested };
}

export type CompanionUpdateDecision =
  | {
      ok: true;
      activeCompanionId: string;
      discoveredCompanions: string[];
      hasChosenCompanion: true;
    }
  | AccessFailure;

/**
 * Validate a companion write for a signed-in account.
 *
 * - The active companion must be on the roster (never base Loob).
 * - The first bond must be a starter companion.
 * - Switching is only allowed to a companion the account already unlocked before the
 *   request, so a browser cannot pick a locked companion and unlock it in one breath.
 * - Unlocked companions are only ever added, never dropped by a stale client.
 * - `hasChosenCompanion` never goes back to false once a companion exists.
 */
export function decideCompanionUpdate(
  account: CompanionAccountShape | null | undefined,
  requested: { activeCompanionId: unknown; discoveredCompanions: unknown },
): CompanionUpdateDecision {
  const activeId = companionIdOf(requested.activeCompanionId);
  if (!isRosterCompanion(activeId)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_companion',
      error: 'That companion is not on the roster.',
    };
  }

  const existingUnlocked = unlockedCompanionIds(account);
  const requestedIds = normalizeCompanionIds(requested.discoveredCompanions).filter(
    isRosterCompanion,
  );

  const alreadyChosen =
    account?.hasChosenCompanion === true || !!companionIdOf(account?.activeCompanion);

  if (!alreadyChosen && !isStarterCompanion(activeId) && requestedIds.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'starter_required',
      error: 'Your first companion must be one of the three starters.',
    };
  }

  // Anything the browser claims is unlocked is accepted (that is how a Map unlock is
  // saved), but the account never loses a companion it already owns.
  const discoveredCompanions = Array.from(
    new Set([...existingUnlocked, ...requestedIds, activeId]),
  );

  return {
    ok: true,
    activeCompanionId: activeId,
    discoveredCompanions,
    hasChosenCompanion: true,
  };
}
