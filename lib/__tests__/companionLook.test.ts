import {
  DEFAULT_COMPANION_LOOK,
  lookForCompanion,
  normalizeCompanionLook,
  normalizeCompanionLooks,
} from '../companionLook';

describe('companion look', () => {
  it('falls back to the natural look for unknown ids', () => {
    expect(normalizeCompanionLook({ color: 'neon', hat: 'sombrero', injected: true })).toEqual(
      DEFAULT_COMPANION_LOOK
    );
  });

  it('keeps known colour and hat ids', () => {
    expect(normalizeCompanionLook({ color: 'ember', hat: 'party' })).toEqual({
      color: 'ember',
      hat: 'party',
    });
  });

  it('drops unsafe companion keys and fills missing looks', () => {
    const looks = normalizeCompanionLooks({
      ash: { color: 'gold', hat: 'crown' },
      ['x'.repeat(50)]: { color: 'tide', hat: 'bow' },
    });
    expect(looks.ash).toEqual({ color: 'gold', hat: 'crown' });
    expect(Object.keys(looks)).toEqual(['ash']);
    expect(lookForCompanion(looks, 'scout')).toEqual(DEFAULT_COMPANION_LOOK);
  });
});
