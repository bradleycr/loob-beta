/**
 * Avatar palette + validators for the Loob street-level explorer.
 *
 * The avatar is stored as stable option ids (not hex values) so the palette can
 * be retuned later without breaking saved profiles. `normalizeAvatar` is the
 * single choke point: it is used on the client (state / render) and on the
 * server (PATCH /api/account), so anything persisted is always render-safe.
 *
 * Faces are designed with DiceBear (Avataaars style, open-source, generated
 * locally from @dicebear/core) so the same avatar appears both on the standing
 * explorer in the 3D Map and in the profile's avatar/photo area.
 */

import { createAvatar } from "@dicebear/core";
import * as avataaars from "@dicebear/avataaars";

export interface AvatarOption {
  id: string;
  label: string;
  color: string;
}

export const AVATAR_SKIN_TONES: AvatarOption[] = [
  { id: "porcelain", label: "Porcelain", color: "#f7dcc8" },
  { id: "sand", label: "Sand", color: "#ecc4a2" },
  { id: "honey", label: "Honey", color: "#d9a074" },
  { id: "umber", label: "Umber", color: "#b17a52" },
  { id: "espresso", label: "Espresso", color: "#7a5238" },
];

export const AVATAR_HAIR_STYLES: { id: string; label: string }[] = [
  { id: "short", label: "Short" },
  { id: "bob", label: "Bob" },
  { id: "long", label: "Long" },
  { id: "bun", label: "Bun" },
  { id: "curly", label: "Curly" },
  { id: "bald", label: "Shaved" },
];

export const AVATAR_HAIR_COLORS: AvatarOption[] = [
  { id: "espresso", label: "Espresso", color: "#2c1e18" },
  { id: "chestnut", label: "Chestnut", color: "#6a4229" },
  { id: "copper", label: "Copper", color: "#b96a35" },
  { id: "gold", label: "Gold", color: "#e6bd62" },
  { id: "silver", label: "Silver", color: "#cfd3e0" },
  { id: "coral", label: "Coral", color: "#ff8fa8" },
  { id: "violet", label: "Violet", color: "#9a7bff" },
  { id: "teal", label: "Teal", color: "#3fc7c1" },
];

export const AVATAR_TOP_COLORS: AvatarOption[] = [
  { id: "coral", label: "Coral", color: "#ff8a94" },
  { id: "sun", label: "Sun", color: "#ffc857" },
  { id: "teal", label: "Teal", color: "#2fc7ad" },
  { id: "sky", label: "Sky", color: "#4fa8ff" },
  { id: "violet", label: "Violet", color: "#a77bff" },
  { id: "moss", label: "Moss", color: "#7ac56b" },
  { id: "cream", label: "Cream", color: "#f4ead8" },
  { id: "midnight", label: "Midnight", color: "#343a55" },
];

export const AVATAR_BOTTOM_COLORS: AvatarOption[] = [
  { id: "midnight", label: "Midnight", color: "#2b2f45" },
  { id: "denim", label: "Denim", color: "#47507a" },
  { id: "khaki", label: "Khaki", color: "#8a7a5c" },
  { id: "slate", label: "Slate", color: "#5c6478" },
  { id: "plum", label: "Plum", color: "#5b3a63" },
];

export const AVATAR_ACCESSORIES: { id: string; label: string }[] = [
  { id: "none", label: "None" },
  { id: "glasses", label: "Glasses" },
  { id: "scarf", label: "Scarf" },
  { id: "headphones", label: "Headphones" },
  { id: "cap", label: "Cap" },
  { id: "backpack", label: "Backpack" },
];

export interface AvatarConfig {
  skin: string;
  hair: string;
  hairColor: string;
  top: string;
  bottom: string;
  accessory: string;
}

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: "sand",
  hair: "short",
  hairColor: "chestnut",
  top: "coral",
  bottom: "midnight",
  accessory: "none",
};

function pickOption<T extends { id: string }>(options: T[], candidate: unknown, fallback: T): T {
  return options.find((o) => o.id === candidate) ?? fallback;
}

/** Coerce anything (saved profile, API body, legacy null) into a valid AvatarConfig. */
export function normalizeAvatar(value: unknown): AvatarConfig {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    skin: pickOption(AVATAR_SKIN_TONES, raw.skin, AVATAR_SKIN_TONES[1]).id,
    hair: pickOption(AVATAR_HAIR_STYLES, raw.hair, AVATAR_HAIR_STYLES[0]).id,
    hairColor: pickOption(AVATAR_HAIR_COLORS, raw.hairColor, AVATAR_HAIR_COLORS[1]).id,
    top: pickOption(AVATAR_TOP_COLORS, raw.top, AVATAR_TOP_COLORS[0]).id,
    bottom: pickOption(AVATAR_BOTTOM_COLORS, raw.bottom, AVATAR_BOTTOM_COLORS[0]).id,
    accessory: pickOption(AVATAR_ACCESSORIES, raw.accessory, AVATAR_ACCESSORIES[0]).id,
  };
}

