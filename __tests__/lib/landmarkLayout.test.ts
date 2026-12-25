import {
  LANDMARK_ARROW_FIT,
  LANDMARK_EDGE_PAD,
  fitLandmark,
  landmarkArrowLeft,
  landmarkHalfSize,
  isOutsideViewport,
  overlapsAvatar,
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
