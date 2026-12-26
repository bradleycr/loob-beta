import {
  VIEW_ALIASES,
  VIEW_PATHS,
  loobraryTabFromSearch,
  pathOpensView,
  placeIdFromPath,
  urlForLoobraryTab,
  urlForMapPlace,
  urlForPlace,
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
    expect(urlForView('LoobricateProfile', { id: 'abc' })).toBe('/place/abc');
    expect(urlForView('LoobricateProfile', { _id: 'def' })).toBe('/place/def');
    expect(urlForView('LoobricateProfile', { id: 'a b' })).toBe('/place/a%20b');
    expect(urlForView('LoobricateProfile', null)).toBe('/');

    // The map address for a chosen place survives reload and sharing.
    expect(urlForMapPlace('loob_koma')).toBe('/map?place=loob_koma');
    expect(urlForMapPlace('a b')).toBe('/map?place=a%20b');
    expect(viewFromPath('/map')).toBe('Map');
  });

  it('gives a place its own address, /place/ID', () => {
    expect(urlForPlace('loob_koma')).toBe('/place/loob_koma');
    expect(urlForPlace('a b')).toBe('/place/a%20b');
    expect(placeIdFromPath('/place/loob_koma')).toBe('loob_koma');
    expect(placeIdFromPath('/place/loob_koma/')).toBe('loob_koma');
    expect(placeIdFromPath('/place/a%20b')).toBe('a b');
    expect(placeIdFromPath('/place/')).toBeNull();
    expect(placeIdFromPath('/places/loob_koma')).toBeNull();
    expect(placeIdFromPath('/')).toBeNull();
    // /place/ID is the place page's address and opens the place view, not the Map.
    expect(pathOpensView('/place/loob_koma', 'LoobricateProfile')).toBe(true);
    expect(pathOpensView('/place/loob_koma', 'Map')).toBe(false);
    expect(pathOpensView('/', 'LoobricateProfile')).toBe(false);
  });

  it('gives Spaces a linkable Loobrary address, /loobrary?tab=spaces', () => {
    expect(urlForLoobraryTab('spaces')).toBe('/loobrary?tab=spaces');
    // Browse is the bare /loobrary, the way it always was.
    expect(urlForLoobraryTab('browse')).toBe('/loobrary');
    expect(loobraryTabFromSearch('?tab=spaces')).toBe('spaces');
    expect(loobraryTabFromSearch('?tab=loans')).toBe('loans');
    expect(loobraryTabFromSearch('')).toBeNull();
    expect(loobraryTabFromSearch('?tab=nonsense')).toBeNull();
    // /loobrary?tab=spaces still opens the Loobrary:
    expect(pathOpensView('/loobrary', 'Loobrary')).toBe(true);
    expect(viewFromPath('/loobrary')).toBe('Loobrary');
  });
});
