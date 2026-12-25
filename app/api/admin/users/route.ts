import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminSession, getUsersCollection } from '../auth/helpers'

const DEFAULT_LIMIT = 10
const MAX_LIMIT = 100

export async function GET(request: NextRequest) {
  try {
    await verifyAdminSession(request)

    const collection = await getUsersCollection()
    const { searchParams } = new URL(request.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
    const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(searchParams.get('limit') || String(DEFAULT_LIMIT), 10) || DEFAULT_LIMIT))

    // Paginate in memory to match the loobricates admin route and keep the
    // database cursor API surface small.
    const users = await collection.find({
      dataType: 'userAccount'
    }).toArray()

    // Remove sensitive data
    const safeUsers = users.map(user => {
      const { password, ...safeUser } = user
      return safeUser
    })

    const total = safeUsers.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const safePage = Math.min(page, totalPages)
    const pageUsers = safeUsers.slice((safePage - 1) * limit, safePage * limit)

    return NextResponse.json({
      users: pageUsers,
      total,
      pagination: {
        total,
        page: safePage,
        limit,
        totalPages
      }
    })
  } catch (error) {
    console.error('Error fetching users:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'An error occurred' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}

export async function POST() {
  return NextResponse.json({ message: 'Not implemented' }, { status: 501 });
}
