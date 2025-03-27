'use client';

import React, { useState, useEffect } from 'react';
import { useGlobalState } from './GlobalStateContext';
import { motion, AnimatePresence } from 'framer-motion';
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
  const [isLoginComplete, setIsLoginComplete] = useState(false);

  // Store UID when it's available in URL
  useEffect(() => {
    if (urlOmiUid) {
      localStorage.setItem(STORED_OMI_UID_KEY, urlOmiUid);
    }
  }, [urlOmiUid]);

  // Effect to handle successful login
  useEffect(() => {
    // Check if login is complete and user data is loaded
    if (isLoginComplete && isAuthenticated && user?.userId) {
      const storedUid = getEffectiveUid();
      if (storedUid) {
        // Use a slight delay to ensure state is fully updated
        const timer = setTimeout(() => {
          linkOmiAccount();
        }, 100);
        return () => clearTimeout(timer);
      }
    }
  }, [isLoginComplete, isAuthenticated, user?.userId]);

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

      // Clear stored UID on success
      localStorage.removeItem(STORED_OMI_UID_KEY);
      setLinkSuccess(true);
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
        return;
      }
      
      console.log('Login successful, setting loginComplete state');
      // Mark login as complete to trigger the effect
      setIsLoginComplete(true);
      
    } catch (error) {
      console.error('Login error:', error);
      setError('Login failed. Please try again.');
    } finally {
      setIsProcessingLogin(false);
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
        </div>

        <AnimatePresence>
          {!linkSuccess ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-gray-800 rounded-lg p-6 shadow-xl"
            >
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
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-red-500 text-sm text-center"
                  >
                    {error}
                  </motion.div>
                )}

                <button
                  onClick={linkOmiAccount}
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
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="bg-green-800/20 rounded-lg p-6 shadow-xl border border-green-500/20"
            >
              <div className="text-center space-y-4">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 200 }}
                  className="w-16 h-16 mx-auto bg-green-500 rounded-full flex items-center justify-center"
                >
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
                </motion.div>
                <h3 className="text-xl font-bold text-green-400">Successfully Linked!</h3>
                <p className="text-gray-400">
                  Your Omi account is now connected to your Loob account.
                  Your memories will be automatically synced.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}; 