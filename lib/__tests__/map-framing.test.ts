import {
  frameForPoints,
  framePlaces,
  haversineM,
  placesToFrame,
  usablePoint,
  type Framing,
  type FramingPoint,
} from '../map/framing';

const FUTURA = { latitude: 52.4961587, longitude: 13.4222515 };
const FORESIGHT = { latitude: 52.4940361, longitude: 13.4462696 };

function worldX(lng: number) {
  return (lng + 180) / 360;
}

function worldY(lat: number) {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
}

/** Where a point lands on screen for a given framing. */
function screen(frame: Framing, point: FramingPoint, width: number, height: number) {
  const scale = 512 * 2 ** frame.zoom;
  return {
    x: width / 2 + (worldX(point.lng) - worldX(frame.lng)) * scale,
    y: height / 2 + (worldY(point.lat) - worldY(frame.lat)) * scale,
  };
}

describe('usablePoint', () => {
  it('accepts real coordinates, including numeric strings', () => {
    expect(usablePoint(13.4222515, 52.4961587)).toEqual({ lng: 13.4222515, lat: 52.4961587 });
    expect(usablePoint('13.42', '52.49')).toEqual({ lng: 13.42, lat: 52.49 });
  });

  it('rejects missing, out-of-range and null-island coordinates', () => {
    expect(usablePoint(null, 52.49)).toBeNull();
    expect(usablePoint(13.42, undefined)).toBeNull();
    expect(usablePoint(200, 52.49)).toBeNull();
    expect(usablePoint(13.42, 95)).toBeNull();
    expect(usablePoint(0, 0)).toBeNull();
  });
});

describe('placesToFrame', () => {
  it('keeps the places nearest the anchor and leaves distant ones out', () => {
    const places = [
      FUTURA,
      FORESIGHT,
      { latitude: 35.6762, longitude: 139.6503 },
    ];
    const chosen = placesToFrame(places, { lng: FUTURA.longitude, lat: FUTURA.latitude });
    expect(chosen).toEqual([FUTURA, FORESIGHT]);
  });

  it('keeps the saved order when there is no anchor', () => {
    expect(placesToFrame([FUTURA, FORESIGHT], null)).toEqual([FUTURA, FORESIGHT]);
  });

  it('caps the number of places it frames', () => {
    const many = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
      latitude: FUTURA.latitude + n * 0.001,
      longitude: FUTURA.longitude,
    }));
    expect(placesToFrame(many, null, { maxPlaces: 4 })).toHaveLength(4);
  });
});

describe('frameForPoints', () => {
  const viewport = { width: 375, height: 600 };
  const insets = { top: 200, right: 24, bottom: 260, left: 24 };
  const berlinPoints = [
    { lng: FUTURA.longitude, lat: FUTURA.latitude },
    { lng: FORESIGHT.longitude, lat: FORESIGHT.latitude },
  ];

  it('fits both Berlin places inside the part of the map the HUD leaves visible', () => {
    const frame = frameForPoints(berlinPoints, viewport, insets)!;
    expect(frame).not.toBeNull();
    for (const point of berlinPoints) {
      const at = screen(frame, point, viewport.width, viewport.height);
      expect(at.x).toBeGreaterThanOrEqual(insets.left - 1);
      expect(at.x).toBeLessThanOrEqual(viewport.width - insets.right + 1);
      expect(at.y).toBeGreaterThanOrEqual(insets.top - 1);
      expect(at.y).toBeLessThanOrEqual(viewport.height - insets.bottom + 1);
    }
  });

  it('keeps places in the thin strip a tall bottom panel leaves on a small phone', () => {
    const small = { width: 304, height: 504 };
    const thin = { top: 153, right: 20, bottom: 295, left: 20 };
    const frame = frameForPoints(berlinPoints, small, thin)!;
    for (const point of berlinPoints) {
      const at = screen(frame, point, small.width, small.height);
      expect(at.y).toBeGreaterThanOrEqual(thin.top - 1);
      expect(at.y).toBeLessThanOrEqual(small.height - thin.bottom + 1);
      expect(at.x).toBeGreaterThanOrEqual(thin.left - 1);
      expect(at.x).toBeLessThanOrEqual(small.width - thin.right + 1);
    }
  });

  it('shifts the camera up so places sit above the bottom panel', () => {
    const frame = frameForPoints(berlinPoints, viewport, insets)!;
    const mid = (worldY(FUTURA.latitude) + worldY(FORESIGHT.latitude)) / 2;
    // World y grows southwards, so a camera placed south of the places puts
    // them in the upper part of the map where the HUD is smallest.
    expect(worldY(frame.lat)).toBeGreaterThan(mid);
  });

  it('stays local instead of zooming out to the whole world', () => {
    const tokyo = { lng: 139.6503, lat: 35.6762 };
    const frame = frameForPoints(
      [{ lng: FUTURA.longitude, lat: FUTURA.latitude }, tokyo],
      viewport,
      insets,
      { min: 10.5, max: 15.6 }
    )!;
    expect(frame.zoom).toBe(10.5);
  });

  it('zones in on a single place', () => {
    const point = { lng: FUTURA.longitude, lat: FUTURA.latitude };
    const frame = frameForPoints([point], viewport, insets, { min: 10.5, max: 15.6 })!;
    expect(frame.zoom).toBe(15.6);
    // It lands in the middle of the visible box, not under the panel.
    const at = screen(frame, point, viewport.width, viewport.height);
    expect(at.x).toBeCloseTo(insets.left + (viewport.width - insets.left - insets.right) / 2, 1);
    expect(at.y).toBeCloseTo(insets.top + (viewport.height - insets.top - insets.bottom) / 2, 1);
  });

  it('returns null when there is nothing to frame', () => {
    expect(frameForPoints([], viewport, insets)).toBeNull();
  });
});

describe('framePlaces', () => {
  it('frames the saved places with no location at all', () => {
    const frame = framePlaces([FUTURA, FORESIGHT], {
      viewport: { width: 1280, height: 800 },
      insets: { top: 120, right: 40, bottom: 200, left: 40 },
    })!;
    expect(frame).not.toBeNull();
    expect(frame.zoom).toBeGreaterThan(11);
    expect(frame.zoom).toBeLessThan(16);
    const span = haversineM(FUTURA.latitude, FUTURA.longitude, FORESIGHT.latitude, FORESIGHT.longitude);
    expect(span).toBeGreaterThan(1000);
  });
});
