/**
 * Avatar palette + validators for the Loob street-level explorer.
 *
 * The avatar is stored as stable option ids (not hex values) so the palette can
 * be retuned later without breaking saved profiles. `normalizeAvatar` is the
 * single choke point: it is used on the client (state / render) and on the
 * server (PATCH /api/account), so anything persisted is always render-safe.
 */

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
  const ids = { skin: p.skin, skinShade: p.skinShade, hair: p.hair, top: p.top, topShade: p.topShade, bottom: p.bottom };

  const back: string[] = [];
  const body: string[] = [];
  const face: string[] = [];
  const hairFront: string[] = [];
  const extra: string[] = [];

  // Ground shadow so the figure feels planted on the street.
  back.push(`<ellipse cx="60" cy="160.5" rx="31" ry="7" fill="#05060d" opacity="0.45"/>`);

  if (safe.hair === "long") {
    back.push(
      `<path d="M27 44 Q27 12 60 12 Q93 12 93 44 L93 104 Q93 118 81 118 L39 118 Q27 118 27 104 Z" fill="${ids.hair}"/>`
    );
  }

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

  // Neck, ears, head.
  body.push(
    `<rect x="52" y="64" width="16" height="14" rx="6" fill="${ids.skinShade}"/>`,
    `<circle cx="34" cy="49" r="6" fill="${ids.skinShade}"/>`,
    `<circle cx="86" cy="49" r="6" fill="${ids.skinShade}"/>`,
    `<ellipse cx="60" cy="46" rx="27" ry="26" fill="${ids.skin}"/>`,
    `<path d="M40 57 Q60 76 80 57 Q60 67 40 57 Z" fill="#000000" opacity="0.06"/>`
  );

  // Face.
  face.push(
    `<ellipse cx="42" cy="56.5" rx="5.5" ry="3" fill="#ff7e8e" opacity="0.38"/>`,
    `<ellipse cx="78" cy="56.5" rx="5.5" ry="3" fill="#ff7e8e" opacity="0.38"/>`,
    `<g><ellipse cx="50" cy="48" rx="3.7" ry="5" fill="#231a24"/><circle cx="48.8" cy="46.2" r="1.5" fill="#ffffff"/><circle cx="51.2" cy="50" r="0.8" fill="#ffffff" opacity="0.7"/></g>`,
    `<g><ellipse cx="70" cy="48" rx="3.7" ry="5" fill="#231a24"/><circle cx="68.8" cy="46.2" r="1.5" fill="#ffffff"/><circle cx="71.2" cy="50" r="0.8" fill="#ffffff" opacity="0.7"/></g>`,
    `<path d="M54 57 Q60 63 66 57" fill="none" stroke="#6b3a3e" stroke-width="2.4" stroke-linecap="round"/>`
  );

  // Hair (front layer).
  switch (safe.hair) {
    case "bob":
      hairFront.push(
        `<path d="M31 52 C29 24 43 10 60 10 C77 10 91 24 89 52 L89 62 C89 68 83 68 83 62 L83 44 C77 40 69 38 60 38 C51 38 43 40 37 44 L37 62 C37 68 31 68 31 62 Z" fill="${ids.hair}"/>`
      );
      break;
    case "long":
      hairFront.push(
        `<path d="M31 52 C29 24 43 10 60 10 C77 10 91 24 89 52 L89 76 C89 83 83 83 83 76 L83 44 C77 40 69 38 60 38 C51 38 43 40 37 44 L37 76 C37 83 31 83 31 76 Z" fill="${ids.hair}"/>`
      );
      break;
    case "bun":
      hairFront.push(
        `<circle cx="60" cy="12" r="11" fill="${ids.hair}"/>`,
        `<path d="M49 19 q11 -7 22 0 l-1 5 q-10 -6 -20 0 z" fill="#000000" opacity="0.18"/>`,
        `<path d="M33 47 C32 23 44 11 60 11 C76 11 88 23 87 47 C85 37 80 32 73 30 C67 36 55 37 47 31 C40 34 35 40 33 47 Z" fill="${ids.hair}"/>`
      );
      break;
    case "curly":
      hairFront.push(
        `<g fill="${ids.hair}"><circle cx="41" cy="33" r="11"/><circle cx="52" cy="22" r="12"/><circle cx="68" cy="22" r="12"/><circle cx="79" cy="33" r="11"/><circle cx="60" cy="27" r="12"/><circle cx="33" cy="45" r="6"/><circle cx="87" cy="45" r="6"/></g>`,
        `<path d="M48 24 q4 -5 10 -5 M66 19 q5 0 9 5" stroke="#ffffff" stroke-opacity="0.16" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
      );
      break;
    case "bald":
      hairFront.push(
        `<path d="M46 26 Q58 18 72 24" stroke="#ffffff" stroke-opacity="0.28" stroke-width="3" stroke-linecap="round" fill="none"/>`
      );
      break;
    default:
      hairFront.push(
        `<path d="M33 47 C32 23 44 11 60 11 C76 11 88 23 87 47 C85 37 80 32 73 30 C67 36 55 37 47 31 C40 34 35 40 33 47 Z" fill="${ids.hair}"/>`
      );
  }

  // Accessories.
  switch (safe.accessory) {
    case "glasses":
      extra.push(
        `<g stroke="#141624" stroke-width="2.4" fill="rgba(205,232,255,0.16)"><circle cx="50" cy="48" r="9"/><circle cx="70" cy="48" r="9"/></g>`,
        `<path d="M59 48 h2 M41 47 l-7 -2 M79 47 l7 -2" stroke="#141624" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
      );
      break;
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
    case "cap":
      extra.push(
        `<path d="M32 40 C32 20 45 11 60 11 C75 11 88 20 88 40 Z" fill="${ids.top}"/>`,
        `<path d="M88 36 Q105 39 105 47 Q95 47 86 43 Z" fill="${ids.topShade}"/>`,
        `<circle cx="60" cy="11" r="3.2" fill="${ids.topShade}"/>`,
        `<path d="M60 12 L60 40" stroke="#000000" stroke-opacity="0.12" stroke-width="1.6"/>`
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
    face.join("") +
    hairFront.join("") +
    extra.join("") +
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
