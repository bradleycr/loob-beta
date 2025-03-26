"use client";

import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useRouter } from 'next/navigation';

/**
 * Debug component for troubleshooting auth issues
 * This can be accessed by adding "?debug=auth" to any URL
 */
export const AuthDebugTools: React.FC = () => {
  const { user, isAuthenticated, isAnonymous, authReady, logout, refreshAuthState } = useAuth();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [userState, setUserState] = useState<any>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);

  // Check for debug query parameter
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('debug') === 'auth') {
        setVisible(true);
      }
    }
  }, []);

  // Read localStorage directly to validate
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const storedUserState = localStorage.getItem('userState');
        const isLoggedInValue = localStorage.getItem('isLoggedIn');
        setUserState(storedUserState ? JSON.parse(storedUserState) : null);
        setIsLoggedIn(isLoggedInValue === 'true');
      } catch (e) {
        console.error('Error reading localStorage:', e);
      }
    }
  }, [visible, isAuthenticated]);

  const clearAuthState = () => {
    try {
      localStorage.removeItem('userState');
      localStorage.removeItem('isLoggedIn');
      console.warn('[AuthDebugTools] Auth state cleared from localStorage');
      window.location.reload();
    } catch (e) {
      console.error('Error clearing auth state:', e);
    }
  };

  const forceNavigateHome = () => {
    router.push('/');
    console.warn('[AuthDebugTools] Forced navigation to home page');
  };

  const logCurrentAuthState = () => {
    console.warn('[AuthDebugTools] Current Auth State:', {
      hookState: {
        user,
        isAuthenticated,
        isAnonymous,
        authReady
      },
      localStorage: {
        userState,
        isLoggedIn
      }
    });
  };

  const handleRefreshAuthState = async () => {
    console.warn('[AuthDebugTools] Manually refreshing auth state');
    const result = await refreshAuthState();
    console.warn('[AuthDebugTools] Auth state refresh result:', result);
  };

  if (!visible) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 10,
        right: 10,
        background: 'rgba(0,0,0,0.8)',
        color: '#ff5555',
        padding: '15px',
        borderRadius: '5px',
        zIndex: 10000,
        maxWidth: '400px',
        boxShadow: '0 0 10px rgba(0,0,0,0.5)'
      }}
    >
      <h3 style={{ margin: '0 0 10px', fontSize: '16px' }}>Auth Debug Tools</h3>
      
      <div style={{ marginBottom: '15px', fontSize: '12px' }}>
        <div>Auth Status: {isAuthenticated ? 'Authenticated' : isAnonymous ? 'Anonymous' : 'Not Logged In'}</div>
        <div>Auth Ready: {authReady ? 'Yes' : 'No'}</div>
        <div>User ID: {user?.userId || 'None'}</div>
        <div>localStorage.isLoggedIn: {isLoggedIn === null ? 'Not checked' : isLoggedIn ? 'true' : 'false'}</div>
        <div>localStorage.userState: {userState ? 'Present' : 'Not found'}</div>
      </div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <button 
          onClick={clearAuthState}
          style={{ 
            background: '#ff3333',
            border: 'none',
            padding: '8px',
            borderRadius: '4px',
            color: 'white',
            cursor: 'pointer'
          }}
        >
          Clear Auth State
        </button>
        
        <button 
          onClick={() => logout()}
          style={{ 
            background: '#5555ff',
            border: 'none',
            padding: '8px',
            borderRadius: '4px',
            color: 'white',
            cursor: 'pointer'
          }}
        >
          Log Out
        </button>
        
        <button 
          onClick={forceNavigateHome}
          style={{ 
            background: '#33aa33',
            border: 'none',
            padding: '8px',
            borderRadius: '4px',
            color: 'white',
            cursor: 'pointer'
          }}
        >
          Force Navigate Home
        </button>
        
        <button 
          onClick={logCurrentAuthState}
          style={{ 
            background: '#aa33aa',
            border: 'none',
            padding: '8px',
            borderRadius: '4px',
            color: 'white',
            cursor: 'pointer'
          }}
        >
          Log State to Console
        </button>
        
        <button 
          onClick={handleRefreshAuthState}
          style={{ 
            background: '#ff9900',
            border: 'none',
            padding: '8px',
            borderRadius: '4px',
            color: 'white',
            cursor: 'pointer'
          }}
        >
          Refresh Auth State
        </button>
        
        <button 
          onClick={() => window.location.reload()}
          style={{ 
            background: '#aaaaaa',
            border: 'none',
            padding: '8px',
            borderRadius: '4px',
            color: 'white',
            cursor: 'pointer'
          }}
        >
          Reload Page
        </button>
      </div>
      
      <div style={{ fontSize: '10px', marginTop: '10px', opacity: 0.7 }}>
        Add ?debug=auth to any URL to show this panel
      </div>
    </div>
  );
}; 