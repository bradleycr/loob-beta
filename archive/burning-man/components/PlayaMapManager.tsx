"use client";

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import styles from './PlayaMapButton.module.css';

declare global {
  interface Window {
    /** Timestamp of the last time the Playa Map was closed (used to avoid immediate reopen loops) */
    PLAYA_MAP_CLOSED_AT?: number;
  }
}

// Define a style for the spinner animation
const LoadingStyles = () => (
  <style jsx global>{`
    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
  `}</style>
);

// Dynamically import the PlayaMap component with no SSR
const PlayaMap = dynamic(() => import('./PlayaMap').then(mod => mod.PlayaMap), { 
  ssr: false,
  loading: () => (
    <div style={{ 
      position: 'fixed', 
      top: 0, 
      left: 0, 
      width: '100%', 
      height: '100%', 
      backgroundColor: '#e5d8c0',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 1000
    }}>
      <LoadingStyles />
      <div 
        style={{ 
          width: '40px', 
          height: '40px', 
          border: '4px solid rgba(0, 0, 0, 0.1)', 
          borderRadius: '50%', 
          borderLeftColor: '#900C3F', 
          animation: 'spin 1s linear infinite',
          marginBottom: '16px'
        }} 
      />
      <div style={{ fontFamily: 'sans-serif', color: '#333', fontWeight: 'bold' }}>
        Loading Playa Map...
      </div>
    </div>
  )
});

interface PlayaMapManagerProps {
  className?: string;
}

export const PlayaMapManager: React.FC<PlayaMapManagerProps> = ({ className = '' }) => {
  const [isMapOpen, setIsMapOpen] = useState(false);
  
  // Prevent body scrolling when map is open
  useEffect(() => {
    if (isMapOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMapOpen]);
  
  const handleOpenMap = () => {
    setIsMapOpen(true);
  };
  
  const handleCloseMap = () => {
    setIsMapOpen(false);
    
    // Force cleanup by adding a small delay before potential next open
    if (typeof window !== 'undefined') {
      window.PLAYA_MAP_CLOSED_AT = Date.now();
    }
  };
  
  return (
    <>
      <button 
        className={`${styles.playaMapButton} ${className}`}
        onClick={handleOpenMap}
        aria-label="Open Playa Map"
      >
        Playa Map
      </button>
      
      {/* Only render the PlayaMap component when it's open */}
      {isMapOpen && (
        <PlayaMap 
          isOpen={isMapOpen} 
          onClose={handleCloseMap} 
          key={`playa-map-instance-${Date.now()}`}
        />
      )}
    </>
  );
};

export default PlayaMapManager; 