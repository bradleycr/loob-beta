// Pure geometry for the companion map's landmark markers.
//
// A landmark is a round badge (its pin) with an optional name plate beside or
// below it. The badge belongs where the place is; the plate hangs off it, so a
// name can still be read when the pin sits near the middle of a phone screen (a
// plate centred on the anchor needs room on both sides, and that is what used
// to drop names). A place outside the view sits at the edge with an arrow, and
// it keeps its name or it is left to the list below the map. Everything here is
// arithmetic on measured numbers so the rules are unit tested without a browser.

export interface LandmarkSize {
  w: number;
  h: number;
}

/** A rectangle in map-box pixels, top-left based. */
export interface LandmarkRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Gap kept between a marker box and the edge of the map. */
export const LANDMARK_EDGE_PAD = 6;

/** Gap kept between any two marker boxes, and between a box and a blocker. */
export const LANDMARK_GAP = 8;

/** The badge: the pin itself. Its size is fixed at every screen width. */
// A standing pixel building (components/SpaceIcon, 16 x 20 art grid) is
// larger than the old 42 px circle and is not trapped in a circle: 48 px tall
// (38 px wide), centred in a 48 px square so the lock mark has a corner.
export const LABEL_BADGE = 48;
/** Space between the badge and the plate when the plate hangs beside it. */
export const LABEL_GAP = 6;
/** The direction chevron. */
export const LABEL_ARROW = 12;
/** Chevron plus the gap that separates it from the plate. */
export const LABEL_ARROW_FIT = LABEL_ARROW + LABEL_GAP;
/** Space between the badge and the plate when the plate sits under it. */
export const LABEL_GAP_BELOW = 4;
/** Badge + nothing else: the 44 px tap target of a pin with no room for text. */
export const LANDMARK_PIN_HALF = 24;

/** Side: the plate hangs on that side of the badge. Below: it sits under the badge. */
export type LandmarkSide = "right" | "left" | "below";
/** full: name and state line. short: the name only, in a narrower plate. */
export type LandmarkVariant = "full" | "short";
export type LandmarkArrangement = "side" | "below";

/**
 * Which side of the badge the arrow leads to. A bearing left of -90° or right
 * of 90° means the place is to the left, so the arrow sits before the text.
 */
export function landmarkArrowLeft(deg: number): boolean {
  return deg < -90 || deg > 90;
}

/**
 * True when a projected place sits outside the map viewport itself, which is
 * the only case that earns a direction arrow. A place inside the viewport but
 * under the HUD is still visible on screen, so its label is merely shifted
 * into the free space without an arrow.
 */
export function isOutsideViewport(x: number, y: number, vw: number, vh: number): boolean {
  return !(x >= 0 && x <= vw && y >= 0 && y <= vh);
}

/** Full box of a landmark whose plate measures `plate`. */
export function landmarkBoxSize(
  plate: LandmarkSize,
  outside: boolean,
  arrangement: LandmarkArrangement = "side"
): LandmarkSize {
  if (arrangement === "below") {
    return {
      w: Math.max(LABEL_BADGE, plate.w),
      h: LABEL_BADGE + LABEL_GAP_BELOW + plate.h + (outside ? LABEL_GAP_BELOW + LABEL_ARROW : 0),
    };
  }
  return {
    w: LABEL_BADGE + LABEL_GAP + plate.w + (outside ? LABEL_ARROW_FIT : 0),
    h: Math.max(LABEL_BADGE, plate.h),
  };
}

/** Where the badge sits inside its box, as an offset from the box centre. */
export function landmarkPinOffset(box: LandmarkSize, side: LandmarkSide): { dx: number; dy: number } {
  if (side === "below") {
    const dy = -(box.h / 2 - LABEL_BADGE / 2);
    return { dx: 0, dy: dy === 0 ? 0 : dy };
  }
  if (side === "left") return { dx: box.w / 2 - LABEL_BADGE / 2, dy: 0 };
  return { dx: -(box.w / 2 - LABEL_BADGE / 2), dy: 0 };
}

