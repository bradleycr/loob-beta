import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

/**
 * API Route to check admin authentication status
 * Used by the ProtectedRoute component for admin routes
 */
export async function GET() {
  const cookieStore = await cookies();
  const adminSession = cookieStore.get('admin_session')?.value;
  
  if (!adminSession) {
    return NextResponse.json(
      { authenticated: false, message: 'Not authenticated' },
      { status: 401 }
    );
  }
  
  // Additional validation can be added here (e.g., checking token validity)
  
  return NextResponse.json(
    { authenticated: true },
    { status: 200 }
  );
} 