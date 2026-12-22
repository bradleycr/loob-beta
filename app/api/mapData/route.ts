// mapData/route.ts

import { NextResponse } from 'next/server';
import { getDb, type Collection } from '../../../lib/db/index';
import { connectionId } from '../../../lib/loobrary/connections';

// Initialize AstraDB with your configuration
const astraDb = getDb();

/**
 * Function to get the 'library' collection (or any collection name you prefer)
 */
async function getLoobricateCollection(): Promise<Collection> {
  try {
    // Loobricates live alongside user accounts in the canonical collection.
    return await astraDb.collection('usersandloobricates');
  } catch (error) {
    console.error('Error accessing loobricate collection:', error);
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
const LOOBRICATE_QUERY = {
  $and: [
    {
      $or: [
        { dataType: 'loobricate' },
        { type: 'Loobricate' },
        { isLoobricate: true }
      ]
    },
    { name: { $exists: true, $ne: '' } }
  ]
};

function isLoobricateDoc(doc: any): boolean {
  return (
    doc?.dataType === 'loobricate' ||
    doc?.type === 'Loobricate' ||
    doc?.isLoobricate === true
  );
}

function parseConnectedIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.map((item) => connectionId(item)).filter(Boolean);
  } catch (e) {
    console.error('Error parsing connectedLoobricates:', e);
    return [];
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const loobricateCollection = await getLoobricateCollection();

    // Handle loobricate-specific request
    if (url.searchParams.get('type') === 'loobricate') {
      const loobricates = await loobricateCollection.find(LOOBRICATE_QUERY).toArray();
      return NextResponse.json(loobricates, { status: 200 });
    }

    const loobricateParam = url.searchParams.get('loobricate');
    const connectedLoobricateIds = parseConnectedIds(
      url.searchParams.get('connectedLoobricates')
    );

    let entries: any[] = [];
    try {
      const entriesCollection = await astraDb.collection('entries');
      entries = await (
        await entriesCollection.find({ dataType: 'userEntry' })
      ).toArray();
    } catch (error) {
      console.error('Error reading entries for mapData:', error);
    }

    const filteredEntries = entries.filter((entry: any) => {
      const entryLoobricates: string[] = [
        ...(Array.isArray(entry.loobricates) ? entry.loobricates : []),
        ...(entry.loobricateId ? [entry.loobricateId] : []),
      ].map((value) => connectionId(value));
      if (connectedLoobricateIds.length > 0) {
        return entryLoobricates.some((id) => connectedLoobricateIds.includes(id));
      }
      if (loobricateParam) {
        return entryLoobricates.includes(loobricateParam);
      }
      return true;
    });

    let loobricates = await loobricateCollection.find(LOOBRICATE_QUERY).toArray();
    if (connectedLoobricateIds.length > 0) {
      const wanted = new Set(connectedLoobricateIds);
      loobricates = loobricates.filter((doc: any) =>
        wanted.has(String(doc._id ?? doc.id ?? ''))
      );
    }

    const documents = [...filteredEntries, ...loobricates];

    // Normalize data and ensure proper type assignment
    const normalizedDocuments = documents.map(doc => {
      const isLoob = isLoobricateDoc(doc);
      // Skip documents without required fields
      if (isLoob && !doc.name) return null;

      // Ensure the type field is properly capitalized and matches our constants
      let normalizedType = isLoob
        ? "Loobricate"
        : doc.type || doc.offeringType || "Unknown";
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