/** True when two boxes are closer than `gap` on both axes. */
export function boxesOverlap(a: LandmarkRect, b: LandmarkRect, gap: number = 0): boolean {
  return (
    a.x < b.x + b.w + gap &&
    b.x < a.x + a.w + gap &&
    a.y < b.y + b.h + gap &&
    b.y < a.y + a.h + gap
  );
}

export interface LandmarkCandidate {
  id: string;
  /** Badge centre where the place is drawn (already pulled to the edge when it lies outside the view). */
  x: number;
  y: number;
  /** True when the place itself lies outside the viewport. */
  outside: boolean;
  /** Bearing of the place from the map centre, degrees clockwise from up. */
  arrowDeg: number;
  /** Measured plate size with the name and the state line. */
  full?: LandmarkSize;
  /** Measured plate size with the short name-only plate. */
  short?: LandmarkSize;
}

export interface LandmarkSpace {
  /** Map box, px. */
  width: number;
  height: number;
  /** Solid things on screen: HUD panels, credit, zoom stack, explorer and companion. */
  blockers: LandmarkRect[];
  gap?: number;
  edgePad?: number;
  /** Farthest a badge may travel from its own spot to make room for its name. */
  maxNudge?: number;
  /** The same for a place outside the view, whose spot on the frame is arbitrary. */
  maxNudgeOutside?: number;
}

export interface LandmarkPlacement {
  id: string;
  /** Centre of the rendered box: the button is positioned here. */
  x: number;
  y: number;
  side: LandmarkSide;
  arrangement: LandmarkArrangement;
  /** null when only the pin fits. */
  variant: LandmarkVariant | null;
  outside: boolean;
  arrowDeg: number;
  /** True when the place had to be left off the map (outside the view, no room for its name). */
  hidden: boolean;
  /** The box it occupies, for tests and for the next place's clearance. */
  box: LandmarkRect;
  /** Badge offset from the box centre. */
  pinDx: number;
  pinDy: number;
}

/** A short plate is worth a small nudge, never a long one. */
const SHORT_PENALTY = 26;
/** Prefer the name on the right; the left is a full alternative. */
const LEFT_PENALTY = 10;
/** A plate under the pin is the last of the arrangements: it is tall, not wide. */
const BELOW_PENALTY = 16;
/** Any name beats a bare pin: only a huge move outranks dropping the text. */
const BARE_PENALTY = 600;

interface Option {
  variant: LandmarkVariant | null;
  side: LandmarkSide;
  arrangement: LandmarkArrangement;
  size: LandmarkSize;
  cost: number;
}

/**
 * Lay out every place on the map: the badge first, then its name.
 *
 * For each place, in the order given, the name is tried as the full plate
 * (right, left, then under the pin), then the short name-only plate the same
 * way, and last a bare pin (never for a place outside the view). Each option
 * is laid out at the nearest position to the place's own badge that clears
 * every blocker and every marker already placed: along its natural side, or
 * slid until it hugs a neighbour's edge, which is what finds the thin free
 * strips on a small screen. The cheapest option wins; nothing overlaps; a
 * place outside the view with no room for its name is left to the list.
 */
