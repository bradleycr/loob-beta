import { offsetLandmarkRings, polygonContainsPoint } from "../../lib/map/landmarkFootprints";

const LAT = 52.496;
const LNG = 13.422;
const M_PER_LAT = 110540;
const M_PER_LNG = 111320 * Math.cos((LAT * Math.PI) / 180);

function rect(cx: number, cy: number, halfWidthM: number, halfHeightM: number, clockwise = false): number[][] {
  const dx = halfWidthM / M_PER_LNG;
  const dy = halfHeightM / M_PER_LAT;
  const ring: number[][] = [
    [cx - dx, cy - dy],
    [cx + dx, cy - dy],
    [cx + dx, cy + dy],
    [cx - dx, cy + dy],
    [cx - dx, cy - dy],
  ];
  return clockwise ? ring.reverse() : ring;
}

describe("landmark footprint shells", () => {
  it("grows a CCW outer ring by the requested metres on every side", () => {
    const outer = rect(LNG, LAT, 10, 10);
    const [grown] = offsetLandmarkRings([outer], 0.45);
    expect(grown).toHaveLength(5);
    expect(grown[0]).toEqual(grown[grown.length - 1]);
    const minLng = Math.min(...grown.map((p) => p[0]));
    const maxLng = Math.max(...grown.map((p) => p[0]));
    const minLat = Math.min(...grown.map((p) => p[1]));
    const maxLat = Math.max(...grown.map((p) => p[1]));
    expect((minLng - (LNG - 10 / M_PER_LNG)) * M_PER_LNG).toBeCloseTo(-0.45, 3);
    expect((maxLng - (LNG + 10 / M_PER_LNG)) * M_PER_LNG).toBeCloseTo(0.45, 3);
    expect((minLat - (LAT - 10 / M_PER_LAT)) * M_PER_LAT).toBeCloseTo(-0.45, 3);
    expect((maxLat - (LAT + 10 / M_PER_LAT)) * M_PER_LAT).toBeCloseTo(0.45, 3);
    // Original corners are still covered by the shell.
    for (const corner of outer.slice(0, -1)) {
      expect(polygonContainsPoint(corner as [number, number], [grown])).toBe(true);
    }
  });

  it("grows outward regardless of the ring winding MapLibre hands us", () => {
    const ccw = offsetLandmarkRings([rect(LNG, LAT, 10, 10)], 0.45)[0];
    const cw = offsetLandmarkRings([rect(LNG, LAT, 10, 10, true)], 0.45)[0];
    expect(Math.min(...cw.map((p) => p[0]))).toBeCloseTo(Math.min(...ccw.map((p) => p[0])), 9);
    expect(Math.max(...cw.map((p) => p[1]))).toBeCloseTo(Math.max(...ccw.map((p) => p[1])), 9);
  });

  it("shrinks a courtyard hole so the landmark shell covers the basemap's inner walls", () => {
    const outer = rect(LNG, LAT, 20, 20);
    const hole = rect(LNG, LAT, 5, 5, true);
    const [grownOuter, shrunkHole] = offsetLandmarkRings([outer, hole], 0.45);
    const holeWidth =
      (Math.max(...shrunkHole.map((p) => p[0])) - Math.min(...shrunkHole.map((p) => p[0]))) * M_PER_LNG;
    expect(holeWidth).toBeCloseTo(10 - 0.9, 2);
    const outerWidth =
      (Math.max(...grownOuter.map((p) => p[0])) - Math.min(...grownOuter.map((p) => p[0]))) * M_PER_LNG;
    expect(outerWidth).toBeCloseTo(40 + 0.9, 2);
  });

  it("leaves a footprint untouched for a zero offset", () => {
    const outer = rect(LNG, LAT, 10, 10);
    expect(offsetLandmarkRings([outer], 0)[0]).toEqual(outer);
  });
});
