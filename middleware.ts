import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// This middleware runs on both edge and Node.js runtimes
export async function middleware(request: NextRequest) {
  // During server-side runs such as build time, skip handling API routes
  // to prevent browser-specific code from executing
  if (process.env.NODE_ENV === 'production' &&
      !globalThis.window &&
      (request.nextUrl.pathname.startsWith('/api/') ||
      request.nextUrl.pathname.includes('/api/auth'))) {
    console.log('Skipping API route in middleware during SSR/SSG:', request.nextUrl.pathname);
    return NextResponse.next();
  }

  try {
    const pathname = request.nextUrl.pathname;
    
    // Serve static 404 page for non-existent routes that aren't API requests
    if (!pathname.startsWith('/api/') && pathname !== '/404') {
      // Check if path might be valid before 404
      // This is just a basic check, you may need to enhance with your app structure
      const staticPaths = [
        '/',
        '/about',
        '/admin',
        '/reset-password',
        '/telegram-login'
      ];
      
      // If no static path matches and it doesn't start with a valid path prefix
      const hasValidPrefix = staticPaths.some(path => 
        pathname === path || pathname.startsWith(`${path}/`)
      );
      
      if (!hasValidPrefix) {
        // For production, use a 404 check
        try {
          // Try fetch the path server-side to see if it exists
          const url = new URL(pathname, request.nextUrl.origin);
          const response = await fetch(url.toString(), {
            method: 'HEAD',
            headers: {
              'x-middleware-prefetch': '1'
            }
          });
          
          // If the page doesn't exist, serve the 404 page
          if (response.status === 404) {
            const url = request.nextUrl.clone();
            url.pathname = '/404';
            return NextResponse.rewrite(url);
          }
        } catch (error) {
          console.error('Middleware fetch error:', error);
          // Continue with normal flow on error
        }
      }
    }
    
    // Only run on admin routes
    if (pathname.startsWith('/admin')) {
      // Skip middleware for login page
      if (pathname === '/admin/login') {
        return NextResponse.next()
      }

      const adminSession = request.cookies.get('admin_session')?.value

      if (!adminSession) {
        return NextResponse.redirect(new URL('/admin/login', request.url))
      }

      return NextResponse.next()
    }

    return NextResponse.next();
  } catch (error) {
    console.error('Middleware error:', error);
    // Always continue to avoid breaking the application
    return NextResponse.next();
  }
}

export const config = {
  matcher: [
    // Skip all internal paths (_next)
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
}; 