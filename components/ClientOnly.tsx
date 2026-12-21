'use client';

import React, { useState, useEffect, ReactNode } from 'react';

interface ClientOnlyProps {
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * ClientOnly component ensures that children are only rendered on the client side
 * This is useful for components that use browser APIs or need to be excluded from SSR
 * 
 * @param {ReactNode} children - Components to render only on the client
 * @param {ReactNode} fallback - Optional fallback to show during SSR
 * @returns {JSX.Element | null} - The rendered component or null during SSR
 */
export const ClientOnly = ({ 
  children, 
  fallback = null 
}: ClientOnlyProps): React.JSX.Element | null => {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return fallback ? <>{fallback}</> : null;
  }

  return <>{children}</>;
};

export default ClientOnly; 