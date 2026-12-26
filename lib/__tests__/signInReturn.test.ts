import { safeNextPath, nextPathOrHome, nextPathForPlace } from '../signInReturn';

describe('signInReturn — the return target after signing in', () => {
  it('accepts the checked in-app paths and place paths', () => {
    expect(safeNextPath('/')).toBe('/');
    expect(safeNextPath('/map')).toBe('/map');
    expect(safeNextPath('/loobrary')).toBe('/loobrary');
    expect(safeNextPath('/place/loob-place-futura-house')).toBe('/place/loob-place-futura-house');
    // query and hash are dropped, never carried
    expect(safeNextPath('/place/loob-place-futura-house?x=1#y')).toBe('/place/loob-place-futura-house');
  });

  it('never accepts an outside address as the return target', () => {
    const outside = [
      'https://evil.example/steal',
      'http://evil.example',
      '//evil.example/steal',
      '///evil.example/steal',
      'javascript:alert(1)',
      'data:text/html,<h1>x</h1>',
      'evil.example/steal',
      '/\\evil.example',
      '/place/..\\evil.example',
      '/place/http://evil.example',
      'https://loob.vercel.app.evil.example/',
      '  https://evil.example ',
      '/place/a b',
      '/place/\u0000x',
      '',
      null,
      undefined,
    ];
    for (const candidate of outside) {
      expect(safeNextPath(candidate as any)).toBeNull();
      expect(nextPathOrHome(candidate as any)).toBe('/');
    }
  });

  it('refuses paths that are not on the allow list', () => {
    expect(safeNextPath('/admin')).toBeNull();
    expect(safeNextPath('/place')).toBeNull();
    expect(safeNextPath('/place/a/b')).toBeNull();
    expect(safeNextPath('/map/extra')).toBeNull();
    // a query or hash is dropped, never carried to the next page
    expect(safeNextPath('/map?next=https://evil.example')).toBe('/map');
  });

  it('builds the place path for a place id', () => {
    expect(nextPathForPlace('loob-place-futura-house')).toBe('/place/loob-place-futura-house');
    expect(nextPathForPlace('')).toBeNull();
  });
});
