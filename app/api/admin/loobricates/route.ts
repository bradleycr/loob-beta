import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminSession, getUsersCollection } from '../auth/helpers'

export async function GET(request: NextRequest) {
  try {
    await verifyAdminSession(request)
    
    const collection = await getUsersCollection()
    
    // Get all loobricates
    const loobricates = await collection.find({
      dataType: 'loobricate'
    }).toArray()

    return NextResponse.json({
      loobricates,
      total: loobricates.length
    })
  } catch (error) {
    console.error('Error fetching loobricates:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'An error occurred' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
} 