/** Fresh random look — used by "Surprise me". */
export function randomAvatar(rand: () => number = Math.random): AvatarConfig {
  const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length) % list.length];
  return {
    skin: pick(AVATAR_SKIN_TONES).id,
    hair: pick(AVATAR_HAIR_STYLES).id,
    hairColor: pick(AVATAR_HAIR_COLORS).id,
    top: pick(AVATAR_TOP_COLORS).id,
    bottom: pick(AVATAR_BOTTOM_COLORS).id,
    accessory: pick(AVATAR_ACCESSORIES).id,
  };
}

export interface AvatarPalette {
  skin: string;
  skinShade: string;
  hair: string;
  top: string;
  topShade: string;
  bottom: string;
  accessory: string;
}

/** Darken (amount < 0) or lighten (amount > 0) a #rrggbb colour by a ratio. */
export function shadeHex(hex: string, amount: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return hex;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((num >> 16) & 0xff) * (1 + amount));
  const g = clamp(((num >> 8) & 0xff) * (1 + amount));
  const b = clamp((num & 0xff) * (1 + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function escapeAttr(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Full inline SVG markup for an avatar (viewBox 120x168, feet at the bottom).
 * Shared by <AvatarFigure/> and the MapLibre marker so both always match.
 */
export function avatarFigureMarkup(avatar: AvatarConfig | null | undefined, label?: string): string {
  const safe = normalizeAvatar(avatar);
  const p = avatarPalette(safe);
  const ids = { skin: p.skin, skinShade: p.skinShade, top: p.top, bottom: p.bottom };

  const back: string[] = [];
  const body: string[] = [];
  const extra: string[] = [];

  // Ground shadow so the figure feels planted on the street.
  back.push(`<ellipse cx="60" cy="160.5" rx="31" ry="7" fill="#05060d" opacity="0.45"/>`);

  // Shoes + legs (drawn under the torso).
  body.push(
    `<rect x="40" y="149" width="20" height="12" rx="6" fill="#171927"/>`,
    `<rect x="60" y="149" width="20" height="12" rx="6" fill="#171927"/>`,
    `<ellipse cx="47" cy="153" rx="4" ry="1.6" fill="#ffffff" opacity="0.16"/>`,
    `<ellipse cx="73" cy="153" rx="4" ry="1.6" fill="#ffffff" opacity="0.16"/>`,
    `<rect x="45" y="114" width="13" height="39" rx="6" fill="${ids.bottom}"/>`,
    `<rect x="62" y="114" width="13" height="39" rx="6" fill="${ids.bottom}"/>`,
    `<rect x="62" y="114" width="13" height="39" rx="6" fill="#000000" opacity="0.14"/>`
  );

  // Torso / jacket.
  body.push(
    `<rect x="36" y="72" width="48" height="54" rx="17" fill="${ids.top}"/>`,
    `<path d="M60 72 h7 a17 17 0 0 1 17 17 v20 a17 17 0 0 1 -17 17 h-7 z" fill="#000000" opacity="0.10"/>`,
    `<path d="M46 82 q6 -4 13 -3" stroke="#ffffff" stroke-opacity="0.3" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,
    `<path d="M49 72 q11 9 22 0 l-3 9 q-8 5 -16 0 z" fill="#000000" opacity="0.2"/>`
  );

  // Arms + hands.
  body.push(
    `<rect x="25" y="78" width="13" height="42" rx="6.5" fill="${ids.top}"/>`,
    `<rect x="82" y="78" width="13" height="42" rx="6.5" fill="${ids.top}"/>`,
    `<rect x="82" y="78" width="13" height="42" rx="6.5" fill="#000000" opacity="0.09"/>`,
    `<circle cx="31.5" cy="121" r="6" fill="${ids.skin}"/>`,
    `<circle cx="88.5" cy="121" r="6" fill="${ids.skin}"/>`
  );

  // Neck (the head itself is the DiceBear design drawn below) plus a soft
  // contact shadow where the head meets the shoulders.
  body.push(
    `<rect x="52" y="62" width="16" height="16" rx="6" fill="${ids.skinShade}"/>`,
    `<ellipse cx="60" cy="74" rx="15" ry="4.4" fill="#000000" opacity="0.14"/>`
  );

  // DiceBear head: glasses and caps come from the avatar design itself.
  const head = diceBearHeadMarkup(safe, p);

  // Accessories.
  switch (safe.accessory) {
    case "scarf":
      extra.push(
        `<path d="M42 65 Q60 77 78 65 L81 75 Q60 89 39 75 Z" fill="#f4ead8"/>`,
        `<path d="M46 76 q4 12 1 22 l10 0 q2 -12 -1 -21 z" fill="#f4ead8"/>`,
        `<path d="M47 86 q8 3 14 0 M47 92 q8 3 13 0" stroke="#ff8a94" stroke-width="3" stroke-linecap="round" fill="none"/>`
      );
      break;
    case "headphones":
      extra.push(
        `<path d="M30 46 C30 21 44 9 60 9 C76 9 90 21 90 46" fill="none" stroke="#2b3050" stroke-width="6.5" stroke-linecap="round"/>`,
        `<path d="M30 46 C30 21 44 9 60 9 C76 9 90 21 90 46" fill="none" stroke="#ff8a94" stroke-width="2" stroke-linecap="round" opacity="0.85"/>`,
        `<rect x="23" y="38" width="14" height="23" rx="7" fill="#2b3050"/>`,
        `<rect x="83" y="38" width="14" height="23" rx="7" fill="#2b3050"/>`,
        `<rect x="26.5" y="42" width="4" height="15" rx="2" fill="#ff8a94"/>`,
        `<rect x="89.5" y="42" width="4" height="15" rx="2" fill="#ff8a94"/>`
      );
      break;
    case "backpack":
      extra.push(
        `<g fill="#232742"><rect x="45" y="76" width="7.5" height="40" rx="3.75"/><rect x="67.5" y="76" width="7.5" height="40" rx="3.75"/></g>`,
        `<g fill="#ffc857"><rect x="46.6" y="94" width="4.8" height="6" rx="1.6"/><rect x="68.6" y="94" width="4.8" height="6" rx="1.6"/></g>`
      );
      break;
    default:
      break;
  }

  const aria = label ? ` role="img" aria-label="${escapeAttr(label)}"` : ` aria-hidden="true"`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 168" width="100%" height="100%"${aria} focusable="false">` +
    back.join("") +
    body.join("") +
    head +
    extra.join("") +
    `</svg>`
  );
}

// Map Loob's stable hair ids onto Avataaars hair pieces; unknown/legacy values
// fall back to the short cut so old saved profiles always render.
const DICEBEAR_HAIR: Record<string, string> = {
  short: "shortFlat",
  bob: "bob",
  long: "longButNotTooLong",
  bun: "bun",
  curly: "curly",
  bald: "sides",
};

// Avataaars accepts 6-digit hex without a leading #. DiceBear validates these
// values; invalid colours are ignored by the library, so sanitising here keeps
// every saved profile render-safe.
function diceBearColor(hex: string): string {
  return hex.replace("#", "").slice(0, 6);
}

/**
 * A DiceBear-designed head to sit on the standing body. Generated locally at
 * render time (no network request, no API key) and deterministic for a given
 * AvatarConfig, so the Map marker and the profile avatar always match.
 */
function diceBearHeadMarkup(safe: AvatarConfig, p: AvatarPalette): string {
  const glasses = safe.accessory === "glasses";
  const cap = safe.accessory === "cap";
  const options = {
    seed: ["loob", safe.skin, safe.hair, safe.hairColor, safe.top, safe.bottom, safe.accessory].join("|"),
    skinColor: [diceBearColor(p.skin)],
    hairColor: [diceBearColor(p.hair)],
    clothesColor: [diceBearColor(p.top)],
    top: [cap ? "hat" : DICEBEAR_HAIR[safe.hair] ?? "shortFlat"],
    ...(cap ? { hatColor: [diceBearColor(p.top)] } : {}),
    clothing: ["shirtCrewNeck"],
    eyes: ["happy"],
    mouth: ["smile"],
    eyebrows: ["raisedExcited"],
    accessories: glasses ? ["round"] : [],
    accessoriesProbability: glasses ? 100 : 0,
    facialHairProbability: 0,
    backgroundColor: ["transparent"],
    flip: false,
  };
  const svg = createAvatar(avataaars, options as unknown as Parameters<typeof createAvatar>[1]).toString();
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  // Crop the Avataaars 280x280 bust to the head, then draw it chibi-scaled over
  // the standing body's head/neck area (outer viewBox 120x168).
  return (
    `<svg x="30" y="4" width="60" height="70" viewBox="96 8 88 184" preserveAspectRatio="none">` +
    inner +
    `</svg>`
  );
}

/** Resolve hex colours for a (normalized) avatar. */
export function avatarPalette(avatar: AvatarConfig): AvatarPalette {
  const safe = normalizeAvatar(avatar);
  const skin = AVATAR_SKIN_TONES.find((o) => o.id === safe.skin)!.color;
  const hair = AVATAR_HAIR_COLORS.find((o) => o.id === safe.hairColor)!.color;
  const top = AVATAR_TOP_COLORS.find((o) => o.id === safe.top)!.color;
  const bottom = AVATAR_BOTTOM_COLORS.find((o) => o.id === safe.bottom)!.color;
  return {
    skin,
    skinShade: shadeHex(skin, -0.1),
    hair,
    top,
    topShade: shadeHex(top, -0.16),
    bottom,
    accessory: safe.accessory,
  };
}
