import {
  VIEW_ALIASES,
  VIEW_PATHS,
  pathOpensView,
  urlForMapPlace,
  urlForView,
  viewFromPath,
} from '../viewPaths';

describe('view paths', () => {
  it('gives every main view its own address', () => {
    expect(VIEW_PATHS.Map).toBe('/');
    expect(VIEW_PATHS.Chat).toBe('/chat');
    expect(VIEW_PATHS.Profile).toBe('/profile');
    expect(VIEW_PATHS.Loobrary).toBe('/loobrary');
  });

  it('opens the Map from / and from /map', () => {
    expect(viewFromPath('/')).toBe('Map');
    expect(viewFromPath('/map')).toBe('Map');
  });

  it('still reads the other view paths', () => {
    expect(viewFromPath('/chat')).toBe('Chat');
    expect(viewFromPath('/profile')).toBe('Profile');
  });

  it('returns null for an unknown address', () => {
    expect(viewFromPath('/nope')).toBeNull();
    expect(viewFromPath('')).toBeNull();
  });

  it('keeps /map as an address that opens the Map', () => {
    expect(VIEW_ALIASES.Map).toContain('/map');
    expect(pathOpensView('/map', 'Map')).toBe(true);
    expect(pathOpensView('/', 'Map')).toBe(true);
    expect(pathOpensView('/chat', 'Map')).toBe(false);
    expect(pathOpensView('/map', 'Chat')).toBe(false);
  });

  it('writes the canonical address for each view', () => {
    expect(urlForView('Map')).toBe('/');
    expect(urlForView('Chat')).toBe('/chat');
    expect(urlForView('LoobricateProfile', { id: 'abc' })).toBe(
      '/?view=LoobricateProfile&loobricate=abc'
    );
    expect(urlForView('LoobricateProfile', null)).toBe('/');

    // The map address for a chosen place survives reload and sharing.
    expect(urlForMapPlace('loob_koma')).toBe('/map?place=loob_koma');
    expect(urlForMapPlace('a b')).toBe('/map?place=a%20b');
    expect(viewFromPath('/map')).toBe('Map');
  });
});
