// Pure geometry for the companion map's landmark labels.
//
// The map draws a label (badge + plate + optional direction arrow) centred on
// a projected point. Everything here is arithmetic on measured numbers so the
// placement rules can be unit tested without a browser: a label must fit
// inside the viewport, stay clear of the HUD panels and the MapLibre control
// stack, and only show an arrow when its place is outside the current view.

export interface LandmarkSize {
  w: number;
  h: number;
}

/** Gap kept between a label box and the edge of the map. */
export const LANDMARK_EDGE_PAD = 6;

/** Extra room reserved for the direction arrow at a clamped edge. */
export const LANDMARK_ARROW_FIT = 18;

/** Used until a label has reported its real rendered size. */
export const LANDMARK_SIZE_GUESS: LandmarkSize = { w: 200, h: 46 };

/**
 * Which side of the plate the arrow sits on. A bearing left of -90° or right
 * of 90° means the place is to the left of the label, so the arrow goes
 * before the text (keeping the text right of the arrow).
 */
export function landmarkArrowLeft(deg: number): boolean {
  return deg < -90 || deg > 90;
}

/** Half-extents of a label box, never larger than the map itself. */
export function landmarkHalfSize(size: LandmarkSize | undefined, vw: number): { halfW: number; halfH: number } {
  const s = size ?? LANDMARK_SIZE_GUESS;
  return {
    halfW: Math.min(s.w, Math.max(vw - LANDMARK_EDGE_PAD * 2, 0)) / 2,
    halfH: s.h / 2,
  };
}

export interface LandmarkFitInput {
  /** Width of the map box in CSS px. */
  vw: number;
  halfW: number;
  halfH: number;
  /** Top/bottom limits of the free strip, measured from the map's top. */
  minY: number;
  maxY: number;
  /** Right limit for a label, i.e. the left edge of the zoom/compass stack. */
  rightLimit: number;
}

export interface LandmarkFit {
  lo: number;
  hi: number;
  loY: number;
  hiY: number;
  ex: number;
  ey: number;
}

/**
 * Bounds for a centred label: [lo, hi] horizontally and [loY, hiY] vertically.
 * ex/ey is the centre of that box, used as the origin for arrows and for the
 * bearing fallback when a place projects off the world.
 */
export function fitLandmark(input: LandmarkFitInput): LandmarkFit {
  const { vw, halfW, halfH, minY, maxY, rightLimit } = input;
  const pad = LANDMARK_EDGE_PAD;
  const lo = Math.ceil(pad + halfW);
  const hi = Math.max(lo, Math.floor(Math.min(vw - pad, rightLimit - pad) - halfW));
  const loY = Math.min(Math.max(minY, Math.ceil(pad + halfH)), maxY);
  const hiY = maxY;
  return { lo, hi, loY, hiY, ex: (lo + hi) / 2, ey: (loY + hiY) / 2 };
}

/**
 * True when a projected place sits outside the map viewport itself, which is
 * the only case that earns a direction arrow. A place inside the viewport but
 * under the HUD is still visible on screen, so its label is merely nudged
 * into the free strip without an arrow.
 */
export function isOutsideViewport(x: number, y: number, vw: number, vh: number): boolean {
  return !(x >= 0 && x <= vw && y >= 0 && y <= vh);
}

/** Half-width of the explorer/companion marker cluster that a label must not cover. */
export const LANDMARK_AVATAR_HALF_W = 48;
/** How far the avatars reach above their anchor point (the plate sits above it). */
export const LANDMARK_AVATAR_HEIGHT = 104;
/** How far the avatars reach below their anchor point. */
export const LANDMARK_AVATAR_DROP = 10;

export interface AvatarZone {
  x: number;
  y: number;
}

/**
 * True when a label box (centred at cx,cy with halfW/halfH) would sit on top of
 * the explorer and companion markers anchored at the explorer's own point.
 * A label that would cover them is pushed up or aside instead.
 */
