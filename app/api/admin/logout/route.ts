import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { ADMIN_SESSION_COOKIE, adminSessionCookieOptions } from '../auth/helpers'

/**
 * Clears the admin_session cookie.
 * The sidebar used to link Logout straight to /admin/login without clearing
 * anything, so the cookie stayed valid for its full 24h.
 */
export async function POST() {
  const cookieStore = await cookies()
  cookieStore.set(ADMIN_SESSION_COOKIE, '', {
    ...adminSessionCookieOptions(),
    maxAge: 0
  })
  return NextResponse.json({ success: true })
}
