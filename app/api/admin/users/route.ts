import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminSession, getUsersCollection } from '../auth/helpers'

export async function GET(request: NextRequest) {
  try {
    await verifyAdminSession(request)
    
    const collection = await getUsersCollection()
    
    // Get all users
    const users = await collection.find({
      dataType: 'userAccount'
    }).toArray()

    // Remove sensitive data
    const safeUsers = users.map(user => {
      const { password, ...safeUser } = user
      return safeUser
    })

    return NextResponse.json({
      users: safeUsers,
      total: users.length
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