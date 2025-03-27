"use client";

import { ReactNode, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '../hooks/useAuth';
import { LoginScreen } from './LoginScreen';

type ProtectedRouteProps = {
  children: ReactNode;
  type?: 'user' | 'admin'; // Default is 'user'
  allowAnonymous?: boolean; // Default is false
  redirectTo?: string; // Redirect path if not authenticated
};

// Paths that should bypass authentication
const PUBLIC_PATHS = [
  '/reset-password',
  '/telegram-login',
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/api/omi-auth',
  '/api/omi-webhook'
];

/**
 * Protected route component that handles authentication checks
 * Replaces middleware for client-side route protection
 */
export const ProtectedRoute = ({
  children,
  type = 'user',
  allowAnonymous = false,
  redirectTo,
}: ProtectedRouteProps) => {
  const { isAuthenticated, isAnonymous } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  
  // Check if the current path should bypass authentication
  const isPublicPath = PUBLIC_PATHS.some(publicPath => 
    pathname?.startsWith(publicPath)
  );
  
  // Check if the URL has a token parameter
  const hasTokenParam = pathname && window?.location?.search?.includes('token=');
  
  // If this is a public path or has a token parameter, skip authentication
  if (isPublicPath || hasTokenParam) {
    return <>{children}</>;
  }

  // For admin routes, we'll check the cookie on page load with a useEffect
  useEffect(() => {
    // Only run admin check if this is an admin route
    if (type === 'admin') {
      const checkAdminAuth = async () => {
        try {
          // Check admin status via an API route
          const response = await fetch('/api/admin/check-auth');
          if (!response.ok) {
            // Not authenticated as admin, redirect
            router.push(redirectTo || '/admin/login');
          }
        } catch (error) {
          console.error('Error checking admin authentication', error);
          router.push(redirectTo || '/admin/login');
        }
      };

      checkAdminAuth();
    }
  }, [type, router, redirectTo]);

  // For user routes, use the client-side auth state
  if (type === 'user') {
    // Allow anonymous users if specified
    if (allowAnonymous && (isAuthenticated || isAnonymous)) {
      return <>{children}</>;
    }
    
    // If anonymous not allowed, require authenticated
    if (!allowAnonymous && !isAuthenticated) {
      // Show login screen instead of redirecting
      return <LoginScreen />;
    }
  }
  
  // Admin routes are handled by the useEffect redirect
  // This is a fallback to prevent flashing of content
  if (type === 'admin') {
    // Optimistically render children assuming the useEffect will handle redirect
    return <>{children}</>;
  }
  
  // Default case - authenticated or allowed
  return <>{children}</>;
}; 