export function overlapsAvatar(
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  avatar: AvatarZone | null
): boolean {
  if (!avatar) return false;
  return (
    Math.abs(cx - avatar.x) < halfW + LANDMARK_AVATAR_HALF_W &&
    cy + halfH > avatar.y - LANDMARK_AVATAR_HEIGHT &&
    cy - halfH < avatar.y + LANDMARK_AVATAR_DROP
  );
}

/** Clear space kept between any two landmark boxes, edges to edges. */
export const LANDMARK_GAP = 8;

/** Candidate steps away from the projected anchor, tried in order. */
export const LANDMARK_STACK_OFFSETS = [0, 60, -60, 120, -120, 180, -180, 240, -240];

/**
 * A placed landmark box. A pin-only landmark (label hidden) uses a small
 * square box, so its badge never lands on a readable label either.
 */
export interface LandmarkBox {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
}

/** True when two centred boxes are closer than the gap on both axes. */
export function boxesOverlap(a: LandmarkBox, b: LandmarkBox, gap: number = LANDMARK_GAP): boolean {
  return (
    Math.abs(a.x - b.x) < a.halfW + b.halfW + gap &&
    Math.abs(a.y - b.y) < a.halfH + b.halfH + gap
  );
}

export interface LandmarkSlotInput {
  /** Preferred centre: the projected (or edge-pulled) anchor. */
  x: number;
  y: number;
  /** Where the centre may sit: [loX, hiX] by [loY, hiY]. */
  loX: number;
  hiX: number;
  loY: number;
  hiY: number;
  halfW: number;
  halfH: number;
  /** Boxes already placed; a new one must keep LANDMARK_GAP clear of each. */
  placed: LandmarkBox[];
  avatar: AvatarZone | null;
  gap?: number;
}

const clampTo = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * Find a clear centre for a landmark box, or null when the free strip has no
 * room left. Overlap is never returned as a "best effort": if nothing is
 * clear, the caller hides the text label (or drops the pin) instead of
 * stacking two labels that would make a tap open the wrong place.
 *
 * Order: first the short stack of offsets around the anchor (keeps the usual
 * look: just above/below and beside the pin), then a sweep of the whole free
 * strip taking the clear slot nearest the anchor.
 */
export function findLandmarkSlot(input: LandmarkSlotInput): { x: number; y: number } | null {
  const { x, y, loX, hiX, loY, hiY, halfW, halfH, placed, avatar } = input;
  const gap = input.gap ?? LANDMARK_GAP;
  const isClear = (cx: number, cy: number) => {
    if (overlapsAvatar(cx, cy, halfW, halfH, avatar)) return false;
    const box: LandmarkBox = { x: cx, y: cy, halfW, halfH };
    for (const p of placed) {
      if (boxesOverlap(box, p, gap)) return false;
    }
    return true;
  };

  const xShifts = [0, halfW * 0.6 + 56, -(halfW * 0.6 + 56)];
  for (const offset of LANDMARK_STACK_OFFSETS) {
    for (const shift of xShifts) {
      const cx = clampTo(x + shift, loX, hiX);
      const cy = clampTo(y + offset, loY, hiY);
      if (isClear(cx, cy)) return { x: cx, y: cy };
    }
  }

  let best: { x: number; y: number; cost: number } | null = null;
  const step = 16;
  for (let cy = loY; cy <= hiY; cy += step) {
    for (let cx = loX; cx <= hiX; cx += step) {
      if (!isClear(cx, cy)) continue;
      const cost = Math.abs(cx - x) + Math.abs(cy - y);
      if (!best || cost < best.cost) best = { x: cx, y: cy, cost };
    }
  }
  if (best) return { x: best.x, y: best.y };
  // The sweep steps by 16px, so check the far edges too before giving up.
  for (const cx of [hiX, loX]) {
    for (const cy of [hiY, loY]) {
      if (isClear(cx, cy)) return { x: cx, y: cy };
    }
  }
  return null;
}

/** Half-extents of a pin-only landmark: the badge alone, with room for its state dot. */
export const LANDMARK_PIN_HALF = 22;
