import { NextRequest } from 'next/server'
import { getDb } from '../../../../lib/db/index'
import { createSessionToken, readSessionToken } from '../../../../lib/sessionToken'

const astraDb = getDb()

export const ADMIN_SESSION_COOKIE = 'admin_session'
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 24 // 24 hours

type AdminSessionPayload = {
  adminId?: string
  role?: string
  exp?: number
}

/**
 * Creates the signed value stored in the admin_session cookie.
 * The cookie used to hold the raw users._id; it now holds a signed token
 * so the value cannot be forged from a leaked user id.
 */
export function createAdminSessionToken(adminId: string, now: number = Date.now()): string {
  return createSessionToken(
    { adminId, role: 'admin', exp: now + ADMIN_SESSION_TTL_SECONDS * 1000 },
    now
  )
}

export function adminSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    maxAge: ADMIN_SESSION_TTL_SECONDS,
    path: '/'
  }
}

function extractAdminId(raw: string): string | null {
  const parsed = readSessionToken<AdminSessionPayload>(raw)

  // Admin cookies must always be signed. readSessionToken still accepts
  // unsigned JSON for the old user-session migration window, so explicitly
  // reject legacy tokens here: otherwise anyone could forge an admin cookie
  // by writing {"adminId":"...","role":"admin"} by hand.
  if (!parsed || parsed.legacy || !parsed.session) return null

  const { adminId, role, exp } = parsed.session
  if (role !== 'admin') return null
  if (typeof adminId !== 'string' || adminId.length === 0) return null
  if (typeof exp !== 'number' || !Number.isFinite(exp) || exp <= Date.now()) return null

  return adminId
}

export async function verifyAdminSession(request: NextRequest) {
  const raw = request.cookies.get(ADMIN_SESSION_COOKIE)?.value
  if (!raw) {
    throw new Error('Unauthorized')
  }

  const adminId = extractAdminId(raw)
  if (!adminId) {
    throw new Error('Unauthorized')
  }

  const usersCollection = await astraDb.collection('usersandloobricates')
  const user = await usersCollection.findOne({
    _id: adminId,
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
