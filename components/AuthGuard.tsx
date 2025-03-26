"use client";

import { ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useAuthPaths } from '../hooks/useAuthPaths';
import { SplashScreen } from './SplashScreen';

type AuthGuardProps = {
  children: ReactNode;
  allowAnonymous?: boolean; // Default is false
};

/**
 * AuthGuard component that protects content with authentication
 * Shows SplashScreen for unauthenticated users on protected routes
 */
export const AuthGuard = ({
  children,
  allowAnonymous = false
}: AuthGuardProps) => {
  const { isAuthenticated, isAnonymous } = useAuth();
  const { shouldShowSplash } = useAuthPaths();
  
  // If route requires authentication and user is not authenticated
  if (shouldShowSplash && !isAuthenticated) {
    // Allow anonymous users if specified
    if (allowAnonymous && isAnonymous) {
      return <>{children}</>;
    }
    
    // Otherwise show splash screen
    return <SplashScreen />;
  }
  
  // User is authenticated or route doesn't require authentication
  return <>{children}</>;
}; 