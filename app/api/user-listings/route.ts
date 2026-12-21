import { NextResponse } from 'next/server';
import type { Collection } from '../../../lib/db/index';
import { getCollection } from '../../../lib/astradb';

// Remove direct AstraDB instance creation and use the getCollection function instead
async function getLibraryCollection(): Promise<Collection> {
  return getCollection('library');
}

function getRandomBerlinLocation() {
  return {
    lat: 52.52 + (Math.random() - 0.5) * 0.1,
    lon: 13.405 + (Math.random() - 0.5) * 0.1
  };
}

export async function GET(request: Request) {
  try {
    const collection = await getLibraryCollection();
    const { searchParams } = new URL(request.url);
    const userPseudonym = searchParams.get('pseudonym');

    if (!userPseudonym) {
      return NextResponse.json(
        { error: 'Missing pseudonym parameter' },
        { status: 400 }
      );
    }

    // Simple exact match query
    const query = {
      dataType: 'userEntry',
      pseudonym: userPseudonym
    };

    const options = {
      projection: {
        _id: 1 as 1,
        title: 1 as 1,
        description: 1 as 1,
        type: 1 as 1,
        photos: 1 as 1,
        author: 1 as 1,
        metadata: 1 as 1,
        location: 1 as 1,
        pseudonym: 1 as 1,
        offeringType: 1 as 1,
        createdAt: 1 as 1,
        status: 1 as 1
      },
      sort: { createdAt: -1 as 1 | -1 },
      limit: 20
    };

    console.log('User Listings Query:', JSON.stringify(query, null, 2));
    console.log('User Listings Options:', JSON.stringify(options, null, 2));

    const documents = await collection.find(query, options).toArray();
    console.log('Raw User Documents:', JSON.stringify(documents, null, 2));

    const processPhotoUrl = (url: string) => {
      if (url?.startsWith('http')) return url;
      return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${url}`;
    };

    const normalizedListings = documents.map(doc => ({
      id: doc._id.toString(),
      title: doc.title,
      description: doc.description,
      offeringType: doc.offeringType || doc.type,
      photos: Array.isArray(doc.photos) ? doc.photos.map(processPhotoUrl) : [],
      createdAt: doc.createdAt || doc.metadata?.createdAt || new Date().toISOString(),
      status: doc.status || 'active',
      pseudonym: doc.pseudonym || userPseudonym,
      location: doc.location || getRandomBerlinLocation(),
      latitude: doc.latitude || doc.location?.lat,
      longitude: doc.longitude || doc.location?.lon
    }));

    // Enable caching for this response - cache for 60 seconds
    // This helps reduce duplicate requests while still keeping data relatively fresh
    return NextResponse.json(
      { entries: normalizedListings }, 
      { 
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
          'Vary': 'Accept, Authorization, Cookie'
        }
      }
    );
  } catch (error) {
    console.error('Error fetching user listings:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user listings' },
      { status: 500 }
    );
  }
} 