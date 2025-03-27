'use client';

import React, { useState, useEffect } from 'react';
import { useGlobalState } from './GlobalStateContext';
import { useSearchParams, useRouter } from 'next/navigation';
import { LoginScreen } from './LoginScreen';

interface OmiBrowserLinkProps {
  onSuccess?: () => void;
}

const STORED_OMI_UID_KEY = 'pendingOmiUid';

export const OmiBrowserLink = ({ onSuccess }: OmiBrowserLinkProps) => {
  const { user, isAuthenticated, login } = useGlobalState();
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlOmiUid = searchParams.get('uid');
  const [isLinking, setIsLinking] = useState(false);
  const [linkSuccess, setLinkSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualUid, setManualUid] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [isProcessingLogin, setIsProcessingLogin] = useState(false);
  const [loginAttempted, setLoginAttempted] = useState(false);
  const [loginStartTime, setLoginStartTime] = useState<number | null>(null);

  // Store UID when it's available in URL
  useEffect(() => {
    if (urlOmiUid) {
      console.log('Found UID in URL:', urlOmiUid);
      localStorage.setItem(STORED_OMI_UID_KEY, urlOmiUid);
    } else {
      console.log('No UID found in URL params:', Object.fromEntries(searchParams.entries()));
    }
  }, [urlOmiUid, searchParams]);

  // Safety timeout to prevent infinite login processing
  useEffect(() => {
    if (isProcessingLogin && loginStartTime) {
      const timeoutId = setTimeout(() => {
        // If login has been processing for more than 10 seconds, reset the state
        if (Date.now() - loginStartTime > 10000) {
          console.warn('Login process timed out after 10 seconds');
          setIsProcessingLogin(false);
          setError('Login timed out. Please try again.');
        }
      }, 10000);
      
      return () => clearTimeout(timeoutId);
    }
  }, [isProcessingLogin, loginStartTime]);

  // Effect to attempt linking after successful authentication
  useEffect(() => {
    if (loginAttempted && isAuthenticated && user?.userId) {
      console.log('User authenticated, attempting to link account');
      const storedUid = getEffectiveUid();
      if (storedUid) {
        // Use a slight delay to ensure state is fully updated
        const timer = setTimeout(() => {
          linkOmiAccount();
        }, 100);
        return () => clearTimeout(timer);
      }
    }
  }, [loginAttempted, isAuthenticated, user?.userId]);

  // Get the effective UID to use (from URL, localStorage, or manual input)
  const getEffectiveUid = () => {
    if (showManualInput && manualUid) return manualUid;
    if (urlOmiUid) return urlOmiUid;
    return localStorage.getItem(STORED_OMI_UID_KEY);
  };

  // Function to link Omi account
  const linkOmiAccount = async () => {
    const uidToUse = getEffectiveUid();
    
    if (!user?.userId || !uidToUse) {
      setError('Missing required information');
      return;
    }

    console.log(`Linking account for user ${user.userId} with Omi UID ${uidToUse}`);
    setIsLinking(true);
    setError(null);

    try {
      const response = await fetch('/api/omi-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          userId: user.userId,
          omiUid: uidToUse
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to link account');
      }

      console.log('Account linked successfully');
      // Clear stored UID on success
      localStorage.removeItem(STORED_OMI_UID_KEY);
      setLinkSuccess(true);
      
      // Remove the uid parameter from the URL to prevent re-linking on refresh
      if (urlOmiUid) {
        // Use replace to avoid adding to history stack
        router.replace('/omi-browser-link');
      }
      
      if (onSuccess) {
        onSuccess();
      }
    } catch (error) {
      console.error('Error linking account:', error);
      setError(error instanceof Error ? error.message : 'Failed to link account');
      // Show manual input option only when automatic linking fails
      if (!showManualInput) {
        setShowManualInput(true);
      }
    } finally {
      setIsLinking(false);
    }
  };

  // Handle login directly
  const handleLogin = async (username: string, password: string) => {
    if (isProcessingLogin) return;
    
    setIsProcessingLogin(true);
    setLoginStartTime(Date.now());
    setLoginAttempted(true);
    setError(null);
    
    try {
      console.log('Attempting login for:', username);
      const result = await login({
        pseudonym: username,
        password: password,
        isAnonymous: false
      });
      
      if (!result.success) {
        setError('Login failed. Please try again.');
        console.error('Login failed:', result);
        setLoginAttempted(false);
        return;
      }
      
      console.log('Login successful');
      
    } catch (error) {
      console.error('Login error:', error);
      setError('Login failed. Please try again.');
      setLoginAttempted(false);
    } finally {
      setIsProcessingLogin(false);
    }
  };

  // Handle manual link attempt
  const handleManualLinkAttempt = () => {
    if (isAuthenticated && user?.userId) {
      linkOmiAccount();
    } else {
      setError('Please log in first to link your account');
    }
  };

  // Render login screen if not authenticated
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-900 to-black">
        <LoginScreen 
          onComplete={handleLogin}
          isProcessing={isProcessingLogin}
        />
        {error && (
          <div className="absolute bottom-4 left-0 right-0 mx-auto w-max bg-red-500/90 text-white px-4 py-2 rounded-lg">
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-900 to-black p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-white mb-2">Link Your Omi Account</h2>
          <p className="text-gray-400">Connect your Omi memories to your Loob account</p>
          {user && (
            <p className="text-green-400 text-sm mt-2">
              Logged in as: {user.pseudonym}
            </p>
          )}
        </div>

        {!linkSuccess ? (
          <div className="bg-gray-800 rounded-lg p-6 shadow-xl">
            <div className="space-y-4">
              {/* Display current URL parameters */}
              <div className="bg-gray-900 p-3 rounded-lg">
                <p className="text-sm text-gray-400 mb-1">Current URL Parameters:</p>
                <pre className="text-xs text-gray-300 overflow-x-auto">
                  {JSON.stringify(Object.fromEntries(searchParams.entries()), null, 2)}
                </pre>
              </div>

              {!showManualInput ? (
                <div className="flex items-center justify-center space-x-2 text-gray-400">
                  <span className="text-sm">Omi UID:</span>
                  <span className="font-mono text-sm">{getEffectiveUid() || 'Not found'}</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="manualUid" className="text-sm text-gray-400">
                      Enter Omi UID manually:
                    </label>
                    <button
                      onClick={() => setShowManualInput(false)}
                      className="text-gray-400 hover:text-gray-300 text-sm"
                    >
                      Use stored UID
                    </button>
                  </div>
                  <input
                    id="manualUid"
                    type="text"
                    value={manualUid}
                    onChange={(e) => setManualUid(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter your Omi UID"
                  />
                </div>
              )}

              {error && (
                <div className="text-red-500 text-sm text-center">
                  {error}
                </div>
              )}

              <button
                onClick={handleManualLinkAttempt}
                disabled={isLinking}
                className={`w-full py-3 px-4 rounded-lg text-white font-medium
                  ${isLinking 
                    ? 'bg-blue-600 cursor-not-allowed' 
                    : 'bg-blue-500 hover:bg-blue-600'
                  } transition-colors duration-200`}
              >
                {isLinking ? 'Linking...' : 'Link Account'}
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-green-800/20 rounded-lg p-6 shadow-xl border border-green-500/20">
            <div className="text-center space-y-4">
              <div className="w-16 h-16 mx-auto bg-green-500 rounded-full flex items-center justify-center">
                <svg
                  className="w-8 h-8 text-white"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-green-400">Successfully Linked!</h3>
              <p className="text-gray-400">
                Your Omi account is now connected to your Loob account.
                Your memories will be automatically synced.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}; 