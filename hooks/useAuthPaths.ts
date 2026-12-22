import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';

// Define paths that should always bypass authentication
const PUBLIC_PATHS = [
  '/reset-password',
  '/telegram-login',
  '/auth',
  '/api',
  '/_next',
  '/favicon.ico',
  '/admin/login',
  '/api/omi-auth',
  '/api/omi-webhook',
  '/api/omi-setup-complete'
];

// Debug counter to track hook instances
let pathsHookCount = 0;

/**
 * Custom hook to determine if the current path should show authentication screens
 * 
 * @returns Object with auth-related path checks
 */
export const useAuthPaths = () => {
  const instanceId = useRef(`auth-paths-${++pathsHookCount}`);
  console.log(`[useAuthPaths ${instanceId.current}] Hook initialized`);
  
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isInitialized, setIsInitialized] = useState(false);
  
  // Set initialized after first client-side render
  useEffect(() => {
    console.log(`[useAuthPaths ${instanceId.current}] Setting initialized=true`);
    setIsInitialized(true);
    
    return () => {
      console.log(`[useAuthPaths ${instanceId.current}] Cleanup`);
    };
  }, [instanceId]);
  
  // Check if the current path should bypass authentication
  const isPublicPath = PUBLIC_PATHS.some(publicPath => 
    pathname?.startsWith(publicPath)
  );
  
  // Check if URL has a token parameter (e.g., for legacy reset links)
  const hasTokenParam = searchParams?.has('token');
  
  // Admin paths handle their own authentication
  const isAdminPath = pathname?.startsWith('/admin');
  
  // Check if this path needs authentication
  const requiresAuth = !isPublicPath && !hasTokenParam && !isAdminPath;
  
  // Check if we should show the splash screen
  // - Only show after initialization (client-side)
  // - Only for paths that require authentication
  const shouldShowSplash = isInitialized && requiresAuth;
  
  console.log(`[useAuthPaths ${instanceId.current}] Current path state:`, {
    pathname,
    isPublicPath,
    hasTokenParam,
    isAdminPath,
    requiresAuth,
    shouldShowSplash,
    isInitialized
  });
  
  return {
    isPublicPath,
    hasTokenParam,
    isAdminPath,
    requiresAuth,
    shouldShowSplash,
    isInitialized
  };
}; 