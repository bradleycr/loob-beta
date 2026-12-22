/**
 * Avatar palette + validators for the Loob street-level explorer.
 *
 * The avatar is stored as stable option ids (not hex values) so the palette can
 * be retuned later without breaking saved profiles. `normalizeAvatar` is the
 * single choke point: it is used on the client (state / render) and on the
 * server (PATCH /api/account), so anything persisted is always render-safe.
 *
 * The explorer is drawn in-house as inline SVG in the same illustration
 * language as the companion creatures: dark-ink outlines (`#161b2e`), cel
 * shading, soft highlights and the app's coral / peach / navy palette. Keeping
 * the art local means every look is deterministic, works offline and matches
 * the standing map marker, the profile card and the customizer preview.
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
  const b = clamp(((num & 0xff) * (1 + amount)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function escapeAttr(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Shared illustration tokens — the same ink colour and line weight the Loob
// companion creatures use, so explorer and companion read as one world.
const INK = "#161b2e";
const SW = 2.8; // main silhouette outline
const SW_DETAIL = 2.1; // inner seams, folds and face details

const S = `fill="none" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round"`;

/**
 * Hair behind the head / body (long back hair, bob volume, bun).
 */
function hairBackMarkup(style: string, hair: string): string {
  switch (style) {
    case "long":
      return (
        `<path d="M27 100 C23 72 24 36 34 22 C42 11 78 11 86 22 C96 36 97 72 93 100 C90 108 86 106 85 98 L35 98 C34 106 30 108 27 100 Z" fill="${hair}" ${S}/>` +
        `<path d="M34 54 C27 68 27 86 31 98 M86 54 C93 68 93 86 89 98" stroke="#ffffff" stroke-opacity="0.16" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
      );
    case "bob":
      return `<path d="M29 44 C27 22 41 10 60 10 C79 10 93 22 91 44 C93 55 88 62 81 63 L39 63 C32 62 27 55 29 44 Z" fill="${hair}" ${S}/>`;
    case "bun":
      return (
        `<circle cx="60" cy="10" r="10" fill="${hair}" ${S}/>` +
        `<path d="M51 16 Q60 20 69 16" fill="none" stroke="#ff8a94" stroke-width="2.8" stroke-linecap="round"/>`
      );
    default:
      return "";
  }
}

/**
 * Hair in front of the face. Every style shares the same bold ink outline and
 * sits low enough to leave the eyes and brows readable.
 */
function hairFrontMarkup(style: string, hair: string): string {
  const sheen = `<path d="M43 20 C48 15 55 13 62 14" fill="none" stroke="#ffffff" stroke-opacity="0.24" stroke-width="2.4" stroke-linecap="round"/>`;
  switch (style) {
    case "short":
      return (
        `<path d="M31.5 38 C28.5 21 43 10 60 10 C77 10 91.5 21 88.5 38 C86.5 31 82 26 76 23 C72 29 62 30 55 24 C48 28 39 29 34 35 Z" fill="${hair}" ${S}/>` +
        sheen +
        `<path d="M55 24 C56 20 58 17 61 15" fill="none" stroke="${INK}" stroke-opacity="0.28" stroke-width="1.8" stroke-linecap="round"/>` +
        `<path d="M62 11 C66 4 74 4 77 10 C73 8 69 10 67 14 Z" fill="${hair}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`
      );
    case "bob":
      return (
        `<path d="M29 57 C25 41 28 22 43 14 C53 9 68 9 77 15 C90 23 94 41 91 57 C88 56 86 49 85 43 C83 35 79 30 73 26 C69 32 61 33 55 29 C51 33 45 35 40 39 C37 45 35 52 34 57 C32 60 29 60 29 57 Z" fill="${hair}" ${S}/>` +
        sheen +
        `<path d="M56 14 C57 19 59 23 63 26" fill="none" stroke="${INK}" stroke-opacity="0.28" stroke-width="1.8" stroke-linecap="round"/>`
      );
    case "long":
      return (
        `<path d="M27 98 C22 76 22 44 32 27 C38 14 82 14 88 27 C98 44 98 76 93 98 C90 106 86 105 85 96 C84 78 86 58 84 47 C83 38 77 31 71 27 C65 32 55 32 49 27 C43 31 37 38 36 47 C34 58 36 78 35 96 C34 105 30 106 27 98 Z" fill="${hair}" ${S}/>` +
        sheen +
        `<path d="M30 52 C26 68 27 86 31 97 M90 52 C94 68 93 86 89 97" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2.2" stroke-linecap="round" fill="none"/>`
      );
    case "bun":
      return (
        `<path d="M31 38 C29 22 42 11 60 11 C78 11 91 22 89 38 C86 30 80 26 73 24 C66 29 56 28 49 23 C42 27 35 30 31 38 Z" fill="${hair}" ${S}/>` +
        sheen
      );
    case "curly":
      return (
        `<path d="M31 47 C25 41 27 32 35 29 C32 20 40 14 47 18 C49 8 61 6 66 13 C73 5 84 10 84 19 C93 19 95 29 89 34 C94 40 91 47 85 47 C83 40 82 34 78 30 C75 33 71 32 68 28 C65 32 59 32 56 28 C52 31 47 32 44 29 C40 34 37 40 35 46 C33 50 31 49 31 47 Z" fill="${hair}" ${S}/>` +
        `<path d="M45 19 C49 14 55 13 60 15" fill="none" stroke="#ffffff" stroke-opacity="0.24" stroke-width="2.4" stroke-linecap="round"/>` +
        `<path d="M45 23 C47 19 51 18 54 20 M62 19 C65 15 70 16 72 20 M77 26 C79 22 83 23 85 26" fill="none" stroke="${INK}" stroke-opacity="0.28" stroke-width="1.8" stroke-linecap="round"/>`
      );
    case "bald":
      return (
        `<path d="M32 36 C33 20 45 12 60 12 C75 12 87 20 88 36 C82 25 72 21 60 21 C48 21 38 25 32 36 Z" fill="${hair}" opacity="0.24"/>` +
        `<path d="M37.5 29.5 l.7 -.9 M42 25.5 l.7 -.9 M47 22.5 l.7 -.9 M52 20.6 l.7 -.9 M67.3 20.6 l.7 -.9 M72.3 22.5 l.7 -.9 M77.3 25.5 l.7 -.9 M82 29.5 l.7 -.9" fill="none" stroke="${hair}" stroke-opacity="0.5" stroke-width="1.8" stroke-linecap="round"/>`
      );
    default:
      return "";
  }
}

