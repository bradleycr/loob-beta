import {
  LANDMARK_ARROW_FIT,
  LANDMARK_EDGE_PAD,
  fitLandmark,
  landmarkArrowLeft,
  landmarkHalfSize,
  isOutsideViewport,
  overlapsAvatar,
  boxesOverlap,
  findLandmarkSlot,
  LANDMARK_GAP,
  LANDMARK_PIN_HALF,
  type LandmarkBox,
} from "../../lib/map/landmarkLayout";

describe("landmark label bounds", () => {
  const base = { vw: 375, halfW: 95, halfH: 22, minY: 150, maxY: 600, rightLimit: 375 };

  it("keeps a centred label inside the viewport, pad included", () => {
    const f = fitLandmark(base);
    expect(f.lo).toBe(LANDMARK_EDGE_PAD + 95);
    expect(f.hi).toBe(375 - LANDMARK_EDGE_PAD - 95);
    expect(f.loY).toBe(150);
    expect(f.hiY).toBe(600);
    // Any label centred in [lo, hi] touches the screen at most at the pad.
    expect(f.lo - 95).toBe(LANDMARK_EDGE_PAD);
    expect(f.hi + 95).toBe(375 - LANDMARK_EDGE_PAD);
  });

  it("stops short of the zoom and compass control stack", () => {
    const f = fitLandmark({ ...base, rightLimit: 326 });
    expect(f.hi + 95).toBeLessThanOrEqual(326 - LANDMARK_EDGE_PAD);
    expect(f.ex).toBeLessThan(326);
  });

  it("never returns an inverted range on a screen narrower than the label", () => {
    const wide = landmarkHalfSize({ w: 400, h: 46 }, 320);
    // A label wider than the screen is treated as the screen width, so the
    // box is still a usable single point rather than negative bounds.
    expect(wide.halfW).toBe((320 - LANDMARK_EDGE_PAD * 2) / 2);
    const f = fitLandmark({
      vw: 320,
      halfW: wide.halfW,
      halfH: wide.halfH,
      minY: 150,
      maxY: 600,
      rightLimit: 320,
    });
    expect(f.hi).toBeGreaterThanOrEqual(f.lo);
    expect(f.loY).toBeLessThanOrEqual(f.hiY);
  });

  it("clamps the top of the range below the panel clearance", () => {
    // A short free strip: minY above maxY collapses onto maxY.
    const f = fitLandmark({ ...base, minY: 700, maxY: 600 });
    expect(f.loY).toBe(600);
    expect(f.hiY).toBe(600);
    expect(f.ey).toBe(600);
  });

  it("falls back to a conservative size until the label reports one", () => {
    const guess = landmarkHalfSize(undefined, 375);
    expect(guess.halfW).toBeGreaterThan(60);
    expect(guess.halfH).toBe(23);
  });

  it("uses the measured size when present", () => {
    expect(landmarkHalfSize({ w: 140, h: 44 }, 375)).toEqual({ halfW: 70, halfH: 22 });
  });
});

describe("landmarkArrowLeft", () => {
  it("puts the arrow left of the plate only for places to the left", () => {
    expect(landmarkArrowLeft(180)).toBe(true);
    expect(landmarkArrowLeft(-135)).toBe(true);
    expect(landmarkArrowLeft(-91)).toBe(true);
    expect(landmarkArrowLeft(90)).toBe(false);
    expect(landmarkArrowLeft(0)).toBe(false);
    expect(landmarkArrowLeft(-90)).toBe(false);
  });

  it("leaves room for the arrow at a clamped edge", () => {
    expect(LANDMARK_ARROW_FIT).toBeGreaterThanOrEqual(12);
  });
});

describe("isOutsideViewport", () => {
  const vw = 375;
  const vh = 780;

  it("keeps on-screen places inside, including the edges", () => {
    expect(isOutsideViewport(0, 0, vw, vh)).toBe(false);
    expect(isOutsideViewport(200, 400, vw, vh)).toBe(false);
    expect(isOutsideViewport(vw, vh, vw, vh)).toBe(false);
  });

  it("marks anything past an edge as outside", () => {
    expect(isOutsideViewport(-1, 400, vw, vh)).toBe(true);
    expect(isOutsideViewport(400, 400, vw, vh)).toBe(true);
    expect(isOutsideViewport(100, -30, vw, vh)).toBe(true);
    expect(isOutsideViewport(100, 900, vw, vh)).toBe(true);
  });

  it("treats wildly off-map projections as outside", () => {
    expect(isOutsideViewport(-3600, 1663, vw, vh)).toBe(true);
  });
});

