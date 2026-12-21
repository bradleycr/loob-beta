// mapData/route.ts

import { NextResponse } from 'next/server';
import { getDb, type Collection } from '../../../lib/db/index';

// Initialize AstraDB with your configuration
const astraDb = getDb();

/**
 * Function to get the 'library' collection (or any collection name you prefer)
 */
async function getLibraryCollection(): Promise<Collection> {
  try {
    const collection = await astraDb.collection('library');
    return collection;
  } catch (error) {
    console.error('Error accessing library collection:', error);
    throw new Error('Database connection failed.');
  }
}

/**
 * Interface for query parameters
 */
interface MapDataQuery {
  dataType?: string;
  loobricates?: string;
}

/**
 * GET /api/mapData
 * 
 * Fetch all documents or filter by a specific Loobricate from the "library" collection.
 * Supports query parameters:
 *  - loobricate: string (optional) - to filter entries by a specific Loobricate
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    
    // Handle loobricate-specific request
    if (url.searchParams.get('type') === 'loobricate') {
      const libraryCollection = await getLibraryCollection();
      const loobricates = await libraryCollection.find({ 
        $and: [
          { 
            $or: [
              { type: 'Loobricate' },
              { isLoobricate: true }
            ]
          },
          // Ensure lubricate has a name
          { name: { $exists: true, $ne: '' } }
        ]
      }).toArray();
      return NextResponse.json(loobricates, { status: 200 });
    }

    const loobricateParam = url.searchParams.get('loobricate');
    const connectedLoobricatesParam = url.searchParams.get('connectedLoobricates');
    let connectedLoobricateIds: string[] = [];
    
    try {
      if (connectedLoobricatesParam) {
        connectedLoobricateIds = JSON.parse(connectedLoobricatesParam);
      }
    } catch (e) {
      console.error('Error parsing connectedLoobricates:', e);
    }

    const libraryCollection = await getLibraryCollection();

    // If we have connected lubricates, use them to filter
    let query: any = {
      $or: [
        // Include offerings/listings connected to specified lubricates
        { 
          dataType: 'userEntry',
          loobricates: connectedLoobricateIds.length > 0 ? 
            { $in: connectedLoobricateIds } : 
            (loobricateParam ? loobricateParam : { $exists: true })
        },
        // Include only the connected lubricates themselves
        { 
          $and: [
            {
              $or: [
                { type: 'Loobricate' },
                { isLoobricate: true }
              ]
            },
            // Only include lubricates that have names
            { name: { $exists: true, $ne: '' } },
            // Only include connected lubricates if we have them
            connectedLoobricateIds.length > 0 ? 
              { _id: { $in: connectedLoobricateIds } } : 
              {}
          ]
        }
      ]
    };

    const documents = await libraryCollection.find(query).toArray();

    // Normalize data and ensure proper type assignment
    const normalizedDocuments = documents.map(doc => {
      // Skip documents without required fields
      if (!doc.name && (doc.type === 'Loobricate' || doc.isLoobricate)) {
        return null;
      }

      // Ensure the type field is properly capitalized and matches our constants
      let normalizedType = doc.type || doc.offeringType || "Unknown";
      if (typeof normalizedType === 'string') {
        normalizedType = normalizedType.charAt(0).toUpperCase() + normalizedType.slice(1).toLowerCase();
      }

      // Generate random Berlin coordinates if none exist
      const coordinates = doc.lat && doc.lon ? { lat: doc.lat, lon: doc.lon } : 
                         doc.latitude && doc.longitude ? { lat: doc.latitude, lon: doc.longitude } :
                         doc.location?.coordinates ? { lat: doc.location.coordinates[0], lon: doc.location.coordinates[1] } :
                         getRandomBerlinLocation();

      // Process photo URLs
      const processPhotoUrl = (url: string) => {
        if (!url) return null;
        if (url.startsWith('http')) return url;
        return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${url}`;
      };

      // Process profile and cover photos
      const profilePhoto = doc.profilePhoto ? processPhotoUrl(doc.profilePhoto) : null;
      const profilePhotoPath = doc.profilePhotoPath || null;
      const coverPhoto = doc.coverPhoto ? processPhotoUrl(doc.coverPhoto) : null;
      const coverPhotoPath = doc.coverPhotoPath || null;

      // Process photo arrays
      const photos = (doc.photos || []).map(processPhotoUrl);
      const photoUrls = (doc.photoUrls || []).map(processPhotoUrl);

      const normalized = {
        id: doc._id?.toString() || doc.id,
        ...doc,
        ...coordinates,
        type: normalizedType,
        loobricates: Array.isArray(doc.loobricates) ? doc.loobricates : [],
        isLoobricate: normalizedType === "Loobricate",
        // Include processed photos
        photos,
        photoUrls,
        profilePhoto,
        profilePhotoPath,
        coverPhoto,
        coverPhotoPath,
        // Ensure title and details exist
        title: doc.title || doc.label || doc.name,
        details: doc.details || doc.description,
        label: doc.label || doc.title || doc.name
      };

      return normalized;
    }).filter(Boolean); // Remove null entries

    return NextResponse.json(normalizedDocuments, { status: 200 });
  } catch (error) {
    console.error('Error in GET /api/mapData:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}

function getRandomBerlinLocation() {
  return {
    lat: 52.52 + (Math.random() - 0.5) * 0.1,
    lon: 13.405 + (Math.random() - 0.5) * 0.1
  };
}

function generateClusterPoints(center: { lat: number; lon: number }, count: number): Array<{ lat: number; lon: number }> {
  const points: Array<{ lat: number; lon: number }> = [];
  for (let i = 0; i < count; i++) {
    points.push({
      lat: center.lat + (Math.random() - 0.5) * 0.01,
      lon: center.lon + (Math.random() - 0.5) * 0.01
    });
  }
  return points;
}