import { NextRequest } from 'next/server'
import { getDb } from '../../../../lib/db/index';const astraDb = getDb()

export async function verifyAdminSession(request: NextRequest) {
  const adminSession = request.cookies.get('admin_session')?.value
  if (!adminSession) {
    throw new Error('Unauthorized')
  }

  const usersCollection = await astraDb.collection('usersandloobricates')
  const user = await usersCollection.findOne({
    _id: adminSession,
    dataType: 'userAccount',
    isAdmin: true
  })

  if (!user) {
    throw new Error('Unauthorized')
  }

  return user
}

export async function getUsersCollection() {
  try {
    return await astraDb.collection('usersandloobricates')
  } catch (error) {
    console.error('Error accessing users collection:', error)
    throw new Error('Database connection failed.')
  }
} 