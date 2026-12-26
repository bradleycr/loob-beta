import type { Metadata } from 'next';
import { cache } from 'react';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { HomePage } from '../../../components/HomePage';
import { PublicPlace } from '../../../components/PublicPlace';
import { placeShareMetadata, sharedPlaceFromRow } from '../../../lib/placeShare';
import { resolveViewablePlace, type ViewablePlace } from '../../../lib/placeServer';

// A place has its own address: /place/ID. Reload it, share it, or open it from
// a chat link and the same page appears, the way /map opens the Map.
//
// Signed out, the server shows the place's public facts (cover, name, one
// line, address, website) and one way in: sign in and join. Signed in, the app
// opens as before. Who may see an invite-only place is decided here, on the
// server, by verified account id — an unknown id and an invite-only place give
// the same not-found page, so neither reveals that the other exists.
export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ id: string }> };

// Resolved once per request so the page and its metadata share the lookup.
const viewablePlace = cache((id: string): Promise<ViewablePlace | null> => resolveViewablePlace(id));

async function requestOrigin(): Promise<string> {
  try {
    const h = await headers();
    const proto = (h.get('x-forwarded-proto') || 'https').split(',')[0].trim() || 'https';
    const host = (h.get('x-forwarded-host') || h.get('host') || '').split(',')[0].trim();
    if (host) return `${proto}://${host}`;
  } catch {
    // fall through to the configured origin
  }
  return process.env.NEXT_PUBLIC_APP_URL || 'https://loob.vercel.app';
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const origin = await requestOrigin();
  const found = await viewablePlace(id);
  const place = found ? sharedPlaceFromRow(found.row) : null;
  // Null place → a generic card with no name in it, so an invite-only place
  // looks exactly like an id that does not exist.
  return placeShareMetadata(place, { origin, path: `/place/${encodeURIComponent(id)}` }) as Metadata;
}

export default async function Page({ params }: PageProps) {
  const { id } = await params;
  const found = await viewablePlace(id);
  if (!found) notFound();

  // Signed-in people get the app exactly as before (the Map opens the place).
  if (found.signedIn) return <HomePage />;

  const place = sharedPlaceFromRow(found.row);
  if (!place) notFound();
  return <PublicPlace place={place} />;
}
