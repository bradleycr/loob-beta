// What a shared place link (/place/ID) shows before anyone signs in, and what
// its link preview carries.
//
// Every field here comes from loobricatePublicView, so the signed-out page and
// its preview tags can only ever draw on public facts: cover, name, one line,
// address, website. Contact email, member ids and admin ids are not in reach.
// Invite-only places are refused by the caller (canViewLoobricate) before this
// runs, so their name never reaches a title, a preview tag or the HTML.

import { loobricatePublicView } from './loobrary/publicView';
import { placeCoverType } from './placeCover';

export interface SharedPlace {
  id: string;
  name: string;
  /** Full public description (plain text). */
  description: string;
  /** One line for the page and preview tags, at most ~160 characters. */
  oneLine: string;
  address: string;
  website: string;
  type: string;
  /** Public cover photo address (http/https only), or null for the generated cover. */
  coverPhoto: string | null;
}

const ONE_LINE_MAX = 160;

/** Collapse whitespace and cut on a word boundary so a preview line stays one tidy sentence. */
export function oneLineOf(text: unknown, max = ONE_LINE_MAX): string {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const atWord = cut.replace(/\s+\S*$/, '');
  return `${(atWord || cut).trimEnd()}…`;
}

function firstSentence(description: string): string {
  const flat = description.replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  const end = flat.search(/[.!?](\s|$)/);
  const sentence = end === -1 ? flat : flat.slice(0, end + 1);
  return sentence.length <= ONE_LINE_MAX ? sentence : oneLineOf(sentence);
}

function webPhoto(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** The public facts of a place row, or null when the row has no id. */
export function sharedPlaceFromRow(row: Record<string, any> | null | undefined): SharedPlace | null {
  if (!row) return null;
  const view = loobricatePublicView(row);
  const id = String(view.id || '').trim();
  if (!id) return null;
  const description = String(view.description || '').trim();
  const website = String(view.website || '').trim();
  const name = String(view.name || '').trim() || 'A place on Loob';
  return {
    id,
    name,
    description,
    oneLine: firstSentence(description) || oneLineOf(description),
    address: String(view.address || '').trim(),
    website: /^https?:\/\//i.test(website) ? website : '',
    type: placeCoverType(view.type),
    coverPhoto: webPhoto(view.coverPhoto),
  };
}

/** The description shown under the name on the signed-out page and in previews. */
export function placePreviewDescription(place: SharedPlace): string {
  return place.oneLine || (place.address ? `${place.name} — ${place.address}` : `${place.name} on Loob`);
}

/** Link preview image: the place's own photo when it has one, else the generated card. */
export function placePreviewImage(place: SharedPlace, origin: string): string {
  if (place.coverPhoto) return place.coverPhoto;
  return `${origin.replace(/\/+$/, '')}/api/place-preview/${encodeURIComponent(place.id)}`;
}

/** Background colours for the generated preview card, matching the in-app place covers. */
const PREVIEW_COLORS: Record<string, { a: string; b: string; accent: string }> = {
  venue: { a: '#2a1512', b: '#55281f', accent: '#ffd27a' },
  gear: { a: '#0f211d', b: '#1d3b33', accent: '#a8ecc9' },
  talent: { a: '#1a1330', b: '#33214f', accent: '#ffd88a' },
  community: { a: '#111a2e', b: '#223254', accent: '#ffd27a' },
};

export function placePreviewColors(type: string): { a: string; b: string; accent: string } {
  return PREVIEW_COLORS[placeCoverType(type)] || PREVIEW_COLORS.community;
}

/** Title for a public place — name only plus the app name. */
export function placeTitle(place: SharedPlace): string {
  return `${place.name} · Loob`;
}

/** Title for an unknown or invite-only id: nothing about the place, because there is no place to show. */
export const PLACE_NOT_FOUND_TITLE = 'Place not found · Loob';
export const PLACE_NOT_FOUND_DESCRIPTION = 'We could not find that place on Loob.';

export interface PlaceMetadataOptions {
  /** Request origin, e.g. https://loob.vercel.app (used for the canonical link and image). */
  origin: string;
  /** Path of this page, e.g. /place/loob-place-futura-house. */
  path: string;
}

/** Next.js metadata for a shared place link. Null place → a generic, name-free not-found card. */
export function placeShareMetadata(place: SharedPlace | null, opts: PlaceMetadataOptions): Record<string, any> {
  const origin = opts.origin.replace(/\/+$/, '');
  const canonical = `${origin}${opts.path}`;
  if (!place) {
    return {
      title: PLACE_NOT_FOUND_TITLE,
      description: PLACE_NOT_FOUND_DESCRIPTION,
      robots: { index: false, follow: false },
    };
  }
  const description = placePreviewDescription(place);
  const image = placePreviewImage(place, origin);
  return {
    title: placeTitle(place),
    description,
    alternates: { canonical },
    openGraph: {
      title: placeTitle(place),
      description,
      url: canonical,
      siteName: 'Loob',
      type: 'website',
      images: [{ url: image, alt: `${place.name} on Loob` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: placeTitle(place),
      description,
      images: [image],
    },
  };
}
