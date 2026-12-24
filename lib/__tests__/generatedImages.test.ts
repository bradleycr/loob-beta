import {
  buildLoobricateProfileSvg,
  buildResourceCoverSvg,
  cleanPhotos,
  ensureLoobricateProfileFields,
  generateLoobricateProfileImage,
  generateResourceCoverImage,
  isPersistableImageUrl,
  resolveResourcePhotos,
  svgDataUri,
} from '../generatedImages';

describe('generated Loob illustrations', () => {
  it('builds a deterministic Loobricate avatar with initials and escapes XML', () => {
    const a = buildLoobricateProfileSvg({ name: 'Kreuzberg <Makers> & Co', type: 'community' });
    const b = buildLoobricateProfileSvg({ name: 'Kreuzberg <Makers> & Co', type: 'community' });
    expect(a).toBe(b);
    expect(a).toContain('>KM<');
    expect(a).not.toContain('<Makers>');
    expect(a).toContain('COMMUNITY');
    expect(a).toMatch(/^<svg[^>]+viewBox="0 0 512 512"/);
  });

  it('builds a Loobrary cover with the kind label, title and tags', () => {
    const svg = buildResourceCoverSvg({
      title: 'PA sound system & amps',
      kind: 'item',
      tags: ['sound', 'party'],
    });
    expect(svg).toContain('GEAR · LOOBRARY');
    expect(svg).toContain('PA sound system');
    expect(svg).toContain('&amp; amps');
    expect(svg).toContain('#sound');
    expect(svg).toMatch(/^<svg[^>]+viewBox="0 0 1200 800"/);
  });

  it('recognizes persistable image URLs and rejects blob/blank values', () => {
    expect(isPersistableImageUrl('https://gateway.pinata.cloud/ipfs/bafy')).toBe(true);
    expect(isPersistableImageUrl('data:image/svg+xml;base64,abc')).toBe(true);
    expect(isPersistableImageUrl('/api/uploads/loob-images/x.svg')).toBe(true);
    expect(isPersistableImageUrl('blob:https://loob.vercel.app/123')).toBe(false);
    expect(isPersistableImageUrl('')).toBe(false);
    expect(isPersistableImageUrl(null)).toBe(false);
  });

  it('keeps uploaded photos (max 5) and generates when none are valid', async () => {
    const uploaded = [
      'https://cdn.example/1.jpg',
      'https://cdn.example/2.jpg',
      'https://cdn.example/3.jpg',
      'https://cdn.example/4.jpg',
      'https://cdn.example/5.jpg',
      'https://cdn.example/6.jpg',
    ];
    const kept = await resolveResourcePhotos(uploaded, { title: 'Cargo trailer', kind: 'item' });
    expect(kept).toEqual(uploaded.slice(0, 5));

    const generated = await resolveResourcePhotos(
      ['blob:https://loob.vercel.app/temp'],
      { title: 'Cargo trailer', kind: 'item' }
    );
    expect(generated).toHaveLength(1);
    expect(generated[0]).toMatch(/^data:image\/svg\+xml;base64,/);
  });

  it('generates profile images when missing and preserves uploaded ones', async () => {
    const generated = await ensureLoobricateProfileFields('', '', {
      name: 'Sourdough Collective',
      type: 'community',
    });
    expect(generated.generated).toBe(true);
    expect(generated.profilePhoto).toMatch(/^data:image\/svg\+xml;base64,/);

    const existing = await ensureLoobricateProfileFields(
      'https://cdn.example/avatar.png',
      'entry-photos/avatar.png',
      { name: 'Sourdough Collective' }
    );
    expect(existing.generated).toBe(false);
    expect(existing.profilePhoto).toBe('https://cdn.example/avatar.png');
    expect(existing.profilePhotoPath).toBe('entry-photos/avatar.png');
  });

  it('produces data-URI fallbacks and cleans duplicate photos', async () => {
    const profile = await generateLoobricateProfileImage({ name: 'Loob', type: 'venue' });
    expect(profile.provider).toBe('inline');
    expect(profile.url).toBe(svgDataUri(buildLoobricateProfileSvg({ name: 'Loob', type: 'venue' })));

    const cover = await generateResourceCoverImage({ title: 'Rooftop terrace', kind: 'space' });
    expect(cover.provider).toBe('inline');

    expect(cleanPhotos(['https://a/1.jpg', 'https://a/1.jpg', 'blob:x', 'https://a/2.jpg'])).toEqual([
      'https://a/1.jpg',
      'https://a/2.jpg',
    ]);
  });
});
