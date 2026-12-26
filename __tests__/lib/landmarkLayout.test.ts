import {
  LABEL_ARROW_FIT,
  LABEL_BADGE,
  boxesOverlap,
  isOutsideViewport,
  landmarkArrowLeft,
  landmarkBoxSize,
  landmarkPinOffset,
  placeLandmarks,
  type LandmarkCandidate,
  type LandmarkPlacement,
  type LandmarkRect,
  type LandmarkSpace,
} from "../../lib/map/landmarkLayout";

describe("landmark box sizes", () => {
  it("adds the badge and the gap to the plate", () => {
    // 102 px plate + gap + the 48 px building badge (LANDMARK_PIN_HALF 24).
    expect(landmarkBoxSize({ w: 102, h: 37 }, false)).toEqual({ w: 156, h: 48 });
  });

  it("leaves room for the direction arrow on a place outside the view", () => {
    const inside = landmarkBoxSize({ w: 102, h: 37 }, false);
    const outside = landmarkBoxSize({ w: 102, h: 37 }, true);
    expect(outside.w - inside.w).toBe(LABEL_ARROW_FIT);
  });

  it("never makes a box shorter than the badge", () => {
    expect(landmarkBoxSize({ w: 80, h: 20 }, false).h).toBe(LABEL_BADGE);
  });

  it("stacks the plate under the badge when asked", () => {
    const side = landmarkBoxSize({ w: 118, h: 32 }, false, "side");
    const below = landmarkBoxSize({ w: 118, h: 32 }, false, "below");
    expect(below.w).toBe(118);
    expect(below.h).toBeGreaterThan(side.h);
    expect(below.h).toBe(LABEL_BADGE + 4 + 32);
  });

  it("adds the arrow to the stack for a place outside the view", () => {
    const inside = landmarkBoxSize({ w: 118, h: 32 }, false, "below");
    const outside = landmarkBoxSize({ w: 118, h: 32 }, true, "below");
    expect(outside.h - inside.h).toBe(16);
    expect(outside.w).toBe(inside.w);
  });
});

