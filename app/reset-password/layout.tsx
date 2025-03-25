"use client";

import React, { useEffect, useState } from 'react';

export default function ResetPasswordLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [isMounted, setIsMounted] = useState(false);
  
  useEffect(() => {
    setIsMounted(true);
  }, []);
  
  // Only render the content when mounted (client-side)
  // This prevents hydration issues
  if (!isMounted) {
    return (
      <div className="reset-password-loading w-full h-full flex items-center justify-center">
        <div className="animate-pulse bg-background-secondary p-4 rounded-lg">
          <div className="h-8 w-32 bg-background-accent rounded mb-4 mx-auto"></div>
          <div className="h-4 w-48 bg-background-accent rounded mx-auto"></div>
        </div>
      </div>
    );
  }
  
  return (
    <div className="reset-password-layout w-full h-full">
      {children}
    </div>
  );
} 