"use client";

import { ReactNode, useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '../hooks/useAuth';
import { SplashScreen } from './SplashScreen';

// Paths that should bypass authentication
const PUBLIC_PATHS = [
  '/reset-password',
  '/telegram-login',
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/admin/login',
  '/api/',
  '/_next',
];

type AuthWrapperProps = {
  children: ReactNode;
};

/**
 * Global authentication wrapper component
 * This can be used at the app level to handle authentication for all routes
 */
export const AuthWrapper = ({ children }: AuthWrapperProps) => {
  const { isAuthenticated, isAnonymous } = useAuth();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [showSplash, setShowSplash] = useState(false);
  
  // On first render, determine if we should show the splash screen
  useEffect(() => {
    // Don't show anything during SSR
    if (typeof window === 'undefined') return;
    
    // Check if the current path should bypass authentication
    const isPublicPath = PUBLIC_PATHS.some(publicPath => 
      pathname?.startsWith(publicPath)
    );
    
    // Check if the URL has a token parameter
    const hasToken = searchParams?.has('token');
    
    // If admin path, let the admin routes handle their own auth
    const isAdminPath = pathname?.startsWith('/admin');
    
    // Only show splash screen for protected routes and only if not authenticated
    const needsSplash = !isPublicPath && !hasToken && !isAdminPath && !isAuthenticated && !isAnonymous;
    
    setShowSplash(needsSplash);
  }, [pathname, searchParams, isAuthenticated, isAnonymous]);
  
  // If we need to show the splash screen, render it
  if (showSplash) {
    return <SplashScreen />;
  }
  
  // Otherwise, render the children
  return <>{children}</>;
}; 