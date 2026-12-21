'use client';

import React, { useEffect, useState } from 'react';
import type { ViewType } from './HomePage';
import { FaUser, FaMap, FaComment, FaQrcode, FaPlus } from 'react-icons/fa';

interface NavigationProps {
  currentView: ViewType;
  onViewChange: (view: ViewType) => void;
}

export const Navigation: React.FC<NavigationProps> = ({ currentView, onViewChange }) => {
  const [isMobile, setIsMobile] = useState(false);
  
  // Check if we're on mobile when component mounts and when window resizes
  useEffect(() => {
    const checkIfMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    // Initial check
    checkIfMobile();
    
    // Add event listener for window resize
    window.addEventListener('resize', checkIfMobile);
    
    // Cleanup
    return () => window.removeEventListener('resize', checkIfMobile);
  }, []);
  
  const navItems = [
    { view: 'Profile' as ViewType, icon: <FaUser />, label: 'Profile' },
    { view: 'Map' as ViewType, icon: <FaMap />, label: 'Map' },
    { view: 'Chat' as ViewType, icon: <FaComment />, label: 'Chat' },
    { view: 'NFCReader' as ViewType, icon: <FaQrcode />, label: 'Scan' },
    { view: 'AddEntry' as ViewType, icon: <FaPlus />, label: 'Add' },
  ];

  return (
    <nav className={`
      bg-gray-900 border-t border-gray-800 fixed bottom-0 left-0 right-0 z-50
      ${isMobile ? 'pb-safe-area fixed-bottom' : ''}
    `}
    style={{
      paddingBottom: `env(safe-area-inset-bottom, 0px)`,
      zIndex: 9999,
      position: 'fixed',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: 'var(--background-primary, #0F0F0F)',
      backdropFilter: 'blur(8px)',
      WebkitBackdropFilter: 'blur(8px)',
    }}>
      <div className="flex justify-around items-center h-16">
        {navItems.map(({ view, icon, label }) => (
          <button
            key={view}
            onClick={() => onViewChange(view)}
            className={`flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors
              ${currentView === view 
                ? 'text-blue-400' 
                : 'text-gray-400 hover:text-gray-300'}`}
          >
            <span className="text-xl">{icon}</span>
            <span className="text-xs">{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
};

