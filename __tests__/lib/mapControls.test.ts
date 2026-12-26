import { mapControlElements, measureMapControls } from "../../lib/map/mapControls";
import {
  boxesOverlap,
  placeLandmarks,
  type LandmarkCandidate,
  type LandmarkRect,
} from "../../lib/map/landmarkLayout";

function stubRect(el: Element, left: number, top: number, width: number, height: number) {
  el.getBoundingClientRect = () =>
    ({
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;
}

const has = (rects: LandmarkRect[], want: LandmarkRect) =>
  rects.some((r) => r.x === want.x && r.y === want.y && r.w === want.w && r.h === want.h);

// The map box is 320 x 445 with the measured controls from the phone layout:
// top HUD, the Locate me button at the top right, credit line, places list and
// the zoom/compass stack inside the canvas.
function buildMap() {
  document.body.innerHTML = `
    <div class="loobmap-root">
      <div class="loobmap-canvas">
        <div class="maplibregl-ctrl-bottom-right">
          <div class="maplibregl-ctrl"><div class="maplibregl-ctrl-group"></div></div>
        </div>
      </div>
      <a class="loobmap-mapcredit">Map data © OpenStreetMap contributors</a>
      <div class="loobmap-hud loobmap-hud--top"><div class="loobmap-chip"></div></div>
      <button type="button" class="loobmap-locate">Locate me</button>
      <div class="loobmap-landmarks"><button class="loobmap-landmark"></button></div>
      <div class="loobmap-hud loobmap-hud--bottom"><div class="loobmap-sheet"></div></div>
      <div class="loobmap-toast" hidden></div>
    </div>`;
  const box = document.querySelector(".loobmap-canvas") as Element;
  const host = document.querySelector(".loobmap-root") as Element;
  stubRect(box, 0, 0, 320, 445);
  stubRect(document.querySelector(".loobmap-mapcredit")! as Element, 9, 276, 189, 16);
  stubRect(document.querySelector(".loobmap-hud--top")!, 8, 8, 153, 98);
  stubRect(document.querySelector(".loobmap-locate")!, 223, 8, 89, 44);
  // The landmarks layer covers the whole map and must never count as a blocker.
  stubRect(document.querySelector(".loobmap-landmarks")!, 0, 0, 320, 445);
  stubRect(document.querySelector(".loobmap-hud--bottom")!, 8, 380, 261, 58);
  stubRect(document.querySelector(".maplibregl-ctrl")!, 264, 175, 46, 134);
  return { box, host };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("measureMapControls", () => {
  it("measures the Locate me button from the page, not from a fixed list", () => {
    const { host, box } = buildMap();
    const rects = measureMapControls(host, box);
    expect(has(rects, { x: 223, y: 8, w: 89, h: 44 })).toBe(true);
  });

  it("includes the HUD, the places list, the credit line and the zoom stack", () => {
    const { host, box } = buildMap();
    const rects = measureMapControls(host, box);
    expect(has(rects, { x: 8, y: 8, w: 153, h: 98 })).toBe(true);
    expect(has(rects, { x: 8, y: 380, w: 261, h: 58 })).toBe(true);
    expect(has(rects, { x: 9, y: 276, w: 189, h: 16 })).toBe(true);
    expect(has(rects, { x: 264, y: 175, w: 46, h: 134 })).toBe(true);
  });

  it("never treats the landmarks layer or a hidden element as a blocker", () => {
    const { host, box } = buildMap();
    const rects = measureMapControls(host, box);
    expect(has(rects, { x: 0, y: 0, w: 320, h: 445 })).toBe(false);
    expect(rects).toHaveLength(5);
  });

  it("does not count a control that is not on screen yet, and counts it once it appears", () => {
    const { host, box } = buildMap();
    const locate = document.querySelector(".loobmap-locate")!;
    locate.remove();
    expect(measureMapControls(host, box).some((r) => r.y === 8 && r.x === 223)).toBe(false);
    host.appendChild(locate);
    expect(measureMapControls(host, box).some((r) => r.y === 8 && r.x === 223)).toBe(true);
  });

  it("re-measures a control that changes size", () => {
    const { host, box } = buildMap();
    stubRect(document.querySelector(".loobmap-locate")!, 205, 8, 107, 44);
    const rects = measureMapControls(host, box);
    expect(has(rects, { x: 205, y: 8, w: 107, h: 44 })).toBe(true);
    expect(has(rects, { x: 223, y: 8, w: 89, h: 44 })).toBe(false);
  });

  it("watches the locate button along with the other controls", () => {
    const { host, box } = buildMap();
    const controls = mapControlElements(host, box);
    expect(controls).toContain(document.querySelector(".loobmap-locate"));
    expect(controls).toContain(document.querySelector(".maplibregl-ctrl"));
    expect(controls).not.toContain(document.querySelector(".loobmap-landmarks"));
    expect(controls).not.toContain(box);
  });
});

describe("placeLandmarks: five close places and the Locate me button", () => {
  const FUTURA = { full: { w: 106, h: 37 }, short: { w: 88, h: 22 } };
  const cands: LandmarkCandidate[] = [
    { id: "p1", x: 160, y: 222, outside: false, arrowDeg: 0, ...FUTURA },
    { id: "p2", x: 168, y: 228, outside: false, arrowDeg: 0, ...FUTURA },
    { id: "p3", x: 152, y: 234, outside: false, arrowDeg: 0, ...FUTURA },
    { id: "p4", x: 177, y: 212, outside: false, arrowDeg: 0, ...FUTURA },
    { id: "p5", x: 142, y: 242, outside: false, arrowDeg: 0, ...FUTURA },
  ];

  it("keeps every pin and name off the Locate me button at 320 px", () => {
    const { host, box } = buildMap();
    const controls = measureMapControls(host, box);
    const locate: LandmarkRect = { x: 223, y: 8, w: 89, h: 44 };
    expect(controls).toContainEqual(locate);
    // The explorer cluster, as measured on the 320 px phone.
    const space = {
      width: 320,
      height: 445,
      blockers: [...controls, { x: 137, y: 140, w: 107, h: 98 }],
    };
    const placed = placeLandmarks(cands, space);
    expect(placed).toHaveLength(cands.length);
    for (const p of placed) {
      if (p.hidden) continue;
      for (const c of space.blockers) {
        expect(boxesOverlap(p.box, c, 0)).toBe(false);
      }
      expect(boxesOverlap(p.box, locate, 0)).toBe(false);
    }
    // At least one pin sits away from the button rather than being dropped.
    expect(placed.filter((p) => !p.hidden).length).toBeGreaterThan(0);
  });
});
