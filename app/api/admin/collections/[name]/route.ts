import { NextRequest, NextResponse } from 'next/server'
import { AstraDB } from "@datastax/astra-db-ts"
import { getToken } from 'next-auth/jwt'

const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
)

async function verifyAdminAccess(request: NextRequest) {
  const token = await getToken({ req: request })
  if (!token || token.role !== 'admin') {
    throw new Error('Unauthorized')
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    await verifyAdminAccess(request)
    
    const collection = await astraDb.collection(params.name)
    const searchParams = request.nextUrl.searchParams
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const skip = (page - 1) * limit

    // Get documents with pagination
    const documents = await collection.find({})
      .skip(skip)
      .limit(limit)
      .toArray()

    // Get total count
    const total = await collection.count({})

    return NextResponse.json({
      documents,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    })
  } catch (error) {
    console.error(`Error fetching collection ${params.name}:`, error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'An error occurred' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    await verifyAdminAccess(request)
    
    await astraDb.dropCollection(params.name)
    
    return NextResponse.json({ message: 'Collection deleted successfully' })
  } catch (error) {
    console.error(`Error deleting collection ${params.name}:`, error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'An error occurred' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    await verifyAdminAccess(request)
    
    const { documentId, updates } = await request.json()
    
    if (!documentId || !updates) {
      return NextResponse.json(
        { error: 'Document ID and updates are required' },
        { status: 400 }
      )
    }

    const collection = await astraDb.collection(params.name)
    await collection.updateOne(
      { _id: documentId },
      { $set: updates }
    )
    
    return NextResponse.json({ message: 'Document updated successfully' })
  } catch (error) {
    console.error(`Error updating document in collection ${params.name}:`, error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'An error occurred' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
} 