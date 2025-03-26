"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from 'next/navigation'; 
import { createBrowserClient } from '@supabase/ssr';
import { ModalProvider } from "./ModalContext";
import { AuthWrapper } from './AuthWrapper';

/**
 * Client-side layout content component
 * This handles all client-side aspects of the layout, including authentication
 */
export const ClientLayoutContent = ({ children }: { children: React.ReactNode }) => {
  const [isMounted, setIsMounted] = useState(false);
  const pathname = usePathname();
  
  // Initialize Supabase client
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    // Set mounted state to trigger client-side rendering
    setIsMounted(true);
    
    // Set correct viewport height for mobile devices
    const setViewportHeight = () => {
      requestAnimationFrame(() => {
        const vh = window.innerHeight * 0.01;
        document.documentElement.style.setProperty('--vh', `${vh}px`);
      });
    };
    
    setViewportHeight();
    window.addEventListener('resize', setViewportHeight);
    
    return () => window.removeEventListener('resize', setViewportHeight);
  }, []);

  // Don't render anything during SSR to avoid hydration issues
  if (!isMounted) {
    return <div className="min-h-screen bg-background-primary"></div>;
  }

  return (
    <div className={`client-layout-content flex flex-col min-h-screen ${isMounted ? 'mounted' : ''}`}>
      {/* Wrap everything in the authentication wrapper */}
      <AuthWrapper>
        {/* Modal provider for app-wide modals */}
        <ModalProvider>
          {children}
        </ModalProvider>
      </AuthWrapper>
    </div>
  );
}; 