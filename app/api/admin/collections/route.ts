import { NextRequest, NextResponse } from 'next/server'
import { AstraDB } from "@datastax/astra-db-ts"
import { getToken } from 'next-auth/jwt'

// Initialize AstraDB
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
)

// Helper function to verify admin access
async function verifyAdminAccess(request: NextRequest) {
  const token = await getToken({ req: request })
  if (!token || token.role !== 'admin') {
    throw new Error('Unauthorized')
  }
}

export async function GET(request: NextRequest) {
  try {
    await verifyAdminAccess(request)

    // Get list of collections
    const collections = await astraDb.collection()
    
    // Get count and size for each collection
    const collectionsWithStats = await Promise.all(
      collections.map(async (collection) => {
        const col = await astraDb.collection(collection.name)
        const count = await col.count({})
        
        // Note: Size is approximate
        const size = count * 1024 // Assuming average document size of 1KB
        
        return {
          name: collection.name,
          count,
          size
        }
      })
    )

    return NextResponse.json(collectionsWithStats)
  } catch (error) {
    console.error('Error fetching collections:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'An error occurred' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    await verifyAdminAccess(request)
    
    const { name, options } = await request.json()
    
    if (!name) {
      return NextResponse.json(
        { error: 'Collection name is required' },
        { status: 400 }
      )
    }

    await astraDb.createCollection(name, options)
    
    return NextResponse.json({ message: 'Collection created successfully' })
  } catch (error) {
    console.error('Error creating collection:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'An error occurred' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}

// Migration script to fix loobricate flags
async function fixLoobricateFlags() {
  const collection = await astraDb.collection('usersandloobricates');
  
  // Find all documents that should be loobricates
  const docs = await collection.find({
    dataType: 'loobricate',
    isLoobricate: { $ne: true }
  }).toArray();

  // Batch update
  const updates = docs.map(doc => ({
    updateOne: {
      filter: { _id: doc._id },
      update: { $set: { isLoobricate: true } }
    }
  }));

  await collection.bulkWrite(updates);
}

// Add this endpoint to run the migration
export async function PATCH(request: NextRequest) {
  try {
    await verifyAdminAccess(request);
    
    // Run the migration
    await fixLoobricateFlags();
    
    return NextResponse.json({ 
      message: 'Loobricate flags updated successfully' 
    });
  } catch (error) {
    console.error('Migration error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Migration failed' },
      { status: 500 }
    );
  }
} 