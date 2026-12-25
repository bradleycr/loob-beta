import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminSession, getUsersCollection } from '../auth/helpers'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

export async function GET(request: NextRequest) {
  try {
    await verifyAdminSession(request)

    const collection = await getUsersCollection()
    const { searchParams } = new URL(request.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
    const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(searchParams.get('limit') || String(DEFAULT_LIMIT), 10) || DEFAULT_LIMIT))

    // astra-db-ts 0.1.x cursors have no skip()/limit(), so paginate in memory.
    // Fine for the admin collection sizes involved; revisit if this grows.
    const all = await collection.find({ dataType: 'loobricate' }).toArray()
    const total = all.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const safePage = Math.min(page, totalPages)
    const loobricates = all.slice((safePage - 1) * limit, safePage * limit)

    return NextResponse.json({
      loobricates,
      pagination: {
        total,
        page: safePage,
        limit,
        totalPages
      }
    })
  } catch (error) {
    console.error('Error fetching loobricates:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'An error occurred' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}
