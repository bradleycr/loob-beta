import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSession } from '../auth/helpers';

/**
 * API Route to check admin authentication status
 * Used by the ProtectedRoute component for admin routes.
 * Verifies the session cookie against the admin user record rather than
 * trusting the presence of the cookie alone.
 */
export async function GET(request: NextRequest) {
  try {
    const admin = await verifyAdminSession(request);
    return NextResponse.json(
      { authenticated: true, admin: { id: admin._id, pseudonym: admin.pseudonym } },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { authenticated: false, message: 'Not authenticated' },
      { status: 401 }
    );
  }
}
