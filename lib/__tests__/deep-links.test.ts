import { hrefForTarget, LOOB_OPEN_EVENT, parseLoobHref } from '../deepLinks';

describe('parseLoobHref', () => {
  it('reads the three link shapes companions write', () => {
    expect(parseLoobHref('/?view=LoobricateProfile&loobricate=loob_koma')).toEqual({ kind: 'loobricate', id: 'loob_koma' });
    expect(parseLoobHref('/?view=Loobrary&resource=res_hall')).toEqual({ kind: 'resource', id: 'res_hall' });
    expect(parseLoobHref('/?view=Map&place=loob_koma')).toEqual({ kind: 'map', id: 'loob_koma' });
  });

  it('reads the map address for a chosen place, /map?place=ID', () => {
    expect(parseLoobHref('/map?place=loob_koma')).toEqual({ kind: 'map', id: 'loob_koma' });
    expect(parseLoobHref('/map?place=loob%20koma&utm=x')).toEqual({ kind: 'map', id: 'loob koma' });
    expect(parseLoobHref('/map')).toBeNull();
    expect(parseLoobHref('/map?place=')).toBeNull();
    expect(hrefForTarget({ kind: 'map', id: 'loob_koma' })).toBe('/map?place=loob_koma');
  });

  it('reads a place link at its own address, /place/ID', () => {
    expect(parseLoobHref('/place/loob_koma')).toEqual({ kind: 'loobricate', id: 'loob_koma' });
    expect(parseLoobHref('/place/loob%20koma?utm=x')).toEqual({ kind: 'loobricate', id: 'loob koma' });
    expect(hrefForTarget({ kind: 'loobricate', id: 'loob_koma' })).toBe('/place/loob_koma');
    expect(parseLoobHref('/place/')).toBeNull();
    expect(parseLoobHref('/places/loob_koma')).toBeNull();
  });

  it('decodes encoded ids and ignores extra parameters', () => {
    expect(parseLoobHref('/?view=Loobrary&resource=res_hall&utm=x')).toEqual({ kind: 'resource', id: 'res_hall' });
    expect(parseLoobHref('/?view=LoobricateProfile&loobricate=loob%20koma')).toEqual({ kind: 'loobricate', id: 'loob koma' });
  });

  it('leaves external links, other paths and incomplete links alone', () => {
    expect(parseLoobHref('https://evil.example/?view=Map&place=loob_koma')).toBeNull();
    expect(parseLoobHref('//evil.example/?view=Map&place=x')).toBeNull();
    expect(parseLoobHref('/?view=Map')).toBeNull();
    expect(parseLoobHref('/?view=Loobrary')).toBeNull();
    expect(parseLoobHref('/admin?view=Map&place=x')).toBeNull();
    expect(parseLoobHref('/?view=Chat&place=x')).toBeNull();
    expect(parseLoobHref(undefined)).toBeNull();
    expect(parseLoobHref('')).toBeNull();
  });

  it('round-trips through hrefForTarget', () => {
    for (const target of [
      { kind: 'loobricate' as const, id: 'loob_koma' },
      { kind: 'resource' as const, id: 'res_hall' },
      { kind: 'map' as const, id: 'loob_koma' },
    ]) {
      expect(parseLoobHref(hrefForTarget(target))).toEqual(target);
    }
    expect(LOOB_OPEN_EVENT).toBe('loob:open-link');
  });
});
