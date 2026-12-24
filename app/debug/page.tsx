"use client";

import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';

export default function DebugPage() {
  const { user, isAuthenticated, isAnonymous, authReady, isLoading, refreshAuthState } = useAuth();
  const [localStorage, setLocalStorage] = useState<any>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      const storedUserState = window.localStorage.getItem('userState');
      const isLoggedInValue = window.localStorage.getItem('isLoggedIn');
      setLocalStorage(storedUserState ? JSON.parse(storedUserState) : null);
      setIsLoggedIn(isLoggedInValue === 'true');
    } catch (e) {
      console.error('Error reading localStorage:', e);
    }
  }, [isAuthenticated]);

  const clearAuthState = () => {
    try {
      window.localStorage.removeItem('userState');
      window.localStorage.removeItem('isLoggedIn');
      console.warn('[Debug] Auth state cleared from localStorage');
      window.location.reload();
    } catch (e) {
      console.error('Error clearing auth state:', e);
    }
  };

  const forceNavigateHome = () => {
    window.location.href = '/';
  };

  const handleRefreshAuth = async () => {
    const result = await refreshAuthState();
    console.log('[Debug] Auth state refresh result:', result);
    
    // Re-read localStorage to ensure UI is updated
    try {
      const storedUserState = window.localStorage.getItem('userState');
      const isLoggedInValue = window.localStorage.getItem('isLoggedIn');
      setLocalStorage(storedUserState ? JSON.parse(storedUserState) : null);
      setIsLoggedIn(isLoggedInValue === 'true');
    } catch (e) {
      console.error('Error reading localStorage:', e);
    }
  };

  return (
    <div style={{ 
      padding: '20px', 
      fontFamily: 'monospace',
      backgroundColor: '#1a1a1a',
      color: '#e0e0e0',
      minHeight: '100vh'
    }}>
      <h1 style={{ color: '#ff5555', marginBottom: '20px' }}>Authentication Debug</h1>
      
      <div style={{ 
        background: '#222', 
        padding: '15px', 
        borderRadius: '5px',
        marginBottom: '20px' 
      }}>
        <h2 style={{ color: '#55ff55', marginBottom: '10px' }}>Auth Hook State</h2>
        <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
          {JSON.stringify({
            isAuthenticated,
            isAnonymous,
            authReady,
            isLoading,
            userId: user?.userId
          }, null, 2)}
        </pre>
      </div>
      
      <div style={{ 
        background: '#222', 
        padding: '15px', 
        borderRadius: '5px',
        marginBottom: '20px' 
      }}>
        <h2 style={{ color: '#ffac55', marginBottom: '10px' }}>localStorage Values</h2>
        <div>isLoggedIn: {isLoggedIn === null ? 'Not checked' : isLoggedIn ? 'true' : 'false'}</div>
        <div style={{ marginBottom: '10px' }}>userState: {localStorage ? 'Present' : 'Not found'}</div>
        {localStorage && (
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
            {JSON.stringify(localStorage, null, 2)}
          </pre>
        )}
      </div>
      
      <div style={{ 
        background: '#222', 
        padding: '15px', 
        borderRadius: '5px',
        marginBottom: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px'
      }}>
        <h2 style={{ color: '#ffff55', marginBottom: '10px' }}>Debug Actions</h2>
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
          Clear Auth State & Reload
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
          onClick={handleRefreshAuth}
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
      
      <div style={{ fontSize: '14px', opacity: 0.7, marginTop: '20px' }}>
        Use this page to debug authentication issues. You can clear your auth state,
        force navigation to specific pages, and see the current authentication status.
      </div>
    </div>
  );
} 