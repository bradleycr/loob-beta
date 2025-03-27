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
  const { isAuthenticated, isAnonymous, authReady, isLoading } = useAuth();
  const { shouldShowSplash } = useAuthPaths();
  
  // Local state
  const [showLogin, setShowLogin] = useState(false);
  const [isStabilized, setIsStabilized] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  
  // Keep track of previous auth state to detect changes
  const prevAuthState = useRef({ isAuthenticated, isAnonymous });
  
  // Determine login screen visibility based on auth state
  const evaluateLoginVisibility = useCallback(() => {
    // Skip if not ready yet
    if (!authReady || !isStabilized) {
      return;
    }
    
    // Core logic: show login screen for unauthenticated users on protected routes
    const needsLogin = shouldShowSplash && !isAuthenticated && !(allowAnonymous && isAnonymous);
    
    console.log(`[AuthGuard ${instanceId.current}] Evaluating login visibility:`, {
      shouldShowSplash,
      isAuthenticated,
      isAnonymous,
      allowAnonymous,
      needsLogin,
      showLogin,
      prevAuthState: prevAuthState.current
    });
    
    // Only update state if it's different
    if (showLogin !== needsLogin) {
      console.log(`[AuthGuard ${instanceId.current}] Changing login visibility to: ${needsLogin}`);
      
      // If transitioning away from login, set transitioning state
      if (showLogin && !needsLogin) {
        setIsTransitioning(true);
        
        // Add a small delay to ensure state is fully updated
        setTimeout(() => {
          setShowLogin(false);
          
          // Clear transitioning state after animation completes
          setTimeout(() => {
            setIsTransitioning(false);
          }, 600);
        }, 100);
      } else {
        // Immediately show login screen
        setShowLogin(needsLogin);
      }
    }
  }, [authReady, isStabilized, shouldShowSplash, isAuthenticated, isAnonymous, allowAnonymous, showLogin, instanceId]);
  
  // Track auth state changes
  useEffect(() => {
    // Check if auth state has changed
    const authChanged = 
      prevAuthState.current.isAuthenticated !== isAuthenticated || 
      prevAuthState.current.isAnonymous !== isAnonymous;
    
    if (authChanged) {
      console.log(`[AuthGuard ${instanceId.current}] Auth state changed:`, {
        previous: prevAuthState.current,
        current: { isAuthenticated, isAnonymous }
      });
      
      // Update reference
      prevAuthState.current = { isAuthenticated, isAnonymous };
      
      // If we're transitioning from anonymous to authenticated, ensure login screen is hidden
      if (!isAnonymous && prevAuthState.current.isAnonymous) {
        setShowLogin(false);
      }
    }
    
    // Delay evaluation for state to stabilize
    if (!isStabilized) {
      const timer = setTimeout(() => {
        console.log(`[AuthGuard ${instanceId.current}] Component stabilized`);
        setIsStabilized(true);
      }, 100);
      
      return () => clearTimeout(timer);
    }
    
    // Re-evaluate login screen visibility
    evaluateLoginVisibility();
  }, [isAuthenticated, authReady, isStabilized, evaluateLoginVisibility, instanceId]);
  
  // Handle login screen completion
  const handleLoginComplete = useCallback(() => {
    console.log(`[AuthGuard ${instanceId.current}] Login screen completed`);
    
    // Use transition state for smoother UI
    setIsTransitioning(true);
    
    // Add a small delay to ensure state is fully updated
    setTimeout(() => {
      setShowLogin(false);
      
      // Clear transition state after animation completes
      setTimeout(() => {
        setIsTransitioning(false);
      }, 600);
    }, 100);
  }, [instanceId]);
  
  // Early return for server-side rendering
  if (typeof window === 'undefined') {
    return <div className="min-h-screen bg-background-primary"></div>;
  }
  
  // Show loading state during transitions or while initializing
  if (!authReady || isLoading || !isStabilized || isTransitioning) {
    console.log(`[AuthGuard ${instanceId.current}] Showing loading indicator:`, { 
      authReady, 
      isLoading, 
      isStabilized,
      isTransitioning
    });
    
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
    try {
      return <LoginScreen onComplete={handleLoginComplete} />;
    } catch (error) {
      console.error(`[AuthGuard ${instanceId.current}] Error rendering LoginScreen:`, error);
      // Fallback to default children if login screen fails
      return <>{children}</>;
    }
  }
  
  // User is authenticated or route doesn't require authentication
  console.log(`[AuthGuard ${instanceId.current}] Rendering protected content`);
  return <>{children}</>;
}; 