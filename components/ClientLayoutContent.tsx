"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { usePathname } from 'next/navigation'; 
import { createBrowserClient } from '@supabase/ssr';
import { ModalProvider } from "./ModalContext";
import { AuthWrapper } from './AuthWrapper';
import { useAuth } from '../hooks/useAuth';
import { AppSplash } from './AppSplash';
import { AuthDebugTools } from './AuthDebugTools';
import { AuthDebug } from './AuthDebug';

// Counter for debug purposes
let instanceCounter = 0;

/**
 * Client-side layout content component
 * This handles all client-side aspects of the layout, including authentication
 */
export const ClientLayoutContent = ({ children }: { children: React.ReactNode }) => {
  // Create unique instance ID for tracking
  const instanceId = useRef(`client-layout-${++instanceCounter}`);
  console.log(`[ClientLayout ${instanceId.current}] Initializing`);
  
  // Get auth state to coordinate loading
  const { authReady } = useAuth();
  
  // Component state
  const [isMounted, setIsMounted] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [startupError, setStartupError] = useState<Error | null>(null);
  const [stableAuthState, setStableAuthState] = useState(false);
  const [showInitialSplash, setShowInitialSplash] = useState(true);
  
  // Get current pathname for routing context
  const pathname = usePathname();
  
  console.log(`[ClientLayout ${instanceId.current}] Rendering with pathname: ${pathname}`);
  console.log(`[ClientLayout ${instanceId.current}] Auth state: ${authReady ? 'ready' : 'not ready'}`);
  
  // Initialize Supabase client
  let supabase;
  try {
    supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    console.log(`[ClientLayout ${instanceId.current}] Supabase client initialized`);
  } catch (error) {
    console.error(`[ClientLayout ${instanceId.current}] Error initializing Supabase client:`, error);
    // Continue anyway - Supabase might not be critical for the core app
  }

  // Handle when initial splash screen completes
  const handleSplashComplete = () => {
    console.log(`[ClientLayout ${instanceId.current}] Initial splash complete`);
    setShowInitialSplash(false);
  };

  // Setup error boundary for unexpected errors
  const ErrorFallback = ({ error }: { error: Error }) => (
    <div className="min-h-screen bg-background-primary flex items-center justify-center">
      <div className="bg-red-900/20 border border-red-500 rounded-lg p-6 max-w-md mx-auto text-center">
        <h2 className="text-red-300 text-lg font-bold mb-2">Something went wrong</h2>
        <p className="text-gray-200 mb-4">{error.message}</p>
        <div className="text-gray-400 text-xs mb-4 overflow-auto max-h-32 bg-black/30 p-2 rounded">
          {error.stack?.split('\n').map((line, i) => <div key={i}>{line}</div>)}
        </div>
        <button 
          onClick={() => window.location.reload()}
          className="bg-pink-700 hover:bg-pink-600 text-white py-2 px-4 rounded transition-colors"
        >
          Reload App
        </button>
      </div>
    </div>
  );

  // Initialize client-side state and handle viewport
  useEffect(() => {
    console.log(`[ClientLayout ${instanceId.current}] Component mounted`);
    try {
      // Set mounted state to trigger client-side rendering
      setIsMounted(true);
      
      // Check for ongoing login redirects and bypass splash screen
      if (typeof window !== 'undefined') {
        const isRedirecting = sessionStorage.getItem('isRedirecting') === 'true';
        if (isRedirecting) {
          console.log(`[ClientLayout ${instanceId.current}] Detected login redirect, bypassing splash`);
          // Clean up the redirect flag to prevent future issues
          sessionStorage.removeItem('isRedirecting'); 
          // Skip splash screen
          setShowInitialSplash(false);
        }
      }
      
      // Function to set correct viewport height for mobile devices
      const setViewportHeight = () => {
        requestAnimationFrame(() => {
          try {
            const vh = window.innerHeight * 0.01;
            document.documentElement.style.setProperty('--vh', `${vh}px`);
          } catch (error) {
            console.error(`[ClientLayout ${instanceId.current}] Error setting viewport height:`, error);
          }
        });
      };
      
      // Set viewport height and listen for resize events
      setViewportHeight();
      window.addEventListener('resize', setViewportHeight);
      
      // Cleanup function
      return () => {
        console.log(`[ClientLayout ${instanceId.current}] Component unmounting`);
        window.removeEventListener('resize', setViewportHeight);
      };
    } catch (error) {
      console.error(`[ClientLayout ${instanceId.current}] Error in mount effect:`, error);
      setStartupError(error instanceof Error ? error : new Error(String(error)));
    }
  }, [instanceId]);

  // Coordinate auth state with component readiness
  useEffect(() => {
    if (!isMounted) return;
    
    console.log(`[ClientLayout ${instanceId.current}] Auth state updated:`, {
      authReady,
      stableAuthState,
      isReady,
      showInitialSplash
    });
    
    // Once auth is ready, mark stable after a brief delay to ensure we have valid state
    if (authReady && !stableAuthState) {
      console.log(`[ClientLayout ${instanceId.current}] Auth ready, stabilizing...`);
      const stabilizeTimer = setTimeout(() => {
        console.log(`[ClientLayout ${instanceId.current}] Auth state stabilized`);
        setStableAuthState(true);
      }, 200);
      
      return () => clearTimeout(stabilizeTimer);
    }
    
    // Once auth is stable and splash is complete, mark component as ready
    if (stableAuthState && !showInitialSplash && !isReady) {
      console.log(`[ClientLayout ${instanceId.current}] Auth stable and splash complete, setting component ready`);
      const readyTimer = setTimeout(() => {
        console.log(`[ClientLayout ${instanceId.current}] Component ready for interaction`);
        setIsReady(true);
      }, 150);
      
      return () => clearTimeout(readyTimer);
    }
  }, [authReady, isMounted, stableAuthState, isReady, showInitialSplash, instanceId]);

  // Handle any initialization errors
  if (startupError) {
    console.error(`[ClientLayout ${instanceId.current}] Rendering error fallback:`, startupError);
    return <ErrorFallback error={startupError} />;
  }

  // Don't render anything during SSR to avoid hydration issues
  if (!isMounted) {
    return <div className="min-h-screen bg-background-primary"></div>;
  }

  // Show initial app splash screen
  if (showInitialSplash) {
    return (
      <AppSplash 
        onComplete={() => {
          console.log(`[ClientLayout ${instanceId.current}] AppSplash complete, proceeding to main app`);
          setShowInitialSplash(false);
        }}
        duration={1500} // Slightly shorter duration for better UX
      />
    );
  }

  // Show a minimal loading state until the app is ready for interaction
  if (!isReady) {
    return (
      <div className="min-h-screen bg-background-primary flex items-center justify-center">
        <div className="text-center">
          <div className="animate-pulse text-2xl text-pink-300 mb-2">●●●</div>
          <p className="text-gray-400">Loading app...</p>
        </div>
      </div>
    );
  }

  console.log(`[ClientLayout ${instanceId.current}] Ready, rendering with AuthWrapper`);
  
  // Render the application with error handling
  try {
    return (
      <div className="client-layout-content flex flex-col min-h-screen mounted">
        {/* Use Suspense for better loading performance */}
        <Suspense fallback={
          <div className="min-h-screen bg-background-primary flex items-center justify-center">
            <div className="text-center animate-pulse">Loading...</div>
          </div>
        }>
          {/* Wrap everything in the authentication wrapper */}
          <AuthWrapper>
            {/* Modal provider for app-wide modals */}
            <ModalProvider>
              {children}
            </ModalProvider>
            {/* Add the debug tools component */}
            <AuthDebugTools />
            {/* Add our new auth debug component */}
            <AuthDebug />
          </AuthWrapper>
        </Suspense>
      </div>
    );
  } catch (error) {
    console.error(`[ClientLayout ${instanceId.current}] Render error:`, error);
    return <ErrorFallback error={error instanceof Error ? error : new Error(String(error))} />;
  }
}; 