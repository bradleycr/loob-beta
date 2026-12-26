// Wild companion name pills sit centred under their pin. At the edge of the map
// that would carry the pill off the frame, and beside the zoom stack it would
// slide underneath the buttons, so the pill is shifted sideways to sit inside
// the map and clear of the controls. Pure arithmetic so it can be unit tested.

export interface PillBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PillLimits {
  /** Map box, px. */
  width: number;
  height: number;
  /** Zoom stack in the same coordinates, when it is on screen. */
  zoom?: PillBox | null;
  /** Margin kept from the map edges. */
  pad?: number;
  /** Clearance kept from the zoom stack. */
  gap?: number;
}

/** How far (px, x only) the pill must move from its centred spot. Never negative sideways beyond the edges. */
export function clampSpawnPill(pill: PillBox, limits: PillLimits): number {
  const pad = limits.pad ?? 6;
  const gap = limits.gap ?? 8;
  const left = pill.x;
  const right = pill.x + pill.w;
  let dx = 0;
  if (left < pad) dx = pad - left;
  else if (right > limits.width - pad) dx = limits.width - pad - right;

  const z = limits.zoom;
  if (z) {
    const sharesRow = pill.y < z.y + z.h + gap && pill.y + pill.h > z.y - gap;
    const overlapsAfterEdge = left + dx < z.x + z.w + gap && right + dx > z.x - gap;
    if (sharesRow && overlapsAfterEdge) {
      // Slide the pill to the left of the stack when that still keeps it inside
      // the map; if it cannot, the map edge wins so the pill stays visible.
      const shiftLeft = z.x - gap - right;
      if (left + shiftLeft >= pad) dx = shiftLeft;
    }
  }
  return dx;
}
