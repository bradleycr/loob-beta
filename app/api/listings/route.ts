import { NextResponse } from 'next/server';
import { getDb, type Collection } from '../../../lib/db/index';

const astraDb = getDb();

async function getCollection(): Promise<Collection> {
  // Entries written by the Add flow (and the Loobrary mirror) live in `entries`.
  // The old `library` collection is no longer written to, so listings read from it were always empty.
  return astraDb.collection('entries');
}

function processPhotoUrl(url: string) {
  if (!url) return url;
  // Local uploads (/api/uploads/...), absolute URLs and data URIs are already usable.
  if (url.startsWith('http') || url.startsWith('/') || url.startsWith('data:')) return url;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${url}`;
}

function belongsToLoobricate(doc: any, loobricateId: string): boolean {
  if (doc.loobricateId === loobricateId) return true;
  if (doc.loobricate?.id === loobricateId) return true;
  if (Array.isArray(doc.loobricates)) {
    return doc.loobricates.some((l: any) =>
      typeof l === 'string' ? l === loobricateId : l?.id === loobricateId
    );
  }
  return false;
}

export async function GET(request: Request) {
  try {
    const collection = await getCollection();
    const { searchParams } = new URL(request.url);
    const loobricateId = searchParams.get('loobricateId');

    if (!loobricateId) {
      return NextResponse.json(
        { error: 'Missing loobricateId parameter' },
        { status: 400 }
      );
    }

    // Fetch all user entries and filter in JS so every shape of loobricate link is honoured
    const documents = await collection.find({ dataType: 'userEntry' }).toArray();

    const normalizedListings = documents
      .filter(doc => belongsToLoobricate(doc, loobricateId))
      .sort((a: any, b: any) => {
        const aDate = new Date(a.createdAt || a.metadata?.createdAt || 0).getTime();
        const bDate = new Date(b.createdAt || b.metadata?.createdAt || 0).getTime();
        return bDate - aDate;
      })
      .slice(0, 50)
      .map((doc: any) => ({
        id: String(doc._id ?? doc.id),
        title: doc.title || 'Untitled listing',
        description: doc.description || '',
        type: doc.offeringType || doc.type || 'gear',
        photos: {
          gallery: (Array.isArray(doc.photos) ? doc.photos : []).map(processPhotoUrl).filter(Boolean),
        },
        author: {
          name: doc.creatorPseudonym || doc.author?.name || 'Anonymous',
          location: typeof doc.location === 'string' ? doc.location : doc.author?.location,
        },
        metadata: {
          createdAt: doc.createdAt || doc.metadata?.createdAt || new Date().toISOString(),
          updatedAt: doc.updatedAt || doc.metadata?.updatedAt,
        },
        tags: Array.isArray(doc.tags) ? doc.tags : [],
        location:
          doc.location || doc.latitude != null || doc.longitude != null
            ? {
                address:
                  typeof doc.location === 'string' ? doc.location : doc.location?.address || '',
                lat: doc.latitude ?? doc.location?.lat,
                lon: doc.longitude ?? doc.location?.lon,
              }
            : undefined,
        loobricates: Array.isArray(doc.loobricates)
          ? doc.loobricates
          : doc.loobricateId
            ? [doc.loobricateId]
            : [],
      }));

    return NextResponse.json({ listings: normalizedListings }, { status: 200 });
  } catch (error) {
    console.error('Error fetching listings:', error);
    return NextResponse.json(
      { error: 'Failed to fetch listings' },
      { status: 500 }
    );
  }
} 