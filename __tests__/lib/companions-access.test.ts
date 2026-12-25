import {
  companionIdOf,
  decideCompanionUpdate,
  resolveAccountChatCompanion,
  resolveGuestChatCompanion,
  unlockedCompanionIds,
} from '@/lib/companions/access';

describe('companionIdOf', () => {
  it('reads bare strings and legacy { id } objects', () => {
    expect(companionIdOf('logis')).toBe('logis');
    expect(companionIdOf({ id: 'ash' })).toBe('ash');
    expect(companionIdOf('  ')).toBeNull();
    expect(companionIdOf(null)).toBeNull();
  });
});

describe('resolveAccountChatCompanion', () => {
  it('refuses an account with no chosen companion', () => {
    const result = resolveAccountChatCompanion({}, 'logis');
    expect(result).toMatchObject({ ok: false, code: 'no_companion', status: 409 });
  });

  it('accepts the stored active companion even when the browser sends nothing', () => {
    const account = { activeCompanion: { id: 'logis' }, discoveredCompanions: ['logis'] };
    expect(resolveAccountChatCompanion(account, undefined)).toEqual({ ok: true, companionId: 'logis' });
  });

  it('refuses a companion the account does not own, whatever the browser asks for', () => {
    const account = { activeCompanion: 'logis', discoveredCompanions: ['logis'] };
    const result = resolveAccountChatCompanion(account, 'nexus');
    expect(result).toMatchObject({ ok: false, status: 409, code: 'companion_mismatch' });
  });

  it('refuses any request for a locked companion the account never chose', () => {
    const account = { activeCompanion: 'logis', discoveredCompanions: ['logis'] };
    const result = resolveAccountChatCompanion(account, { id: 'harmoni' });
    expect(result).toMatchObject({ ok: false, status: 409, code: 'companion_mismatch' });
  });

  it('treats the companion you are walking with as owned', () => {
    const account = { activeCompanion: { id: 'nexus' }, discoveredCompanions: [] };
    expect(resolveAccountChatCompanion(account, null)).toEqual({ ok: true, companionId: 'nexus' });
  });

  it('never lets base Loob be the chat target', () => {
    const account = { activeCompanion: 'base-loob', discoveredCompanions: ['logis'] };
    const result = resolveAccountChatCompanion(account, 'base-loob');
    expect(result.ok).toBe(false);
  });
});

describe('resolveGuestChatCompanion', () => {
  it('requires a real roster companion', () => {
    expect(resolveGuestChatCompanion('harmoni')).toEqual({ ok: true, companionId: 'harmoni' });
    expect(resolveGuestChatCompanion('base-loob')).toMatchObject({ ok: false, code: 'companion_required' });
    expect(resolveGuestChatCompanion(null)).toMatchObject({ ok: false, code: 'companion_required' });
  });
});

describe('decideCompanionUpdate', () => {
  it('allows the first bond only with a starter', () => {
    const wild = decideCompanionUpdate(null, { activeCompanionId: 'nexus', discoveredCompanions: [] });
    expect(wild).toMatchObject({ ok: false, code: 'starter_required', status: 400 });

    const starter = decideCompanionUpdate(null, { activeCompanionId: 'logis', discoveredCompanions: [] });
    expect(starter).toEqual({
      ok: true,
      activeCompanionId: 'logis',
      discoveredCompanions: ['logis'],
      hasChosenCompanion: true,
    });
  });

  it('allows switching to an already unlocked companion and keeps the circle', () => {
    const account = {
      activeCompanion: { id: 'logis' },
      discoveredCompanions: ['logis', 'ash'],
      hasChosenCompanion: true,
    };
    const decision = decideCompanionUpdate(account, {
      activeCompanionId: { id: 'ash' },
      discoveredCompanions: ['logis', 'ash'],
    });
    expect(decision).toMatchObject({ ok: true, activeCompanionId: 'ash', hasChosenCompanion: true });
  });

  it('accepts switching when the same request unlocks the new companion and keeps older ones', () => {
    const account = { activeCompanion: 'logis', discoveredCompanions: ['logis', 'ash'], hasChosenCompanion: true };
    const decision = decideCompanionUpdate(account, {
      activeCompanionId: 'nexus',
      discoveredCompanions: ['logis', 'nexus'],
    });
    expect(decision.ok).toBe(true);
    if (decision.ok) {
      expect(decision.activeCompanionId).toBe('nexus');
      expect(decision.discoveredCompanions.sort()).toEqual(['ash', 'logis', 'nexus']);
    }
  });

  it('lets a guest carry-over keep a non-starter companion once its unlocks are sent', () => {
    const fresh = { activeCompanion: null, discoveredCompanions: [], hasChosenCompanion: false };
    const decision = decideCompanionUpdate(fresh, {
      activeCompanionId: 'scout',
      discoveredCompanions: ['logis', 'scout'],
    });
    expect(decision).toMatchObject({ ok: true, activeCompanionId: 'scout', hasChosenCompanion: true });
  });

  it('never drops companions the account already owns', () => {
    const account = { activeCompanion: 'logis', discoveredCompanions: ['logis', 'ash', 'scout'], hasChosenCompanion: true };
    const decision = decideCompanionUpdate(account, {
      activeCompanionId: 'logis',
      discoveredCompanions: ['logis'],
    });
    expect(decision.ok).toBe(true);
    if (decision.ok) {
      expect(decision.discoveredCompanions.sort()).toEqual(['ash', 'logis', 'scout']);
    }
  });

  it('accepts a Map unlock without changing the active companion', () => {
    const account = { activeCompanion: 'logis', discoveredCompanions: ['logis'], hasChosenCompanion: true };
    const decision = decideCompanionUpdate(account, {
      activeCompanionId: 'logis',
      discoveredCompanions: ['logis', 'civis'],
    });
    expect(decision.ok).toBe(true);
    if (decision.ok) expect(decision.discoveredCompanions).toContain('civis');
  });

  it('rejects base Loob', () => {
    const decision = decideCompanionUpdate(
      { activeCompanion: 'logis', hasChosenCompanion: true },
      { activeCompanionId: 'base-loob', discoveredCompanions: [] },
    );
    expect(decision).toMatchObject({ ok: false, code: 'invalid_companion', status: 400 });
  });
});

describe('unlockedCompanionIds', () => {
  it('lists circle companions plus the active one and ignores base Loob', () => {
    expect(
      unlockedCompanionIds({
        activeCompanion: { id: 'ash' },
        discoveredCompanions: ['logis', 'base-loob', { id: 'scout' }],
      }).sort(),
    ).toEqual(['ash', 'logis', 'scout']);
  });
});