describe("overlapsAvatar", () => {
  const avatar = { x: 187, y: 340 };
  // realistic 375 label: 150x44, 191x52 (half sizes)
  const halfW = 76;
  const halfH = 22;

  it("rejects a label that sits on the explorer and companion", () => {
    expect(overlapsAvatar(187, 340, halfW, halfH, avatar)).toBe(true);
    expect(overlapsAvatar(190, 300, halfW, halfH, avatar)).toBe(true);
  });

  it("allows a label clear above the avatar zone", () => {
    expect(overlapsAvatar(187, 200, halfW, halfH, avatar)).toBe(false);
  });

  it("allows a label clear below the avatar zone", () => {
    expect(overlapsAvatar(187, 404, halfW, halfH, avatar)).toBe(false);
  });

  it("allows a label well to the side even at avatar height", () => {
    expect(overlapsAvatar(20, 340, halfW, halfH, avatar)).toBe(false);
  });

  it("is false when there is no avatar (no location yet)", () => {
    expect(overlapsAvatar(187, 340, halfW, halfH, null)).toBe(false);
  });
});


describe("collision-free landmark placement", () => {
  // The 375 px map: labels ~150x44 (half 75x22), free strip below the header
  // and above the HUD.
  const strip = { loX: 81, hiX: 294, loY: 150, hiY: 600 };

  it("detects two label boxes on the same spot and keeps the gap clear", () => {
    const a: LandmarkBox = { x: 150, y: 300, halfW: 75, halfH: 22 };
    const b: LandmarkBox = { x: 170, y: 310, halfW: 75, halfH: 22 };
    expect(boxesOverlap(a, b)).toBe(true);
    // Just clear vertically: 22 + 22 + 8 = 52 px apart centres.
    expect(boxesOverlap(a, { ...b, x: 150, y: 300 + 50 })).toBe(true);
    expect(boxesOverlap(a, { ...b, x: 150, y: 300 + 22 + 22 + LANDMARK_GAP })).toBe(false);
    // Far to the side is clear even at the same height.
    expect(boxesOverlap(a, { ...b, x: 150 + 150 + LANDMARK_GAP, y: 300 })).toBe(false);
  });

  it("places the first label on its own spot", () => {
    const slot = findLandmarkSlot({
      x: 187, y: 330, ...strip, halfW: 75, halfH: 22, placed: [], avatar: null,
    });
    expect(slot).toEqual({ x: 187, y: 330 });
  });

  it("moves the next label so it never overlaps the first", () => {
    const first: LandmarkBox = { x: 187, y: 330, halfW: 75, halfH: 22 };
    const slot = findLandmarkSlot({
      x: 187, y: 332, ...strip, halfW: 75, halfH: 22, placed: [first], avatar: null,
    });
    expect(slot).not.toBeNull();
    expect(boxesOverlap({ ...slot!, halfW: 75, halfH: 22 }, first)).toBe(false);
    // ...and it stays inside the strip.
    expect(slot!.x).toBeGreaterThanOrEqual(strip.loX);
    expect(slot!.x).toBeLessThanOrEqual(strip.hiX);
    expect(slot!.y).toBeGreaterThanOrEqual(strip.loY);
    expect(slot!.y).toBeLessThanOrEqual(strip.hiY);
  });

  it("three places at one spot all get clear, distinct slots (pins-375-start case)", () => {
    const placed: LandmarkBox[] = [];
    for (const x of [123, 124, 125]) {
      const slot = findLandmarkSlot({
        x, y: 225, ...strip, halfW: 75, halfH: 22, placed, avatar: null,
      });
      expect(slot).not.toBeNull();
      const box: LandmarkBox = { ...slot!, halfW: 75, halfH: 22 };
      for (const p of placed) expect(boxesOverlap(box, p)).toBe(false);
      placed.push(box);
    }
    expect(placed).toHaveLength(3);
  });

  it("returns null when the free strip has no room left, instead of overlapping", () => {
    // Fill the strip with one box that spans it, then ask for another.
    const huge: LandmarkBox = { x: 187, y: 375, halfW: 300, halfH: 300 };
    const slot = findLandmarkSlot({
      x: 187, y: 375, ...strip, halfW: 75, halfH: 22, placed: [huge], avatar: null,
    });
    expect(slot).toBeNull();
  });

  it("keeps a label off the explorer and companion markers", () => {
    const avatar = { x: 187, y: 340 };
    const slot = findLandmarkSlot({
      x: 187, y: 330, ...strip, halfW: 75, halfH: 22, placed: [], avatar,
    });
    expect(slot).not.toBeNull();
    expect(overlapsAvatar(slot!.x, slot!.y, 75, 22, avatar)).toBe(false);
  });

  it("a pin-only marker is a 44 px target that still clears a readable label", () => {
    const label: LandmarkBox = { x: 187, y: 330, halfW: 75, halfH: 22 };
    const second = findLandmarkSlot({
      x: 187, y: 330, ...strip, halfW: LANDMARK_PIN_HALF, halfH: LANDMARK_PIN_HALF,
      placed: [label], avatar: { x: 187, y: 340 },
    });
    expect(LANDMARK_PIN_HALF * 2).toBe(44);
    expect(second).not.toBeNull();
    expect(
      boxesOverlap(
        { ...second!, halfW: LANDMARK_PIN_HALF, halfH: LANDMARK_PIN_HALF },
        label,
      ),
    ).toBe(false);
  });
});
