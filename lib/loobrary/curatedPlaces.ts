// Curated real places that ship with the app.
//
// The facts live in data/curated-places.json. Each place is inserted once, by a
// fixed document id, through the same createLoobricate path a person-created
// Loobricate uses — so it gets the same app row, generated artwork and Loobrary
// community. The step is insert-only and idempotent:
//
//   * an existing row is never overwritten or deleted;
//   * a place that was once handled is never recreated after an admin deletes
//     it — the `curatedplaceseeds` collection remembers its fixed id;
//   * nothing outside those fixed ids is ever written.
//
// Two requests that race both call createLoobricate with the same fixed _id;
// the store allows exactly one insert and the loser sees a duplicate-id error,
// which counts as "already there".

import curatedData from '../../data/curated-places.json';
import { createLoobricate } from './loobricates';
import { runWithBlobGraph } from './blob-store';

const COLLECTION = 'usersandloobricates';
/** Insert-only ledger of curated place ids that were handled once. */
const LEDGER_COLLECTION = 'curatedplaceseeds';

export interface CuratedPlace {
  id: string;
  name: string;
  type: 'community' | 'venue' | 'gear' | 'talent';
  description: string;
  addressLine1: string;
  city: string;
  latitude: number;
  longitude: number;
  website: string;
  joinPolicy: 'open' | 'invite';
}

export const CURATED_PLACES: CuratedPlace[] = (
  (curatedData as { places?: CuratedPlace[] }).places || []
).filter((place) => Boolean(place?.id));

export interface EnsureCuratedPlacesResult {
  inserted: string[];
  skipped: string[];
  failed: string[];
}

/** "Paul-Lincke-Ufer 39-40, 10999 Berlin" — the label the Map and place page show. */
export function curatedPlaceAddress(place: CuratedPlace): string {
  return `${place.addressLine1}, ${place.city}`;
}

function isDuplicateIdError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /duplicate _id|duplicate key|E11000/i.test(message);
}

async function collections(): Promise<{ rows: any; ledger: any }> {
  const { getDb } = await import('../db/index');
  const db = getDb() as any;
  return {
    rows: await db.collection(COLLECTION),
    ledger: await db.collection(LEDGER_COLLECTION),
  };
}

async function markHandled(ledger: any, place: CuratedPlace, status: string): Promise<void> {
  try {
    await ledger.insertOne({
      _id: place.id,
      placeId: place.id,
      name: place.name,
      status,
      handledAt: new Date().toISOString(),
    });
  } catch (error) {
    // Already marked by another request: that is the point of the ledger.
    if (!isDuplicateIdError(error)) throw error;
  }
}

/**
 * Insert every curated place that has never been handled before.
 * Safe to call on every public read: after the first pass it only reads.
 */
export async function ensureCuratedPlaces(): Promise<EnsureCuratedPlacesResult> {
  const result: EnsureCuratedPlacesResult = { inserted: [], skipped: [], failed: [] };
  if (CURATED_PLACES.length === 0) return result;
  const { rows, ledger } = await collections();

  for (const place of CURATED_PLACES) {
    try {
      const handled = await ledger.findOne({ _id: place.id });
      if (handled) {
        result.skipped.push(place.id);
        continue;
      }

      const existing = await rows.findOne({ _id: place.id, dataType: 'loobricate' });
      if (existing) {
        // The row is already there (created earlier, or by a racer that won).
        // Record it so a later admin delete is respected, and never touch it.
        await markHandled(ledger, place, 'preexisting');
        result.skipped.push(place.id);
        continue;
      }

      const address = curatedPlaceAddress(place);
      try {
        await runWithBlobGraph(() =>
          createLoobricate({
            id: place.id,
            name: place.name,
            description: place.description,
            type: place.type,
            location: { label: address, address, lat: place.latitude, lng: place.longitude },
            latitude: place.latitude,
            longitude: place.longitude,
            addressLine1: place.addressLine1,
            city: place.city,
            website: place.website,
            joinPolicy: place.joinPolicy,
            addedBy: 'loob',
          })
        );
        result.inserted.push(place.id);
      } catch (error) {
        if (!isDuplicateIdError(error)) throw error;
        // Another request inserted the same fixed id first.
        result.skipped.push(place.id);
      }

      await markHandled(ledger, place, 'seeded');
    } catch (error) {
      console.warn(
        '[curatedPlaces] could not seed place:',
        place.id,
        error instanceof Error ? error.message : error
      );
      result.failed.push(place.id);
    }
  }

  return result;
}

let once: Promise<EnsureCuratedPlacesResult> | null = null;

/**
 * Per-process memo for the public read paths: the first request does the work,
 * concurrent callers share the same promise, and failures are retried on the
 * next request instead of being cached. A place whose insert failed is a
 * failure too — the run itself swallows per-place errors into `failed`, so the
 * memo is dropped whenever anything failed, not only when the run threw.
 */
export function ensureCuratedPlacesOnce(): Promise<EnsureCuratedPlacesResult> {
  if (!once) {
    const current = ensureCuratedPlaces()
      .then((result) => {
        if (result.failed.length > 0 && once === current) once = null;
        return result;
      })
      .catch((error) => {
        if (once === current) once = null;
        throw error;
      });
    once = current;
  }
  return once;
}

/** Test hook: forget the per-process memo. */
export function resetCuratedPlacesMemoForTests(): void {
  once = null;
}
