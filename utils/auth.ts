import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

/**
 * Helper function to check if a user is authenticated for admin routes
 * Use this in API routes and Server Components
 */
export const isAdminAuthenticated = async () => {
  const cookieStore = await cookies();
  const adminSession = cookieStore.get('admin_session')?.value;
  
  return !!adminSession;
};

/**
 * Helper function for API routes to ensure admin authentication
 * Use this in API routes that need admin protection
 */
export const requireAdminAuth = (req: NextRequest) => {
  const adminSession = req.cookies.get('admin_session')?.value;
  
  if (!adminSession) {
    return NextResponse.json(
      { error: 'Authentication required' },
      { status: 401 }
    );
  }
  
  return null; // Continue if authenticated
};

/**
 * Check for valid password reset token in the URL
 */
export const hasValidResetToken = (url: URL) => {
  return url.searchParams.has('token') && (url.searchParams.get('token')?.length ?? 0) > 10;
};

/**
 * Create a server-side authentication protection for API routes
 * Replaces middleware functionality in a more explicit approach
 *
 * Example usage:
 * 
 * // In your API route
 * export async function GET(req: NextRequest) {
 *   // Check if admin auth is required
 *   const authError = requireAdminAuth(req);
 *   if (authError) return authError;
 *   
 *   // Continue with the authenticated route logic
 *   return NextResponse.json({ success: true });
 * }
 */ 