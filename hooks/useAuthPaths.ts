import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

// Define paths that should always bypass authentication
const PUBLIC_PATHS = [
  '/reset-password',
  '/telegram-login',
  '/auth',
  '/api',
  '/_next',
  '/favicon.ico',
  '/admin/login'
];

/**
 * Custom hook to determine if the current path should show authentication screens
 * 
 * @returns Object with auth-related path checks
 */
export const useAuthPaths = () => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isInitialized, setIsInitialized] = useState(false);
  
  // Set initialized after first client-side render
  useEffect(() => {
    setIsInitialized(true);
  }, []);
  
  // Check if the current path should bypass authentication
  const isPublicPath = PUBLIC_PATHS.some(publicPath => 
    pathname?.startsWith(publicPath)
  );
  
  // Check if URL has a token parameter (e.g., for password reset)
  const hasTokenParam = searchParams?.has('token');
  
  // Admin paths handle their own authentication
  const isAdminPath = pathname?.startsWith('/admin');
  
  // Check if this path needs authentication
  const requiresAuth = !isPublicPath && !hasTokenParam && !isAdminPath;
  
  // Check if we should show the splash screen
  // - Only show after initialization (client-side)
  // - Only for paths that require authentication
  const shouldShowSplash = isInitialized && requiresAuth;
  
  return {
    isPublicPath,
    hasTokenParam,
    isAdminPath,
    requiresAuth,
    shouldShowSplash,
    isInitialized
  };
}; 