import { pixelRuns, SPACE_ICON_COLS, SPACE_ICON_ROWS, type SpaceIconKey } from "./spaceIconArt";

/**
 * The pixel-art space icons, baked into map images so the map itself owns
 * them. At low zoom they ride the map as ordinary symbols; as the 3D block
 * rises into place the pixels step back and the lit building takes over.
 */

const SCALE = 8;
const BADGE_X = 13.2;
const BADGE_Y = 16.85;
const BADGE_R = 2.35;

export const LANDMARK_ICON_PREFIX = "loob-pixel-";

export function landmarkIconId(key: SpaceIconKey, unlocked: boolean, selected: boolean): string {
  return `${LANDMARK_ICON_PREFIX}${key}-${unlocked ? "u" : "l"}-${selected ? "s" : "n"}`;
}

/** Status stamp in the corner of the icon: lock for locked, check for open. */
function badge(ctx: CanvasRenderingContext2D, unlocked: boolean, selected: boolean) {
  const cx = BADGE_X * SCALE;
  const cy = BADGE_Y * SCALE;
  const r = BADGE_R * SCALE;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = unlocked ? "#63ffb4" : "#1b1512";
  ctx.fill();
  ctx.lineWidth = (selected ? 0.5 : 0.32) * SCALE;
  ctx.strokeStyle = selected ? "#ffd5a0" : unlocked ? "#123826" : "rgba(255, 231, 214, 0.55)";
  ctx.stroke();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (unlocked) {
    ctx.beginPath();
    ctx.moveTo(cx - 0.95 * SCALE, cy + 0.1 * SCALE);
    ctx.lineTo(cx - 0.25 * SCALE, cy + 0.8 * SCALE);
    ctx.lineTo(cx + 1.0 * SCALE, cy - 0.72 * SCALE);
    ctx.lineWidth = 0.52 * SCALE;
    ctx.strokeStyle = "#0d2a1c";
    ctx.stroke();
  } else {
    ctx.fillStyle = "#f8efe8";
    ctx.fillRect(cx - 0.92 * SCALE, cy - 0.05 * SCALE, 1.84 * SCALE, 1.32 * SCALE);
    ctx.beginPath();
    ctx.arc(cx, cy - 0.08 * SCALE, 0.68 * SCALE, Math.PI, 0);
    ctx.lineWidth = 0.42 * SCALE;
    ctx.strokeStyle = "#f8efe8";
    ctx.stroke();
  }
  ctx.restore();
}

function halo(ctx: CanvasRenderingContext2D, key: SpaceIconKey) {
  const runs = pixelRuns(key);
  const filled = new Set<string>();
  for (const run of runs) {
    for (let x = run.x; x < run.x + run.w; x++) filled.add(`${x},${run.y}`);
  }
  ctx.save();
  ctx.fillStyle = "rgba(255, 216, 160, 0.58)";
  for (const run of runs) {
    for (let x = run.x; x < run.x + run.w; x++) {
      const neighbours: [number, number][] = [
        [x - 1, run.y],
        [x + 1, run.y],
        [x, run.y - 1],
        [x, run.y + 1],
      ];
      for (const [nx, ny] of neighbours) {
        if (nx < 0 || ny < 0 || nx >= SPACE_ICON_COLS || ny >= SPACE_ICON_ROWS) continue;
        if (filled.has(`${nx},${ny}`)) continue;
        ctx.fillRect(nx * SCALE, ny * SCALE, SCALE, SCALE);
      }
    }
  }
  ctx.restore();
}

/** Build a ready-to-add map image for one landmark icon state. */
export function buildLandmarkIconImage(
  key: SpaceIconKey,
  unlocked: boolean,
  selected: boolean
): ImageData | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SPACE_ICON_COLS * SCALE;
  canvas.height = SPACE_ICON_ROWS * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  if (selected) halo(ctx, key);
  for (const run of pixelRuns(key)) {
    ctx.fillStyle = run.fill;
    ctx.fillRect(run.x * SCALE, run.y * SCALE, run.w * SCALE, SCALE);
  }
  if (!unlocked && !selected) {
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "rgba(9, 10, 22, 0.38)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
  badge(ctx, unlocked, selected);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
