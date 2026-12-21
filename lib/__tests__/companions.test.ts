import {
  CREATURES,
  STARTER_COMPANION_IDS,
  STARTER_COMPANIONS,
  WILD_COMPANION_IDS,
  WILD_COMPANIONS,
  baseLoobCompanion,
  getCompanionById,
  isStarterCompanion,
  normalizeCompanionIds,
} from '../companions';

describe('companion roster concept', () => {
  it('keeps exactly three starters and three wild companions', () => {
    expect(Array.from(STARTER_COMPANION_IDS)).toEqual(['logis', 'harmoni', 'ash']);
    expect(Array.from(WILD_COMPANION_IDS)).toEqual(['nexus', 'scout', 'civis']);
    expect(STARTER_COMPANIONS).toHaveLength(3);
    expect(WILD_COMPANIONS).toHaveLength(3);
    expect(CREATURES).toHaveLength(6);
    expect(
      [...STARTER_COMPANION_IDS, ...WILD_COMPANION_IDS].sort()
    ).toEqual(CREATURES.map((c) => c.id).sort());
  });

  it('gives every creature a distinct unlock hint for the locked roster card', () => {
    const hints = CREATURES.map((c) => c.unlockHint);
    expect(hints.every((hint) => typeof hint === 'string' && hint.length > 0)).toBe(true);
    expect(new Set(hints).size).toBe(CREATURES.length);
  });

  it('recognises starter ids and ignores base Loob', () => {
    expect(isStarterCompanion('logis')).toBe(true);
    expect(isStarterCompanion('harmoni')).toBe(true);
    expect(isStarterCompanion('ash')).toBe(true);
    expect(isStarterCompanion('nexus')).toBe(false);
    expect(isStarterCompanion(baseLoobCompanion.id)).toBe(false);
    expect(isStarterCompanion(undefined)).toBe(false);
  });

  it('normalises stored ids and legacy companion objects without duplicates', () => {
    expect(normalizeCompanionIds(['ash', { id: 'logis' }, 'ash', 42, null])).toEqual([
      'ash',
      'logis',
    ]);
    expect(normalizeCompanionIds('ash')).toEqual([]);
  });

  it('resolves base Loob and wild companions by id', () => {
    expect(getCompanionById('base-loob')).toBe(baseLoobCompanion);
    expect(getCompanionById('nexus')?.name).toBe('Nexus');
    expect(getCompanionById('unknown')).toBeUndefined();
  });
});
