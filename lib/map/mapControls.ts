// Measure every control the map lays over its canvas.
//
// The landmark layout needs the solid boxes it must never cover: the HUD strips
// (including the pinned bottom card and the places list), the Locate me button,
// the credit line and the zoom/compass stack. They are read from the page on
// every placement rather than listed by hand or guessed at a fixed box, so a
// control that appears late (Locate me, once there is a fix) or changes size
// (a chip's text, an expanded sheet) is always included.

import type { LandmarkRect } from "./landmarkLayout";

// The layer the pins themselves live in: it is what is being placed, so it is
// never a blocker.
const LANDMARK_LAYER_CLASS = "loobmap-landmarks";

/**
 * The elements that sit over the map: every child of the map root other than
 * the canvas and the landmarks layer, plus every MapLibre control inside the
 * canvas. Watchers observe exactly these so a change re-runs placement.
 */
export function mapControlElements(host: Element, box: Element): Element[] {
  const out: Element[] = [];
  for (const el of Array.from(host.children)) {
    if (el === box) continue;
    if (el.classList.contains(LANDMARK_LAYER_CLASS)) continue;
    out.push(el);
  }
  if (box.querySelectorAll) {
    box.querySelectorAll(".maplibregl-ctrl").forEach((el) => out.push(el));
  }
  return out;
}

/**
 * The visible controls' rectangles in map-box pixels (top-left based), measured
 * from the live DOM. Zero-size elements (hidden, collapsed) are left out.
 */
export function measureMapControls(host: Element, box: Element): LandmarkRect[] {
  const boxRect = box.getBoundingClientRect();
  const out: LandmarkRect[] = [];
  for (const el of mapControlElements(host, box)) {
    const r = el.getBoundingClientRect();
    if (!(r.width > 0) || !(r.height > 0)) continue;
    out.push({
      x: r.left - boxRect.left,
      y: r.top - boxRect.top,
      w: r.width,
      h: r.height,
    });
  }
  return out;
}
