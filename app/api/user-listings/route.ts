import { NextResponse } from 'next/server';
import { AstraDB, Collection } from '@datastax/astra-db-ts';

const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

async function getCollection(): Promise<Collection> {
  try {
    return astraDb.collection('library');
  } catch (error) {
    console.error('Error connecting to AstraDB collection:', error);
    throw new Error('Failed to connect to database collection');
  }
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

    // Add a timeout and error handling for the database query
    const queryTimeout = new Promise<null>((_, reject) => {
      setTimeout(() => reject(new Error('Database query timeout')), 5000);
    });
    
    const documentsPromise = collection.find(query, options).toArray();
    const documents = await Promise.race([documentsPromise, queryTimeout]) as any[];
    
    if (!documents) {
      throw new Error('Failed to retrieve documents');
    }
    
    console.log('Raw User Documents:', JSON.stringify(documents, null, 2));

    const processPhotoUrl = (url: string) => {
      if (!url) return '';
      if (url.startsWith('http')) return url;
      return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${url}`;
    };

    const normalizedListings = documents.map(doc => ({
      id: doc._id.toString(),
      title: doc.title || 'Untitled',
      description: doc.description || '',
      offeringType: doc.offeringType || doc.type || 'unknown',
      photos: Array.isArray(doc.photos) ? doc.photos.map(processPhotoUrl) : [],
      createdAt: doc.createdAt || doc.metadata?.createdAt || new Date().toISOString(),
      status: doc.status || 'active',
      pseudonym: doc.pseudonym || userPseudonym,
      location: doc.location || getRandomBerlinLocation(),
      latitude: doc.latitude || (typeof doc.location === 'object' ? doc.location?.lat : undefined),
      longitude: doc.longitude || (typeof doc.location === 'object' ? doc.location?.lon : undefined)
    }));

    return NextResponse.json({ entries: normalizedListings }, { status: 200 });
  } catch (error) {
    console.error('Error fetching user listings:', error);
    // Return a more descriptive error with the error message for debugging
    return NextResponse.json(
      { 
        error: 'Failed to fetch user listings', 
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
} 