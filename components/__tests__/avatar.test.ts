import {
  AVATAR_ACCESSORIES,
  AVATAR_BOTTOM_COLORS,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_SKIN_TONES,
  AVATAR_TOP_COLORS,
  DEFAULT_AVATAR,
  avatarFigureMarkup,
  avatarPalette,
  normalizeAvatar,
  randomAvatar,
} from '@/lib/avatar';

describe('avatar model', () => {
  it('falls back to the default for missing or malformed input', () => {
    expect(normalizeAvatar(undefined)).toEqual(DEFAULT_AVATAR);
    expect(normalizeAvatar(null)).toEqual(DEFAULT_AVATAR);
    expect(normalizeAvatar('not-an-object')).toEqual(DEFAULT_AVATAR);
    expect(normalizeAvatar({ skin: 'neon-green', hair: 42 })).toEqual(DEFAULT_AVATAR);
  });

  it('keeps valid option ids and drops unknown ones', () => {
    const picked = {
      skin: AVATAR_SKIN_TONES[3].id,
      hair: AVATAR_HAIR_STYLES[1].id,
      hairColor: AVATAR_HAIR_COLORS[2].id,
      top: AVATAR_TOP_COLORS[1].id,
      bottom: AVATAR_BOTTOM_COLORS[2].id,
      accessory: AVATAR_ACCESSORIES[1].id,
    };
    expect(normalizeAvatar(picked)).toEqual(picked);
    const mixed = normalizeAvatar({ ...picked, skin: 'bogus', accessory: 'jetpack' });
    expect(mixed.skin).toBe(DEFAULT_AVATAR.skin);
    expect(mixed.hair).toBe(picked.hair);
    expect(mixed.accessory).toBe(DEFAULT_AVATAR.accessory);
  });

  it('randomAvatar always produces a render-safe config', () => {
    let seed = 0.42;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280 / 233280;
      return seed;
    };
    for (let i = 0; i < 25; i++) {
      const a = randomAvatar(rand);
      expect(normalizeAvatar(a)).toEqual(a);
    }
  });

  it('renders an inline SVG figure with accessible labels', () => {
    const html = avatarFigureMarkup(DEFAULT_AVATAR, 'Your avatar');
    expect(html).toContain('<svg');
    expect(html).toContain('viewBox="0 0 120 168"');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Your avatar"');
    expect(html).not.toContain('aria-hidden="true"');

    const decorative = avatarFigureMarkup(DEFAULT_AVATAR);
    expect(decorative).toContain('aria-hidden="true"');
    expect(decorative).not.toContain('role="img"');
  });

  it('escapes labels and paints from the resolved palette', () => {
    const palette = avatarPalette(DEFAULT_AVATAR);
    const html = avatarFigureMarkup(DEFAULT_AVATAR, '"><script>alert(1)</script>');
    expect(html).not.toContain('<script>');
    expect(html).toContain(palette.skin);
    expect(html).toContain(palette.top);
  });

  it('embeds the DiceBear-designed head in the figure', () => {
    const html = avatarFigureMarkup(DEFAULT_AVATAR);
    // The cropped Avataaars head is nested inside the standing body SVG.
    expect(html).toContain('viewBox="96 8 88 184"');
    expect(html).toMatch(/<svg x="30" y="4" width="60" height="70"/);
    expect(html).toContain('preserveAspectRatio="none"');
  });

  it('renders every hair and accessory option through DiceBear', () => {
    for (const hair of AVATAR_HAIR_STYLES) {
      for (const accessory of AVATAR_ACCESSORIES) {
        const html = avatarFigureMarkup({ ...DEFAULT_AVATAR, hair: hair.id, accessory: accessory.id }, 'Test');
        expect(html).toContain('viewBox="0 0 120 168"');
        expect(html).toContain('viewBox="96 8 88 184"');
        expect(html).toContain('role="img"');
        expect(html).not.toContain('undefined');
      }
    }
  });
});
