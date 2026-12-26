import { clampSpawnPill } from "../../lib/map/spawnPlate";

const MAP = { width: 375, height: 565 };
const ZOOM = { x: 319, y: 267, w: 56, h: 144 };
const PILL = { w: 108, h: 25 };

describe("clampSpawnPill", () => {
  it("leaves a pill in the middle of the map alone", () => {
    expect(clampSpawnPill({ x: 130, y: 200, ...PILL }, { ...MAP, zoom: ZOOM })).toBe(0);
  });

  it("pulls a pill back inside the right edge", () => {
    // Centred on a pin at x = 340: the pill runs to 394, past the 375 map.
    const dx = clampSpawnPill({ x: 286, y: 200, ...PILL }, { ...MAP, zoom: ZOOM });
    expect(286 + dx).toBe(375 - 6 - 108);
    expect(dx).toBeLessThan(0);
  });

  it("pulls a pill back inside the left edge", () => {
    const dx = clampSpawnPill({ x: -40, y: 200, ...PILL }, { ...MAP, zoom: ZOOM });
    expect(-40 + dx).toBe(6);
  });

  it("slides a pill to the left of the zoom stack when it would sit under it", () => {
    // A pin at x = 330, y = 360: the pill's rows cross the zoom stack.
    const pill = { x: 276, y: 330, ...PILL };
    const dx = clampSpawnPill(pill, { ...MAP, zoom: ZOOM });
    expect(pill.x + dx + pill.w).toBe(ZOOM.x - 8);
    expect(pill.x + dx).toBeGreaterThanOrEqual(6);
  });

  it("does not move a pill that only shares the zoom's columns, not its rows", () => {
    // Same x as the stack, but far above it.
    const pill = { x: 276, y: 100, ...PILL };
    const dx = clampSpawnPill(pill, { ...MAP, zoom: ZOOM });
    // Only the right-edge rule applies.
    expect(pill.x + dx + pill.w).toBe(375 - 6);
  });

  it("ignores the zoom stack when it is not on screen", () => {
    const dx = clampSpawnPill({ x: 130, y: 330, ...PILL }, { ...MAP, zoom: null });
    expect(dx).toBe(0);
  });

  it("keeps the pill on the map when the stack covers the right end of the row", () => {
    // Stack stretches from x = 100: sliding the pill left of it would carry it
    // off the map, so the map edge wins and the pill stays visible.
    const dx = clampSpawnPill({ x: 200, y: 330, ...PILL }, { ...MAP, zoom: { x: 100, y: 300, w: 275, h: 144 } });
    expect(200 + dx).toBeGreaterThanOrEqual(6);
    expect(200 + dx + PILL.w).toBeLessThanOrEqual(375 - 6);
  });
});
