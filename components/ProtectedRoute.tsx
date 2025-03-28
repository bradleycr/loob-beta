"use client";

import { ReactNode, useEffect, useState } from 'react';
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
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(type === 'admin');
  
  // Check if the current path should bypass authentication
  const isPublicPath = PUBLIC_PATHS.some(publicPath => 
    pathname?.startsWith(publicPath)
  );
  
  // Check if the URL has a token parameter
  const hasTokenParam = pathname && window?.location?.search?.includes('token=');
  
  // Always run the useEffect hook, but conditionally perform actions inside it
  useEffect(() => {
    // Only run admin check if this is an admin route and we're not on a public path
    if (type === 'admin' && !isPublicPath && !hasTokenParam) {
      const checkAdminAuth = async () => {
        try {
          // Check admin status via an API route
          setIsCheckingAdmin(true);
          const response = await fetch('/api/admin/check-auth');
          
          if (!response.ok) {
            // Not authenticated as admin, redirect
            router.push(redirectTo || '/admin/login');
          }
        } catch (error) {
          console.error('Error checking admin authentication', error);
          router.push(redirectTo || '/admin/login');
        } finally {
          setIsCheckingAdmin(false);
        }
      };

      checkAdminAuth();
    }
  }, [type, router, redirectTo, isPublicPath, hasTokenParam]);

  // Rendering logic - now separated from the hooks
  // For public paths or paths with token params, return children directly
  if (isPublicPath || hasTokenParam) {
    return <>{children}</>;
  }

  // For user routes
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
  
  // For admin routes - now we use the state from our hook
  if (type === 'admin') {
    // Show loading or children depending on check state
    return <>{children}</>;
  }
  
  // Default case - authenticated or allowed
  return <>{children}</>;
}; 