'use client';

import React, { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

interface OmiBrowserLinkProps {
  onSuccess?: () => void;
}

const STORED_OMI_UID_KEY = 'pendingOmiUid';

export const OmiBrowserLink = ({ onSuccess }: OmiBrowserLinkProps) => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlOmiUid = searchParams.get('uid');
  const [username, setUsername] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  // Store UID when it's available in URL
  useEffect(() => {
    if (urlOmiUid) {
      console.log('Found UID in URL:', urlOmiUid);
      localStorage.setItem(STORED_OMI_UID_KEY, urlOmiUid);
    } else {
      console.log('No UID found in URL params:', Object.fromEntries(searchParams.entries()));
    }
  }, [urlOmiUid, searchParams]);

  // Get the effective UID to use (from URL or localStorage)
  const getEffectiveUid = () => {
    if (urlOmiUid) return urlOmiUid;
    return localStorage.getItem(STORED_OMI_UID_KEY);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const omiUid = getEffectiveUid();
    
    if (!omiUid) {
      setError('Missing Omi identification. Please try again later or contact support.');
      setIsSubmitting(false);
      return;
    }

    if (!username.trim()) {
      setError('Please enter your Loob username');
      setIsSubmitting(false);
      return;
    }

    try {
      const response = await fetch('/api/send-verification-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          username: username.trim(),
          omiUid
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to send verification email');
      }

      setEmailSent(true);
      
      // Remove the uid parameter from the URL to prevent re-sending on refresh
      if (urlOmiUid) {
        // Use replace to avoid adding to history stack
        router.replace('/omi-browser-link');
      }
    } catch (error) {
      console.error('Error sending verification email:', error);
      setError(error instanceof Error ? error.message : 'Failed to send verification email');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-900 to-black p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-white mb-2">Link Your Omi Account</h2>
          <p className="text-gray-400">Connect your Omi memories to your Loob account</p>
        </div>

        <div className="bg-gray-800 rounded-lg p-6 shadow-xl">
          {emailSent ? (
            <div className="text-center py-6">
              <div className="w-16 h-16 rounded-full bg-pink-500/20 text-pink-400 flex items-center justify-center mx-auto mb-4">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="text-xl font-semibold text-pink-400 mb-4">Verification Email Sent!</h3>
              <p className="text-gray-300 mb-2">We've sent a verification link to your email address.</p>
              <p className="text-gray-400 text-sm">Please check your inbox and click the link to complete the account linking process.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <label htmlFor="username" className="block text-sm font-medium text-gray-300">
                  Your Loob Username
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-pink-500"
                  placeholder="Enter your Loob username"
                />
              </div>

              {error && (
                <div className="bg-red-900/30 border border-red-800 text-red-300 px-4 py-3 rounded-lg text-sm">
                  {error}
                </div>
              )}

              <div className="text-sm text-gray-400">
                <p>Don't have a Loob account? <a href="https://loob.club/signup" className="text-pink-400 hover:text-pink-300">Create one first</a>.</p>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full flex justify-center py-2 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white ${
                  isSubmitting ? 'bg-gradient-to-r from-pink-600 to-orange-600 opacity-70 cursor-not-allowed' : 'bg-gradient-to-r from-pink-500 to-orange-500 hover:from-pink-600 hover:to-orange-600'
                } focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-pink-500`}
              >
                {isSubmitting ? (
                  <span className="flex items-center">
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Sending...
                  </span>
                ) : (
                  'Send Verification Email'
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}; 