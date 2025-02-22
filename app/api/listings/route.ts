import { NextResponse } from 'next/server';
import { AstraDB, Collection } from '@datastax/astra-db-ts';

const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

async function getCollection(): Promise<Collection> {
  return astraDb.collection('library');
}

function getRandomBerlinLocation() {
  return {
    lat: 52.52 + (Math.random() - 0.5) * 0.1,
    lon: 13.405 + (Math.random() - 0.5) * 0.1
  };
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

    const query = {
      $or: [
        { 
          dataType: 'userEntry',
          loobricates: { $exists: true, $in: [loobricateId] }
        },
        { 
          'loobricate.id': loobricateId 
        }
      ]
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
        loobricates: 1 as 1
      },
      sort: { 'metadata.createdAt': -1 as 1 | -1 },
      limit: 20
    };

    console.log('Listings Query:', JSON.stringify(query, null, 2));
    console.log('Listings Options:', JSON.stringify(options, null, 2));

    const documents = await collection.find(query, options).toArray();
    console.log('Raw Documents:', JSON.stringify(documents, null, 2));

    const processPhotoUrl = (url: string) => {
      if (url?.startsWith('http')) return url;
      return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${url}`;
    };

    const normalizedListings = documents.map(doc => ({
      id: doc._id.toString(),
      title: doc.title,
      description: doc.description,
      type: doc.type,
      photos: {
        gallery: (doc.photos || []).map(processPhotoUrl)
      },
      author: doc.author || { name: 'Anonymous' },
      metadata: doc.metadata || { createdAt: new Date().toISOString() },
      location: doc.location || getRandomBerlinLocation(),
      loobricates: Array.isArray(doc.loobricates) ? doc.loobricates : [],
      latitude: doc.latitude || doc.location?.lat,
      longitude: doc.longitude || doc.location?.lon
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