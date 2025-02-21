import { NextResponse } from 'next/server';
import { AstraDB } from '@datastax/astra-db-ts';

// Initialize AstraDB with your configuration
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

/**
 * Function to get the 'library' collection
 */
async function getLibraryCollection() {
  try {
    const collection = await astraDb.collection('library');
    return collection;
  } catch (error) {
    console.error('Error accessing library collection:', error);
    throw new Error('Database connection failed.');
  }
}

/**
 * GET /api/loobricates/[id]/listings
 * Fetch all listings associated with a specific loobricate
 */
export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const libraryCollection = await getLibraryCollection();
    const loobricateId = params.id;

    // Query for user entries that belong to this loobricate
    const query = {
      loobricates: { $contains: loobricateId },
      dataType: "UserEntry" // Only get user entries, not loobricates
    };

    const documents = await libraryCollection.find(query).toArray();

    // Process all listings in one batch
    const processedListings = documents.map(entry => {
      function getRandomCoordsNearBerlin(): [number, number] {
        const lon = 13.2 + Math.random() * 0.5;
        const lat = 52.4 + Math.random() * 0.4;
        return [lon, lat];
      }

      const [lon, lat] = getRandomCoordsNearBerlin();

      // Process photo URLs
      const processPhotoUrl = (url: string) => {
        if (!url) return null;
        if (url.startsWith('http')) return url;
        return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${url}`;
      };

      return {
        document_id: entry.document_id || `temp-${Math.random()}`,
        lat,
        lon,
        title: entry.title ?? "Untitled Entry",
        offeringType: entry.offeringType ?? "UserEntry",
        description: entry.description ?? "No description provided.",
        email: entry.email,
        location: entry.location,
        pseudonym: entry.pseudonym,
        phone: entry.phone,
        tags: entry.tags || [],
        loobricates: entry.loobricates || [],
        dataType: entry.dataType,
        profilePhoto: processPhotoUrl(entry.profilePhoto),
        profilePhotoPath: entry.profilePhotoPath,
        coverPhoto: processPhotoUrl(entry.coverPhoto),
        coverPhotoPath: entry.coverPhotoPath,
        photoUrls: (entry.photoUrls || []).map(processPhotoUrl),
      };
    });

    console.log("Processed listings:", processedListings);
    return NextResponse.json(processedListings);
  } catch (error) {
    console.error('Error in GET /api/loobricates/[id]/listings:', error);
    return NextResponse.json(
      { message: 'Internal Server Error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
} 