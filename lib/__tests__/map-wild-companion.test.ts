import {
  WILD_COMPANION_CHANCE,
  resolveWildCompanionIds,
  setWildCompanionOverrideForTests,
  wildCompanionForDay,
  wildDayKey,
  wildHash,
} from '@/lib/map/wildCompanion';
import { WILD_COMPANIONS } from '@/lib/companions';

const WILD_IDS = WILD_COMPANIONS.map((c) => c.id);

describe('wild companions on the Map', () => {
  afterEach(() => setWildCompanionOverrideForTests(null));

  it('is stable for the same person on the same day', () => {
    for (let i = 0; i < 50; i++) {
      const person = `anon-${i}`;
      const day = `2026-12-${String((i % 28) + 1).padStart(2, '0')}`;
      expect(resolveWildCompanionIds(day, person)).toEqual(resolveWildCompanionIds(day, person));
    }
  });

  it('never shows more than one wild companion', () => {
    for (let i = 0; i < 500; i++) {
      const ids = resolveWildCompanionIds('2026-12-25', `guest-${i}`);
      expect(ids.length).toBeLessThanOrEqual(1);
      if (ids.length === 1) expect(WILD_IDS).toContain(ids[0]);
    }
  });

  it('is rare: about one day in five for a person, roughly half of nothing', () => {
    // A person's own year: count how many of 365 days have a wild companion.
    const days = Array.from({ length: 365 }, (_, d) => {
      const date = new Date(2027, 0, 1 + d);
      return wildDayKey(date);
    });
    let luckyDays = 0;
    for (const day of days) {
      if (wildCompanionForDay(day, 'anon-steady') !== null) luckyDays++;
    }
    const rate = luckyDays / days.length;
    // Expected 0.2; allow generous variance but stay far from "always" and "never".
    expect(rate).toBeGreaterThan(0.1);
    expect(rate).toBeLessThan(0.32);
    expect(luckyDays).toBeLessThan(days.length / 2);
  });

  it('across many people on one day, about one in five sees a companion', () => {
    let withOne = 0;
    const total = 2000;
    for (let i = 0; i < total; i++) {
      if (wildCompanionForDay('2026-12-25', `person-${i}`) !== null) withOne++;
    }
    const rate = withOne / total;
    expect(rate).toBeGreaterThan(0.15);
    expect(rate).toBeLessThan(0.25);
  });

  it('different days roll independently for the same person', () => {
    const seen = new Set<string | null>();
    for (let d = 1; d <= 28; d++) {
      seen.add(wildCompanionForDay(`2026-02-${String(d).padStart(2, '0')}`, 'anon-steady'));
    }
    expect(seen.has(null)).toBe(true);
    expect(seen.size).toBeGreaterThan(1);
  });

  it('gives nobody a companion when the person key is empty', () => {
    expect(resolveWildCompanionIds('2026-12-25', '')).toEqual([]);
  });

  it('tests can force the rare case on and off', () => {
    setWildCompanionOverrideForTests(['nexus']);
    expect(resolveWildCompanionIds('2026-12-25', 'quiet-person')).toEqual(['nexus']);
    setWildCompanionOverrideForTests([]);
    expect(resolveWildCompanionIds('2026-12-25', 'lucky-person')).toEqual([]);
  });

  it('the test seam ignores unknown ids and duplicates', () => {
    setWildCompanionOverrideForTests(['nope', 'scout', 'scout', 42 as any]);
    expect(resolveWildCompanionIds('2026-12-25', 'anyone')).toEqual(['scout']);
  });

  it('reads the browser test window hook in non-production builds only', () => {
    expect(WILD_COMPANION_CHANCE).toBe(5);
    expect((window as any).__loobWildCompanionOverride).toBeUndefined();
    (window as any).__loobWildCompanionOverride = ['civis'];
    try {
      expect(resolveWildCompanionIds('2026-12-25', 'anyone')).toEqual(['civis']);
      (window as any).__loobWildCompanionOverride = 'none';
      expect(resolveWildCompanionIds('2026-12-25', 'anyone')).toEqual([]);
    } finally {
      delete (window as any).__loobWildCompanionOverride;
    }
  });

  it('ignores both test overrides in a production build', () => {
    const original = process.env.NODE_ENV;
    (process.env as any).NODE_ENV = 'production';
    try {
      setWildCompanionOverrideForTests(['nexus']);
      (window as any).__loobWildCompanionOverride = ['scout'];
      expect(resolveWildCompanionIds('2026-12-25', 'anyone')).toEqual(
        wildCompanionForDay('2026-12-25', 'anyone') === null
          ? []
          : [wildCompanionForDay('2026-12-25', 'anyone')]
      );
      delete (window as any).__loobWildCompanionOverride;
    } finally {
      (process.env as any).NODE_ENV = original;
      setWildCompanionOverrideForTests(null);
    }
  });

  it('hashes names deterministically and uses a local date key', () => {
    expect(wildHash('abc')).toBe(wildHash('abc'));
    expect(wildHash('abc')).not.toBe(wildHash('abd'));
    expect(wildHash('abc')).toBeGreaterThanOrEqual(0);
    const key = wildDayKey(new Date(2026, 11, 5));
    expect(key).toBe('2026-12-05');
  });
});
