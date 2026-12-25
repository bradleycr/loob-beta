import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '../../../../lib/db/index'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import { ADMIN_SESSION_COOKIE, adminSessionCookieOptions, createAdminSessionToken } from './helpers'

const astraDb = getDb()

// Utility function for handling errors
const handleError = (message: string, status: number, code: string = '') => {
  console.error(`[ERROR]: ${message}`)
  return NextResponse.json({ error: message, code }, { status })
}

async function getUsersCollection() {
  try {
    return await astraDb.collection('usersandloobricates')
  } catch (error) {
    console.error('Error accessing users collection:', error)
    throw new Error('Database connection failed.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { username, password } = await request.json()

    if (!username || !password) {
      return handleError('Missing username or password.', 400, 'missing_fields')
    }

    const usersCollection = await getUsersCollection()

    // Find admin user
    const user = await usersCollection.findOne({
      pseudonym: username.trim(),
      dataType: 'userAccount',
      isAdmin: true
    })

    if (!user || !user.password) {
      return handleError('Invalid credentials or not an admin user.', 401, 'invalid_credentials')
    }

    const passwordMatch = await bcrypt.compare(password, user.password)

    if (!passwordMatch) {
      return handleError('Invalid credentials.', 401, 'invalid_credentials')
    }

    // Set signed admin session cookie (see helpers.ts)
    const cookieStore = await cookies()
    cookieStore.set(ADMIN_SESSION_COOKIE, createAdminSessionToken(user._id), adminSessionCookieOptions())

    return NextResponse.json({
      success: true,
      user: {
        id: user._id,
        pseudonym: user.pseudonym,
        email: user.email,
        role: 'admin'
      }
    })
  } catch (error) {
    console.error('Login error:', error)
    return handleError('An error occurred during login.', 500, 'server_error')
  }
}