describe("landmarkPinOffset", () => {
  it("keeps the badge at the left end of a right-hand plate", () => {
    const box = { w: 156, h: 48 };
    const half = box.w / 2 - LABEL_BADGE / 2;
    expect(landmarkPinOffset(box, "right")).toEqual({ dx: -half, dy: 0 });
    expect(landmarkPinOffset(box, "left")).toEqual({ dx: half, dy: 0 });
    expect(landmarkPinOffset(box, "below")).toEqual({ dx: 0, dy: 0 });
  });

  it("puts the badge at the top of a stacked box", () => {
    const box = landmarkBoxSize({ w: 118, h: 32 }, false, "below");
    expect(landmarkPinOffset(box, "below")).toEqual({ dx: 0, dy: -(box.h / 2 - LABEL_BADGE / 2) });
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

// Plate sizes as measured in the running app.
const FUTURA = { full: { w: 106, h: 37 }, short: { w: 88, h: 22 } };
const FORESIGHT = { full: { w: 132, h: 52 }, short: { w: 118, h: 32 } };

// The 375 x 660 phone: map box 375 x 565. Blockers measured from the DOM: top
// HUD strip, the explorer + companion cluster, the zoom stack, the credit line
// and the bottom sheet.
function space375(extra: LandmarkRect[] = []): LandmarkSpace {
  return {
    width: 375,
    height: 565,
    blockers: [
      { x: 16, y: 16, w: 155, h: 109 },
      { x: 165, y: 201, w: 107, h: 97 },
      { x: 319, y: 267, w: 46, h: 134 },
      { x: 9, y: 396, w: 189, h: 15 },
      { x: 8, y: 488, w: 359, h: 61 },
      ...extra,
    ],
  };
}

// The 320 x 540 phone: map box 320 x 445, from the same measurements. This is
// the tight one: two long names only both fit because one can hang under its
// pin in the strip left of the explorer.
const SPACE_320: LandmarkSpace = {
  width: 320,
  height: 445,
  blockers: [
    { x: 8, y: 8, w: 153, h: 98 },
    { x: 8, y: 380, w: 261, h: 58 },
    { x: 9, y: 276, w: 189, h: 16 },
    { x: 264, y: 175, w: 46, h: 134 },
    { x: 137, y: 140, w: 107, h: 98 },
  ],
};

const futuraAt = (x: number, y: number): LandmarkCandidate => ({
  id: "futura",
  x,
  y,
  outside: false,
  arrowDeg: 0,
  ...FUTURA,
});

const foresightEast = (x = 347, y = 287): LandmarkCandidate => ({
  id: "foresight",
  x,
  y,
  outside: true,
  arrowDeg: 90,
  ...FORESIGHT,
});

function badgeRect(p: LandmarkPlacement): LandmarkRect {
  const cx = p.x + p.pinDx;
  const cy = p.y + p.pinDy;
  const half = LABEL_BADGE / 2;
  return { x: cx - half, y: cy - half, w: LABEL_BADGE, h: LABEL_BADGE };
}

function expectClean(placed: LandmarkPlacement[], space: LandmarkSpace) {
  for (const p of placed) {
    if (p.hidden) continue;
    expect(p.box.x).toBeGreaterThanOrEqual(6);
    expect(p.box.y).toBeGreaterThanOrEqual(6);
    expect(p.box.x + p.box.w).toBeLessThanOrEqual(space.width - 6);
    expect(p.box.y + p.box.h).toBeLessThanOrEqual(space.height - 6);
    for (const b of space.blockers) {
      expect(boxesOverlap(p.box, b, 8)).toBe(false);
    }
    // The badge itself is inside its own box.
    const badge = badgeRect(p);
    expect(badge.x).toBeGreaterThanOrEqual(p.box.x - 0.01);
    expect(badge.y).toBeGreaterThanOrEqual(p.box.y - 0.01);
    expect(badge.x + badge.w).toBeLessThanOrEqual(p.box.x + p.box.w + 0.01);
    expect(badge.y + badge.h).toBeLessThanOrEqual(p.box.y + p.box.h + 0.01);
  }
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      if (placed[i].hidden || placed[j].hidden) continue;
      expect(boxesOverlap(placed[i].box, placed[j].box, 8)).toBe(false);
    }
  }
}

describe("placeLandmarks: the two production places", () => {
  it("names both places standing at Futura House (375 px)", () => {
    const space = space375();
    const [futura, foresight] = placeLandmarks([futuraAt(188, 287), foresightEast()], space);
    expect(futura.hidden).toBe(false);
    expect(futura.variant).toBe("full");
    expect(foresight.hidden).toBe(false);
    expect(foresight.variant).not.toBeNull();
    expect(foresight.outside).toBe(true);
    expectClean([futura, foresight], space);
  });

  it("names both places standing at Foresight Berlin Node (375 px)", () => {
    const space = space375();
    const [foresight, futura] = placeLandmarks(
      [
        { id: "foresight", x: 188, y: 287, outside: false, arrowDeg: 0, ...FORESIGHT },
        futuraAt(29, 287),
      ],
      space
    );
    expect(foresight.variant).not.toBeNull();
    expect(futura.variant).not.toBeNull();
    expectClean([futura, foresight], space);
  });

  it("names both places at 320 px, hanging one name under its pin", () => {
    const space = SPACE_320;
    const [futura, foresight] = placeLandmarks([futuraAt(160, 222), foresightEast(292, 282)], space);
    expect(futura.variant).not.toBeNull();
    expect(foresight.variant).not.toBeNull();
    expect(foresight.hidden).toBe(false);
    expectClean([futura, foresight], space);
  });

  it("keeps the arrow direction on the outside place only", () => {
    const [futura, foresight] = placeLandmarks([futuraAt(188, 287), foresightEast()], space375());
    expect(futura.outside).toBe(false);
    expect(foresight.outside).toBe(true);
    expect(foresight.arrowDeg).toBe(90);
  });
});

describe("placeLandmarks: rules", () => {
  it("keeps the badge on its place when nothing is in the way", () => {
    const space = space375();
    const [p] = placeLandmarks([futuraAt(100, 350)], space);
    expect(p.x + p.pinDx).toBeCloseTo(100, 0);
    expect(p.y + p.pinDy).toBeCloseTo(350, 0);
    expect(p.variant).toBe("full");
  });

  it("hangs the label on the left when the right side is blocked", () => {
    const blocker: LandmarkRect = { x: 290, y: 300, w: 80, h: 120 };
    const space = space375([blocker]);
    const [p] = placeLandmarks([futuraAt(240, 340)], space);
    expect(p.variant).not.toBeNull();
    expect(p.side).toBe("left");
    expectClean([p], space);
  });

  it("moves the badge off the explorer and still shows the name", () => {
    const space = space375();
    const [p] = placeLandmarks([futuraAt(188, 287)], space);
    expect(p.variant).toBe("full");
    expect(p.hidden).toBe(false);
    const badge = badgeRect(p);
    const avatar = space.blockers[1];
    expect(boxesOverlap(badge, avatar, 0)).toBe(false);
    expectClean([p], space);
  });

  it("prefers a plate under the pin over dropping the name", () => {
    // A narrow lane on the right of a tall wall: the side-by-side box (150
    // wide) fits nowhere, the stacked one does.
    const space: LandmarkSpace = {
      width: 320,
      height: 300,
      blockers: [{ x: 0, y: 0, w: 170, h: 294 }],
    };
    const [p] = placeLandmarks([futuraAt(240, 200)], space);
    expect(p.variant).not.toBeNull();
    expect(p.side).toBe("below");
    expect(p.arrangement).toBe("below");
    expectClean([p], space);
  });

  it("falls back to the short name-only plate when the full one does not fit", () => {
    // A band 60 px tall: the full plate with its state line is taller than that.
    const space: LandmarkSpace = {
      width: 320,
      height: 320,
      // A 68 px strip: room for the 48 px building badge and its short plate,
      // not for the full plate with its state line.
      blockers: [
        { x: 0, y: 0, w: 320, h: 180 },
        { x: 0, y: 248, w: 320, h: 72 },
      ],
    };
    const tall = { full: { w: 132, h: 56 }, short: { w: 118, h: 22 } };
    const [p] = placeLandmarks([{ id: "a", x: 160, y: 210, outside: false, arrowDeg: 0, ...tall }], space);
    expect(p.variant).toBe("short");
    expectClean([p], space);
  });

  it("never draws a place outside the view as a bare pin", () => {
    const space: LandmarkSpace = {
      width: 375,
      height: 400,
      blockers: [{ x: 0, y: 0, w: 375, h: 400 }],
    };
    const [p] = placeLandmarks([foresightEast(370, 200)], space);
    expect(p.hidden).toBe(true);
    expect(p.variant).toBeNull();
  });

  it("drops the text before overlapping when the map is full, and keeps a pin on screen", () => {
    // A strip 72 px tall and only 140 px wide: no plate fits, a bare 48 px pin does.
    const space: LandmarkSpace = {
      width: 140,
      height: 200,
      blockers: [{ x: 0, y: 0, w: 140, h: 128 }],
    };
    const [p] = placeLandmarks([futuraAt(70, 100)], space);
    expect(p.hidden).toBe(false);
    expect(p.variant).toBeNull();
    expect(p.box.y).toBeGreaterThanOrEqual(128);
    expectClean([p], space);
  });

  it("keeps three places at one spot apart and named where there is room", () => {
    const space = space375();
    const placed = placeLandmarks([futuraAt(123, 300), futuraAt(124, 300), futuraAt(125, 300)], space);
    expect(placed).toHaveLength(3);
    expect(placed.every((p) => p.variant !== null && !p.hidden)).toBe(true);
    expectClean(placed, space);
  });

  it("survives five close places without overlaps, naming most of them", () => {
    const space = space375();
    const cands: LandmarkCandidate[] = [
      { id: "p1", x: 188, y: 250, outside: false, arrowDeg: 0, ...FUTURA },
      { id: "p2", x: 196, y: 256, outside: false, arrowDeg: 0, ...FUTURA },
      { id: "p3", x: 180, y: 262, outside: false, arrowDeg: 0, ...FUTURA },
      { id: "p4", x: 205, y: 240, outside: false, arrowDeg: 0, ...FUTURA },
      { id: "p5", x: 170, y: 270, outside: false, arrowDeg: 0, ...FUTURA },
    ];
    const placed = placeLandmarks(cands, space);
    expect(placed).toHaveLength(5);
    expect(placed.filter((p) => !p.hidden && p.variant !== null).length).toBeGreaterThanOrEqual(3);
    expect(placed.every((p) => !p.hidden)).toBe(true);
    expectClean(placed, space);
  });
});
