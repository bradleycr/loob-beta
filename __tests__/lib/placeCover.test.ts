import { buildPlaceCoverSvg, placeCoverDataUri, placeCoverType } from "../../lib/placeCover";

describe('place cover', () => {
  it('maps known place types and falls back to community', () => {
    expect(placeCoverType('venue')).toBe('venue');
    expect(placeCoverType('GEAR')).toBe('gear');
    expect(placeCoverType('talent')).toBe('talent');
    expect(placeCoverType('community')).toBe('community');
    expect(placeCoverType(undefined)).toBe('community');
    expect(placeCoverType('a boat')).toBe('community');
  });

  it('draws a different scene per type', () => {
    const venue = buildPlaceCoverSvg({ name: 'Walk3 Cafe', type: 'venue' });
    const gear = buildPlaceCoverSvg({ name: 'Walk3 Cafe', type: 'gear' });
    const talent = buildPlaceCoverSvg({ name: 'Walk3 Cafe', type: 'talent' });
    const community = buildPlaceCoverSvg({ name: 'Walk3 Cafe', type: 'community' });
    expect(venue).toContain('VENUE');
    expect(gear).toContain('GEAR');
    expect(talent).toContain('TALENT');
    expect(community).toContain('COMMUNITY');
    expect(new Set([venue, gear, talent, community]).size).toBe(4);
  });

  it('is a plain 1200x800 svg with no photo in it', () => {
    const svg = buildPlaceCoverSvg({ name: 'Futura House', type: 'venue' });
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg).toContain('width="1200"');
    expect(svg).toContain('height="800"');
    expect(svg).not.toMatch(/<image|href=|url\(http/i);
  });

  it('is deterministic for the same place', () => {
    const a = buildPlaceCoverSvg({ name: 'Futura House', type: 'community' });
    const b = buildPlaceCoverSvg({ name: 'Futura House', type: 'community' });
    expect(a).toBe(b);
    const c = buildPlaceCoverSvg({ name: 'Koma Back Room', type: 'community' });
    expect(c).not.toBe(a);
  });

  it('escapes names used in the label and returns a usable data uri', () => {
    const uri = placeCoverDataUri({ name: 'A & B "House"', type: 'venue' });
    expect(uri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(decodeURIComponent(uri.split(',')[1])).toContain('VENUE');
    expect(buildPlaceCoverSvg({ name: '<script>', type: 'gear' })).not.toContain('<script>');
  });
});
