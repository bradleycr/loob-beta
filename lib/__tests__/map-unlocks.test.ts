import {
  UNLOCK_STORAGE_KEY,
  addLocalUnlock,
  readLocalUnlocks,
  sanitizeUnlockIds,
  writeLocalUnlocks,
} from '@/lib/map/unlocks';

describe('Loobricate unlocks stored on the device (guests)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sanitises ids: trims, drops junk and duplicates', () => {
    expect(sanitizeUnlockIds([' loob-1 ', 'loob-1', '', null, 5, 'x'.repeat(121), 'loob-2'])).toEqual([
      'loob-1',
      'loob-2',
    ]);
    expect(sanitizeUnlockIds('not-an-array')).toEqual([]);
    expect(sanitizeUnlockIds(undefined)).toEqual([]);
  });

  it('adds an unlock and reads it back after a reload', () => {
    expect(readLocalUnlocks()).toEqual([]);
    addLocalUnlock('loob-1');
    addLocalUnlock('loob-2');
    addLocalUnlock('loob-1');
    expect(readLocalUnlocks()).toEqual(['loob-1', 'loob-2']);
    // A fresh read straight from storage simulates a reload.
    expect(JSON.parse(window.localStorage.getItem(UNLOCK_STORAGE_KEY) || '[]')).toEqual([
      'loob-1',
      'loob-2',
    ]);
  });

  it('writes the sanitised list', () => {
    expect(writeLocalUnlocks(['loob-3', 'loob-3', '  '])).toEqual(['loob-3']);
    expect(readLocalUnlocks()).toEqual(['loob-3']);
  });

  it('recovers from corrupted storage', () => {
    window.localStorage.setItem(UNLOCK_STORAGE_KEY, '{not json');
    expect(readLocalUnlocks()).toEqual([]);
    window.localStorage.setItem(UNLOCK_STORAGE_KEY, '{"unlocked":["loob-1"]}');
    expect(readLocalUnlocks()).toEqual([]);
  });

  it('keeps going when storage is unavailable', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(writeLocalUnlocks(['loob-9'])).toEqual(['loob-9']);
    expect(addLocalUnlock('loob-10')).toContain('loob-10');
  });
});
