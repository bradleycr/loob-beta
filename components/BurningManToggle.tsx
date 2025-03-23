"use client";

import React, { useState, useEffect, useRef } from 'react';
import { Map } from './Map';
import { PlayaMap } from './PlayaMap';
import { Toggle } from './Toggle';
import styles from './BurningManToggle.module.css';

interface BurningManToggleProps {
  onShowLoobricate?: (loobricate: any) => void;
}

export const BurningManToggle: React.FC<BurningManToggleProps> = ({ onShowLoobricate }) => {
  const [isBurningManMode, setIsBurningManMode] = useState(false);
  const isMounted = useRef(true);
  
  // Set up isMounted reference for cleanup
  useEffect(() => {
    isMounted.current = true;
    
    return () => {
      isMounted.current = false;
    };
  }, []);
  
  // Toggle between regular map and playa map
  const handleToggle = () => {
    if (isMounted.current) {
      setIsBurningManMode(prev => !prev);
    }
  };
  
  return (
    <div className={styles.container}>
      {/* Map toggle button */}
      <div className={styles.toggleContainer}>
        <Toggle 
          isChecked={isBurningManMode}
          onChange={handleToggle}
          label="BRC Mode"
          id="burning-man-toggle"
        />
      </div>
      
      {/* Only render one map at a time for performance */}
      <div className={styles.mapContainer}>
        {isBurningManMode ? (
          // When in Burning Man mode, show the playa map
          <PlayaMap 
            isBurningManMode={true}
            className={styles.mapComponent}
          />
        ) : (
          // Otherwise show the regular map
          <Map 
            onShowLoobricate={onShowLoobricate}
          />
        )}
      </div>
    </div>
  );
};

export default BurningManToggle; 