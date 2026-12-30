/**
 * Companion look — colour wash and a small hat, stored as stable option ids.
 * `normalizeCompanionLook` is the choke point on the client and on PATCH
 * /api/account, so anything persisted stays render-safe.
 */

export interface CompanionLookOption {
  id: string;
  label: string;
  /** CSS filter applied to the companion sprite. Empty means the original art. */
  filter: string;
}

export const COMPANION_LOOK_COLORS: CompanionLookOption[] = [
  { id: 'natural', label: 'Natural', filter: '' },
  { id: 'ember', label: 'Ember', filter: 'hue-rotate(-18deg) saturate(1.15)' },
  { id: 'moss', label: 'Moss', filter: 'hue-rotate(70deg) saturate(1.1)' },
  { id: 'tide', label: 'Tide', filter: 'hue-rotate(160deg) saturate(1.05)' },
  { id: 'dusk', label: 'Dusk', filter: 'hue-rotate(230deg) saturate(1.1)' },
  { id: 'gold', label: 'Gold', filter: 'hue-rotate(28deg) saturate(1.25) brightness(1.05)' },
];

export const COMPANION_LOOK_HATS: { id: string; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'cap', label: 'Cap' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'party', label: 'Party hat' },
  { id: 'crown', label: 'Crown' },
  { id: 'bow', label: 'Bow' },
];

export interface CompanionLook {
  color: string;
  hat: string;
}

export type CompanionLookMap = Record<string, CompanionLook>;

export const DEFAULT_COMPANION_LOOK: CompanionLook = {
  color: 'natural',
  hat: 'none',
};

const COLOR_IDS = new Set(COMPANION_LOOK_COLORS.map((option) => option.id));
const HAT_IDS = new Set(COMPANION_LOOK_HATS.map((option) => option.id));

export function normalizeCompanionLook(value: unknown): CompanionLook {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const color = typeof raw.color === 'string' && COLOR_IDS.has(raw.color) ? raw.color : DEFAULT_COMPANION_LOOK.color;
  const hat = typeof raw.hat === 'string' && HAT_IDS.has(raw.hat) ? raw.hat : DEFAULT_COMPANION_LOOK.hat;
  return { color, hat };
}

export function normalizeCompanionLooks(value: unknown): CompanionLookMap {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: CompanionLookMap = {};
  for (const [id, look] of Object.entries(value as Record<string, unknown>)) {
    if (!id || id.length > 40) continue;
    out[id] = normalizeCompanionLook(look);
  }
  return out;
}

export function lookForCompanion(map: CompanionLookMap | null | undefined, companionId?: string | null): CompanionLook {
  if (!companionId) return { ...DEFAULT_COMPANION_LOOK };
  return normalizeCompanionLook(map?.[companionId]);
}

export function companionColorFilter(look: CompanionLook): string {
  return COMPANION_LOOK_COLORS.find((option) => option.id === look.color)?.filter || '';
}
