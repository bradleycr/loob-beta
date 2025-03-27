"use client";

import { ReactNode, useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useAuthPaths } from '../hooks/useAuthPaths';
import { LoginScreen } from './LoginScreen';

// Debug counter to track component instances
let guardInstanceCounter = 0;

/**
 * AuthGuard component that protects content with authentication
 * Shows LoginScreen for unauthenticated users on protected routes
 */
export const AuthGuard = ({
  children,
  allowAnonymous = false
}: {
  children: ReactNode;
  allowAnonymous?: boolean;
}) => {
  const instanceId = useRef(`auth-guard-${++guardInstanceCounter}`);
  console.log(`[AuthGuard ${instanceId.current}] Rendering`);
  
  // Get auth state
  const { isAuthenticated, isAnonymous, authReady, isLoading, refreshAuthState } = useAuth();
  const { shouldShowSplash } = useAuthPaths();
  
  // Simplified state management
  const [showLogin, setShowLogin] = useState(false);
  
  // Determine login screen visibility based on auth state
  useEffect(() => {
    if (!authReady) return;
    
    const needsLogin = shouldShowSplash && !isAuthenticated && !(allowAnonymous && isAnonymous);
    
    console.log(`[AuthGuard ${instanceId.current}] Auth state changed:`, {
      shouldShowSplash,
      isAuthenticated,
      isAnonymous,
      allowAnonymous,
      needsLogin
    });
    
    setShowLogin(needsLogin);
  }, [authReady, shouldShowSplash, isAuthenticated, isAnonymous, allowAnonymous, instanceId]);
  
  // Handle login screen completion
  const handleLoginComplete = useCallback((username?: string, password?: string) => {
    console.log(`[AuthGuard ${instanceId.current}] Login screen completed`);
    
    // We set showLogin to false immediately to improve user experience
    setShowLogin(false);
    
    // Give more time for the login API and data fetch to complete
    setTimeout(() => {
      if (refreshAuthState) {
        console.log(`[AuthGuard ${instanceId.current}] Refreshing auth state after login`);
        refreshAuthState().then(success => {
          if (!success) {
            console.warn(`[AuthGuard ${instanceId.current}] Auth state refresh failed, will retry`);
            // Retry once more after a delay
            setTimeout(() => refreshAuthState(), 500);
          }
        }).catch(err => {
          console.error(`[AuthGuard ${instanceId.current}] Error refreshing auth state:`, err);
        });
      }
    }, 300); // Longer delay to ensure API calls complete
  }, [instanceId, refreshAuthState]);
  
  // Early return for server-side rendering
  if (typeof window === 'undefined') {
    return <div className="min-h-screen bg-background-primary"></div>;
  }
  
  // Show loading state while initializing
  if (!authReady || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background-primary">
        <div className="text-center">
          <div className="animate-pulse text-2xl text-pink-300 mb-2">●●●</div>
          <p className="text-gray-400">Loading...</p>
        </div>
      </div>
    );
  }
  
  // Show login screen if needed
  if (showLogin) {
    console.log(`[AuthGuard ${instanceId.current}] Showing login screen`);
    return <LoginScreen onComplete={handleLoginComplete} />;
  }
  
  // User is authenticated or route doesn't require authentication
  console.log(`[AuthGuard ${instanceId.current}] Rendering protected content`);
  return <>{children}</>;
}; 