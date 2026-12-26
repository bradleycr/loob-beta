// Initials artwork for places and Loobricates.
//
// A two-letter mark is the nice default ("Koma Back Room" → KB), but a few
// pairs read badly on an avatar: "Walk3 Cafe" → WC, "Soma Studio" → SS, and
// "K… K… K…" style names → KK. Those get the first letter only, which always
// reads fine. Ordinary pairs such as FH and FB are left alone.
//
// One helper for both the generated SVG picture (lib/generatedImages.ts) and
// the in-page monogram (components/LoobricateProfile.tsx), so the two never
// drift apart.

/** Two-letter pairs that must not be printed as an avatar mark. */
const UNFORTUNATE_PAIRS = new Set([
  'WC', // toilet / "water closet"
  'SS', // Nazi SS
  'SA', // Nazi SA
  'NS', // Nazi abbreviation (Nationalsozialismus)
  'HH', // "Heil Hitler" in German usage (Berlin app)
  'KK', // KK = Ku Klux Klan shorthand; also triple-K names
  'KKK',
]);

/**
 * The initials to draw for a place name.
 * Two words → first letters joined ("Koma Back Room" → "KB").
 * One word → its first two letters ("Koma" → "KO").
 * An unfortunate two-letter mark → the first letter only ("Walk3 Cafe" → "W").
 */
export function initialsFor(name: string): string {
  const words = (name || '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'L';
  let mark: string;
  if (words.length >= 2) {
    mark = (words[0][0] + words[1][0]).toUpperCase();
  } else {
    mark = words[0].slice(0, 2).toUpperCase();
  }
  if (mark.length > 1 && (UNFORTUNATE_PAIRS.has(mark) || /^(.)\1\1$/.test(mark))) {
    return mark[0];
  }
  return mark;
}