export function placeLandmarks(
  candidates: LandmarkCandidate[],
  space: LandmarkSpace
): LandmarkPlacement[] {
  const gap = space.gap ?? LANDMARK_GAP;
  const pad = space.edgePad ?? LANDMARK_EDGE_PAD;
  const maxNudge = space.maxNudge ?? 220;
  const maxNudgeOutside = space.maxNudgeOutside ?? 560;
  const taken: LandmarkRect[] = [];
  const out: LandmarkPlacement[] = [];

  for (const c of candidates) {
    // A place inside the view has a true spot on the map and may only move a
    // little; a place outside the view sits on the frame, where its spot is
    // arbitrary, so it may travel along the frame to reach a free corner.
    const budget = c.outside ? maxNudgeOutside : maxNudge;
    const solids: LandmarkRect[] = [...space.blockers, ...taken];

    const options: Option[] = [];
    for (const variant of ["full", "short"] as const) {
      const plate = c[variant];
      if (!plate) continue;
      const variantCost = variant === "short" ? SHORT_PENALTY : 0;
      for (const side of ["right", "left", "below"] as const) {
        const arrangement: LandmarkArrangement = side === "below" ? "below" : "side";
        const size = landmarkBoxSize(plate, c.outside, arrangement);
        // A plate wider than the map itself can never be read on it.
        if (size.w > space.width - pad * 2 || size.h > space.height - pad * 2) continue;
        options.push({
          variant,
          side,
          arrangement,
          size,
          cost:
            variantCost +
            (side === "right" ? 0 : side === "left" ? LEFT_PENALTY : BELOW_PENALTY),
        });
      }
    }
    if (!c.outside) {
      const size = { w: LANDMARK_PIN_HALF * 2, h: LANDMARK_PIN_HALF * 2 };
      options.push({ variant: null, side: "right", arrangement: "side", size, cost: BARE_PENALTY });
    }
    options.sort((a, b) => a.cost - b.cost);

    let best: { cost: number; placement: LandmarkPlacement } | null = null;

    for (const o of options) {
      const w = o.size.w;
      const h = o.size.h;
      const { dx, dy } = o.variant === null ? { dx: 0, dy: 0 } : landmarkPinOffset(o.size, o.side);
      // Box position with the badge sitting on the place itself.
      const baseX = c.x - dx - w / 2;
      const baseY = c.y - dy - h / 2;

      // Slide along the blocker edges: the free strip between two things is
      // always bounded by one of these lines, so a fitted box is found there.
      const xs: number[] = [baseX, pad, space.width - pad - w];
      const ys: number[] = [baseY, pad, space.height - pad - h];
      for (const r of solids) {
        xs.push(r.x - gap - w, r.x + r.w + gap);
        ys.push(r.y - gap - h, r.y + r.h + gap);
      }
      // Centre the badge on the free band as well: a nicer spot than an edge.
      for (const r of solids) {
        xs.push(r.x + r.w / 2 - w / 2);
        ys.push(r.y + r.h / 2 - h / 2);
      }

      let pick: { cost: number; box: LandmarkRect; travel: number } | null = null;
      for (const x of xs) {
        if (x < pad - 0.01 || x + w > space.width - pad + 0.01) continue;
        for (const y of ys) {
          if (y < pad - 0.01 || y + h > space.height - pad + 0.01) continue;
          const travel = Math.hypot(x + w / 2 + dx - c.x, y + h / 2 + dy - c.y);
          if (travel > budget) continue;
          const cost = travel + o.cost;
          if (pick && cost >= pick.cost) continue;
          const box: LandmarkRect = { x, y, w, h };
          let clear = true;
          for (const r of solids) {
            if (boxesOverlap(box, r, gap)) {
              clear = false;
              break;
            }
          }
          if (!clear) continue;
          pick = { cost, box, travel };
        }
      }
      if (!pick) continue;
      const box = pick.box;
      const cx = box.x + w / 2;
      const cy = box.y + h / 2;
      const placement: LandmarkPlacement = {
        id: c.id,
        x: cx,
        y: cy,
        side: o.variant === null ? "right" : o.side,
        arrangement: o.variant === null ? "side" : o.arrangement,
        variant: o.variant,
        // A bare pin in view never claims to be an edge marker.
        outside: o.variant === null ? false : c.outside,
        arrowDeg: c.arrowDeg,
        hidden: false,
        box,
        pinDx: dx,
        pinDy: dy,
      };
      if (!best || pick.cost < (best as { cost: number }).cost) {
        best = { cost: pick.cost, placement };
      }
    }

    if (best) {
      const placement = (best as { cost: number; placement: LandmarkPlacement }).placement;
      taken.push(placement.box);
      out.push(placement);
    } else {
      // Nothing clear: a place outside the view is left to the list, never a bare pin.
      out.push({
        id: c.id,
        x: c.x,
        y: c.y,
        side: "right",
        arrangement: "side",
        variant: null,
        outside: c.outside,
        arrowDeg: c.arrowDeg,
        hidden: true,
        box: { x: c.x, y: c.y, w: 0, h: 0 },
        pinDx: 0,
        pinDy: 0,
      });
    }
  }
  return out;
}
