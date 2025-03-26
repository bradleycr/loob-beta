'use client';

import { useEffect, useLayoutEffect } from 'react';

/**
 * This hook provides a safe way to use useLayoutEffect across server and client environments
 * It uses useLayoutEffect in the browser and useEffect during SSR
 * This avoids the React warning about useLayoutEffect in SSR
 */
export const useIsomorphicLayoutEffect = typeof window !== 'undefined' 
  ? useLayoutEffect 
  : useEffect;

export default useIsomorphicLayoutEffect; 