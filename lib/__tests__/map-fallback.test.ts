import { fallbackMapCentre, validPoint } from '../mapFallback';

describe('fallbackMapCentre', () => {
  it('takes the first place with usable coordinates', () => {
    expect(
      fallbackMapCentre([
        { longitude: 13.4222515, latitude: 52.4961587 },
        { longitude: 13.4462696, latitude: 52.4940361 },
      ])
    ).toEqual({ lng: 13.4222515, lat: 52.4961587 });
  });

  it('skips unplaced and broken rows instead of parking the camera on nothing', () => {
    expect(
      fallbackMapCentre([
        {},
        { longitude: null, latitude: null },
        { longitude: '', latitude: '' },
        { longitude: 'north', latitude: 52 },
        { longitude: Number.NaN, latitude: Number.NaN },
        { longitude: 240, latitude: 52 },
        { longitude: 13.4462696, latitude: 52.4940361 },
      ])
    ).toEqual({ lng: 13.4462696, lat: 52.4940361 });
  });

  it('accepts coordinates stored as strings', () => {
    expect(validPoint('13.4222515', '52.4961587')).toEqual({
      lng: 13.4222515,
      lat: 52.4961587,
    });
  });

  it('rejects out-of-range coordinates', () => {
    expect(validPoint(181, 52)).toBeNull();
    expect(validPoint(13, -91)).toBeNull();
    expect(validPoint(13, 91)).toBeNull();
    expect(validPoint(null, 52)).toBeNull();
  });

  it('returns null when nothing is placed', () => {
    expect(fallbackMapCentre([])).toBeNull();
    expect(fallbackMapCentre([{ longitude: 13, latitude: undefined }])).toBeNull();
  });
});