/**
 * Full inline SVG markup for an avatar (viewBox 120x168, feet at the bottom).
 * Shared by <AvatarFigure/> and the MapLibre marker so both always match.
 */
export function avatarFigureMarkup(avatar: AvatarConfig | null | undefined, label?: string): string {
  const safe = normalizeAvatar(avatar);
  const p = avatarPalette(safe);
  const { skin, skinShade, hair, top, topShade, bottom } = p;

  const back: string[] = [];
  const body: string[] = [];
  const head: string[] = [];
  const extra: string[] = [];

  // ---- Back layer -------------------------------------------------------
  back.push(`<ellipse cx="60" cy="160" rx="32" ry="5.4" fill="#05060d" opacity="0.42"/>`);

  // Backpack volume peeks around the shoulders; straps and buckles sit on the
  // chest in the accessory layer below.
  if (safe.accessory === "backpack") {
    back.push(
      // Pack body sits behind the shoulders, with a matched lobe on each side
      // and a carry loop peeking above the neck.
      `<path d="M28 74 C28 63 34 55 42 55 L78 55 C86 55 92 63 92 74 L94 102 C94 108 90 112 84 112 L36 112 C30 112 26 108 26 102 Z" fill="#5d6fa8" ${S}/>`,
      `<path d="M32 65 C37 62 43 61 49 61 M88 65 C83 62 77 61 71 61" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="2.4" stroke-linecap="round"/>`,
      `<path d="M14.5 88 C12.5 92 12.5 98 14.5 102 M105.5 88 C107.5 92 107.5 98 105.5 102" fill="none" stroke="${INK}" stroke-opacity="0.5" stroke-width="2.2" stroke-linecap="round"/>`,
      `<path d="M16 83 C19 80 23 79 28 79 M104 83 C101 80 97 79 92 79" fill="none" stroke="${INK}" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>`
    );
  }

  back.push(hairBackMarkup(safe.hair, hair));

  // ---- Legs + shoes -----------------------------------------------------
  body.push(
    // legs
    `<path d="M43 118 C47 116 53 117 57 119 L56 147 C56 150 54 152 51 152 L45 152 C42 152 40 150 40 147 Z" fill="${bottom}" ${S}/>`,
    `<path d="M63 119 C67 117 73 116 77 118 L80 147 C80 150 78 152 75 152 L69 152 C66 152 64 150 64 147 Z" fill="${bottom}" ${S}/>`,
    `<path d="M64 121 C68 119 73 119 76 120 L79 146 C79 149 77 151 75 151 L64 151 Z" fill="#000000" opacity="0.12"/>`,
    `<path d="M46 124 L45 144 M69 124 L69 144" stroke="#ffffff" stroke-opacity="0.16" stroke-width="2" stroke-linecap="round"/>`,
    // shoes (toes splay slightly outward), with cream soles
    `<g>`,
    `<path d="M40 148 C43 145 49 145 54 148 L57 151 C60 153 60 157 57 159 C53 161 44 161 40 159 C36 157 36 153 38 151 Z" fill="#2e3757" ${S}/>`,
    `<path d="M42 149.5 C45 147.5 50 147.5 53 149" fill="none" stroke="#ffffff" stroke-opacity="0.24" stroke-width="2" stroke-linecap="round"/>`,
    `<path d="M38.5 156 C44 158.6 52 158.6 57.5 156" fill="none" stroke="#f4ead8" stroke-opacity="0.85" stroke-width="2.2" stroke-linecap="round"/>`,
    `</g>`,
    `<g transform="translate(120 0) scale(-1 1)">`,
    `<path d="M40 148 C43 145 49 145 54 148 L57 151 C60 153 60 157 57 159 C53 161 44 161 40 159 C36 157 36 153 38 151 Z" fill="#2e3757" ${S}/>`,
    `<path d="M42 149.5 C45 147.5 50 147.5 53 149" fill="none" stroke="#ffffff" stroke-opacity="0.24" stroke-width="2" stroke-linecap="round"/>`,
    `<path d="M38.5 156 C44 158.6 52 158.6 57.5 156" fill="none" stroke="#f4ead8" stroke-opacity="0.85" stroke-width="2.2" stroke-linecap="round"/>`,
    `</g>`
  );

  // Neck sits behind the jacket collar and under the head.
  body.push(
    `<rect x="53" y="59" width="14" height="19" rx="5.5" fill="${skin}" ${S}/>`,
    `<path d="M54 63 Q60 68 66 63 L66 71 Q60 75 54 71 Z" fill="${INK}" opacity="0.13"/>`
  );

  // Jacket body.
  body.push(
    `<path d="M48 72 C52 71 68 71 72 72 C82 74 89 82 90 94 L91 118 C91 124 87 128 81 128 L39 128 C33 128 29 124 29 118 L30 94 C31 82 38 74 48 72 Z" fill="${top}" ${S}/>`,
    `<path d="M60 73 C73 74 84 80 88 90 L89 118 C89 123 86 126 81 126 L60 126 Z" fill="#000000" opacity="0.11"/>`,
    `<path d="M38 86 C42 80 48 77 55 76" fill="none" stroke="#ffffff" stroke-opacity="0.24" stroke-width="2.4" stroke-linecap="round"/>`,
    // V-neck showing the neck, then folded collar lapels
    `<path d="M53 71 L60 84 L67 71 Z" fill="${skin}" ${S}/>`,
    `<path d="M47 73 L58 85 L52 87 L41 77 Z" fill="${topShade}" stroke="${INK}" stroke-width="${SW_DETAIL}" stroke-linejoin="round"/>`,
    `<path d="M73 73 L62 85 L68 87 L79 77 Z" fill="${topShade}" stroke="${INK}" stroke-width="${SW_DETAIL}" stroke-linejoin="round"/>`,
    // zip, pull, pockets and hem seam
    `<path d="M60 86 L60 127" fill="none" stroke="${INK}" stroke-opacity="0.45" stroke-width="2" stroke-linecap="round"/>`,
    `<rect x="58.4" y="88" width="3.2" height="6" rx="1.4" fill="#f4ead8" stroke="${INK}" stroke-width="1.4"/>`,
    `<path d="M38 106 L48 106 M72 106 L82 106" fill="none" stroke="${INK}" stroke-opacity="0.45" stroke-width="${SW_DETAIL}" stroke-linecap="round"/>`,
    `<path d="M31 121.5 Q60 126 89 121.5" fill="none" stroke="${INK}" stroke-opacity="0.3" stroke-width="${SW_DETAIL}" stroke-linecap="round"/>`
  );

  // Sleeves + mitten hands, mirrored for the right side.
  const arm = [
    `<path d="M39 78 C32 80 26 87 24 96 L21 119 C20.8 123 23 126 27 126 L31 126 C35 126 37 123.5 37 120 L39 98 Z" fill="${top}" ${S}/>`,
    `<path d="M33 86 C29 92 27 102 26 112" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2" stroke-linecap="round"/>`,
    `<path d="M21.6 116.5 L37.2 116.5" fill="none" stroke="${INK}" stroke-opacity="0.35" stroke-width="${SW_DETAIL}" stroke-linecap="round"/>`,
    `<path d="M23.4 124 C23.4 120.6 34.6 120.6 34.6 124 C36.2 129.5 33.4 135 29 135 C24.6 135 21.8 129.5 23.4 124 Z" fill="${skin}" ${S}/>`,
    `<circle cx="23" cy="131" r="2.8" fill="${skin}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  ].join("");
  body.push(arm, `<g transform="translate(120 0) scale(-1 1)">${arm}</g>`);

  // ---- Head + face ------------------------------------------------------
  head.push(
    // ears
    `<circle cx="29.5" cy="43" r="6" fill="${skin}" ${S}/>`,
    `<circle cx="90.5" cy="43" r="6" fill="${skin}" ${S}/>`,
    `<path d="M28 41.5 Q30 43 28.5 45.5 M92 41.5 Q90 43 91.5 45.5" fill="none" stroke="${INK}" stroke-opacity="0.35" stroke-width="1.8" stroke-linecap="round"/>`,
    // head
    `<path d="M60 11 C78 11 90 23 90 40 C90 58 79 68 60 68 C41 68 30 58 30 40 C30 23 42 11 60 11 Z" fill="${skin}" ${S}/>`,
    `<path d="M60 12 C77 12 88 24 88 40 C88 56 78 66 61 66 C75 62 82 53 82 40 C82 26 73 15 60 12 Z" fill="${INK}" opacity="0.1"/>`,
    // cheek blush
    `<ellipse cx="42" cy="50" rx="5.4" ry="3" fill="#ff9494" opacity="0.42"/>`,
    `<ellipse cx="78" cy="50" rx="5.4" ry="3" fill="#ff9494" opacity="0.42"/>`,
    // brows
    `<path d="M43 33 Q47 31 51 32 M69 32 Q73 31 77 33" fill="none" stroke="${INK}" stroke-opacity="0.7" stroke-width="2.4" stroke-linecap="round"/>`,
    // eyes — same deep navy + catchlights as the companion creatures
    `<ellipse cx="49" cy="41" rx="3.9" ry="5" fill="${INK}"/>`,
    `<ellipse cx="71" cy="41" rx="3.9" ry="5" fill="${INK}"/>`,
    `<circle cx="47.7" cy="39.2" r="1.6" fill="#ffffff"/>`,
    `<circle cx="69.7" cy="39.2" r="1.6" fill="#ffffff"/>`,
    `<circle cx="50.5" cy="43.2" r="0.9" fill="#9fc6ff" opacity="0.85"/>`,
    `<circle cx="72.5" cy="43.2" r="0.9" fill="#9fc6ff" opacity="0.85"/>`,
    // nose + open smile
    `<path d="M60 46.5 Q61.2 48 59.6 49" fill="none" stroke="${INK}" stroke-opacity="0.35" stroke-width="1.9" stroke-linecap="round"/>`,
    `<path d="M52 53 Q60 60 68 53" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>`,
    hairFrontMarkup(safe.hair, hair)
  );

  // ---- Accessories ------------------------------------------------------
  switch (safe.accessory) {
    case "glasses":
      extra.push(
        `<g fill="#ffffff" fill-opacity="0.07" stroke="${INK}" stroke-width="2.4">`,
        `<circle cx="49.5" cy="41" r="9.4"/>`,
        `<circle cx="70.5" cy="41" r="9.4"/>`,
        `</g>`,
        `<path d="M58.8 40.4 Q60 39 61.2 40.4 M40.2 40 L33 37.5 M79.8 40 L87 37.5" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`,
        `<path d="M42 35.5 Q45 33.5 48 33.5 M64 35.5 Q67 33.5 70 33.5" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="2" stroke-linecap="round"/>`
      );
      break;
    case "scarf":
      extra.push(
        // hanging tail first, then the wrap around the neck
        `<path d="M48 76 C45 86 46 96 49 104 L61 102 C58 93 58 84 61 77 Z" fill="#f4ead8" ${S}/>`,
        `<path d="M47.5 89 Q54 92 59 89 M48 96 Q54 99 60 96" fill="none" stroke="#ff8a94" stroke-width="2.8" stroke-linecap="round"/>`,
        `<path d="M49.5 105.5 l-.5 3.5 M54 104.5 l0 3.5 M58.5 103.5 l.6 3.5" fill="none" stroke="#ff8a94" stroke-width="2.4" stroke-linecap="round"/>`,
        `<path d="M40 64 C48 71 72 71 80 64 L83 73 C73 82 47 82 37 73 Z" fill="#f4ead8" ${S}/>`,
        `<path d="M40 75 C50 81 70 81 80 75" fill="none" stroke="#ff8a94" stroke-width="2.8" stroke-linecap="round" opacity="0.9"/>`,
        `<path d="M46 68 C48 75 55 78 51 83 C46 81 44 75 46 68 Z" fill="#f4ead8" ${S}/>`,
        `<path d="M43 68 C50 72 60 73 68 72" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-width="2.2" stroke-linecap="round"/>`
      );
      break;
    case "headphones":
      extra.push(
        `<path d="M29.5 43 C29 15 42 5 60 5 C78 5 91 15 90.5 43" fill="none" stroke="${INK}" stroke-width="7.6" stroke-linecap="round"/>`,
        `<path d="M29.5 43 C29 15 42 5 60 5 C78 5 91 15 90.5 43" fill="none" stroke="#ff8a94" stroke-width="3" stroke-linecap="round"/>`,
        `<rect x="20" y="37" width="15" height="24" rx="7.5" fill="#2b3050" ${S}/>`,
        `<rect x="85" y="37" width="15" height="24" rx="7.5" fill="#2b3050" ${S}/>`,
        `<rect x="24.5" y="42" width="4.4" height="14" rx="2.2" fill="#ff8a94"/>`,
        `<rect x="91.1" y="42" width="4.4" height="14" rx="2.2" fill="#ff8a94"/>`
      );
      break;
    case "cap":
      extra.push(
        // cap crown sits high enough to keep the eyes clear
        `<path d="M31 31 C31 14 44 5 60 5 C76 5 89 14 89 31 Z" fill="${top}" ${S}/>`,
        `<path d="M60 6 L60 30 M44 9 C40 14 38 21 37.5 30 M76 9 C80 14 82 21 82.5 30" fill="none" stroke="${INK}" stroke-opacity="0.3" stroke-width="2" stroke-linecap="round"/>`,
        `<circle cx="60" cy="5.2" r="2.7" fill="${topShade}" stroke="${INK}" stroke-width="2"/>`,
        `<path d="M31 29 C47 25 77 25 95 32 C99 34 98 38 92 38 L32 36 C29 34 28 31 31 29 Z" fill="${topShade}" ${S}/>`,
        `<path d="M36 31 C50 28 70 28 84 32" fill="none" stroke="#ffffff" stroke-opacity="0.32" stroke-width="2" stroke-linecap="round"/>`,
        `<path d="M37 37 C50 35 70 35 88 38" fill="none" stroke="${INK}" stroke-opacity="0.26" stroke-width="1.8" stroke-linecap="round"/>`
      );
      break;
    case "backpack":
      extra.push(
        `<g fill="#4a5580" stroke="${INK}" stroke-width="${SW_DETAIL}" stroke-linejoin="round">`,
        `<path d="M43 73 C42 85 42 97 44 108 L52 107 C51 96 51 84 52 73 Z"/>`,
        `<path d="M77 73 C78 85 78 97 76 108 L68 107 C69 96 69 84 68 73 Z"/>`,
        `<path d="M45 86 L75 86 L75 91 L45 91 Z" stroke-width="2.2"/>`,
        `</g>`,
        `<g fill="#ffc857" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round">`,
        `<rect x="44.6" y="94" width="5" height="6.6" rx="1.6"/>`,
        `<rect x="70.4" y="94" width="5" height="6.6" rx="1.6"/>`,
        `<rect x="56.8" y="85.8" width="6.4" height="5.4" rx="1.5"/>`,
        `</g>`,
        `<path d="M43.5 78 C49 81 55 81 60 79" fill="none" stroke="${INK}" stroke-opacity="0.28" stroke-width="2" stroke-linecap="round"/>`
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
    head.join("") +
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
