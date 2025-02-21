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
    return await astraDb.collection('library');
  } catch (error) {
    console.error('Error accessing library collection:', error);
    throw new Error('Database connection failed');
  }
}

/**
 * Process a document's photos and ensure proper URL formatting
 */
function processDocumentPhotos(doc: any) {
  const processPhotoUrl = (url: string) => {
    if (!url) return null;
    if (url.startsWith('http')) return url;
    return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${url}`;
  };

  return {
    profilePhoto: doc.profilePhoto ? processPhotoUrl(doc.profilePhoto) : null,
    profilePhotoPath: doc.profilePhotoPath || null,
    coverPhoto: doc.coverPhoto ? processPhotoUrl(doc.coverPhoto) : null,
    coverPhotoPath: doc.coverPhotoPath || null,
    photoUrls: (doc.photoUrls || []).map(processPhotoUrl).filter(Boolean),
    photos: (doc.photos || []).map(processPhotoUrl).filter(Boolean)
  };
}

/**
 * GET /api/loobricates/[loobricateId]/listings
 * Fetch all listings associated with a specific loobricate
 */
export async function GET(
  request: Request,
  context: { params: { loobricateId: string } }
) {
  try {
    const { loobricateId } = context.params;
    if (!loobricateId) {
      return NextResponse.json(
        { error: 'Loobricate ID is required' },
        { status: 400 }
      );
    }

    console.log('Fetching listings for loobricate:', loobricateId);
    const libraryCollection = await getLibraryCollection();

    // Query for user entries associated with this loobricate
    const query = {
      dataType: "UserEntry",
      loobricates: loobricateId
    };

    console.log('Executing query:', JSON.stringify(query));
    const documents = await libraryCollection.find(query).toArray();
    console.log(`Found ${documents.length} listings for loobricate ${loobricateId}`);

    if (!documents || documents.length === 0) {
      return NextResponse.json({
        listings: [],
        metadata: {
          total: 0,
          status: 'empty',
          message: 'No listings found for this loobricate yet'
        }
      });
    }

    // Process all documents in one batch
    const processedListings = documents.map(doc => {
      try {
        console.log('Processing document:', doc);
        
        // Process all photo-related fields
        const photoData = processDocumentPhotos(doc);
        
        // Normalize the type field
        const normalizedType = doc.type || doc.offeringType || "Unknown";
        
        return {
          id: doc._id || doc.document_id || `temp-${Date.now()}`,
          title: doc.title || 'Untitled Entry',
          type: normalizedType,
          description: doc.description || '',
          author: {
            name: doc.pseudonym || 'Anonymous',
            email: doc.email || null,
            location: doc.location || null
          },
          photos: {
            profile: photoData.profilePhoto,
            cover: photoData.coverPhoto,
            gallery: photoData.photoUrls
          },
          metadata: {
            tags: Array.isArray(doc.tags) ? doc.tags : [],
            createdAt: doc.createdAt || new Date().toISOString(),
            updatedAt: doc.updatedAt || new Date().toISOString()
          },
          // Include raw photo paths for debugging
          _debug: {
            profilePhotoPath: photoData.profilePhotoPath,
            coverPhotoPath: photoData.coverPhotoPath,
            rawProfilePhoto: doc.profilePhoto,
            rawCoverPhoto: doc.coverPhoto
          }
        };
      } catch (error) {
        console.error('Error processing document:', error, doc);
        return null;
      }
    }).filter(Boolean); // Remove any null entries from processing errors

    // Log the first processed listing for debugging
    if (processedListings.length > 0) {
      console.log('Sample processed listing:', processedListings[0]);
    }

    return NextResponse.json({
      listings: processedListings,
      metadata: {
        total: processedListings.length,
        status: 'success',
        message: `Found ${processedListings.length} listings`
      }
    }, { 
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      }
    });

  } catch (error) {
    console.error('Error in GET /api/loobricates/[loobricateId]/listings:', error);
    return NextResponse.json(
      {
        error: 'Failed to fetch listings',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { 
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        }
      }
    );
  }
}