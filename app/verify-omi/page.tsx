'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams, useRouter, notFound } from 'next/navigation';
import { FEATURES } from '@/lib/featureFlags';

export default function VerifyOmiPage() {
  if (!FEATURES.omiIntegration) notFound();
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams?.get('token') ?? null;
  
  const [isVerifying, setIsVerifying] = useState(true);
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMessage('Invalid verification link. Please request a new one.');
      setIsVerifying(false);
      return;
    }

    const verifyToken = async () => {
      try {
        const response = await fetch('/api/verify-omi', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ token }),
        });

        const data = await response.json();

        if (response.ok) {
          setStatus('success');
        } else {
          setStatus('error');
          setErrorMessage(data.error || 'Verification failed. Please try again.');
        }
      } catch (error) {
        console.error('Error during verification:', error);
        setStatus('error');
        setErrorMessage('An unexpected error occurred. Please try again later.');
      } finally {
        setIsVerifying(false);
      }
    };

    verifyToken();
  }, [token]);

  // Redirect to setup-complete endpoint after successful verification
  useEffect(() => {
    if (status === 'success') {
      const timer = setTimeout(() => {
        // Redirect to the omi-setup-complete endpoint instead of home
        window.location.href = '/api/omi-setup-complete';
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [status]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-900 to-black p-4">
      <div className="max-w-md w-full space-y-8 text-center">
        {status === 'loading' && (
          <div className="bg-gray-800 rounded-lg p-8 shadow-xl">
            <div className="w-16 h-16 mx-auto border-4 border-t-pink-500 border-pink-300/20 rounded-full animate-spin"></div>
            <h2 className="mt-6 text-2xl font-bold text-white">Verifying Link...</h2>
            <p className="mt-2 text-gray-400">Please wait while we verify your account link.</p>
          </div>
        )}
        
        {status === 'success' && (
          <div className="bg-gray-800 rounded-lg p-8 shadow-xl">
            <div className="w-16 h-16 rounded-full bg-gradient-to-r from-pink-500/20 to-orange-500/20 text-pink-400 flex items-center justify-center mx-auto mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-orange-400">Account Linked Successfully!</h2>
            <p className="mt-4 text-gray-300">Your Omi account has been linked to your Loob account.</p>
            <p className="mt-2 text-gray-400">Completing setup...</p>
          </div>
        )}
        
        {status === 'error' && (
          <div className="bg-gray-800 rounded-lg p-8 shadow-xl">
            <div className="w-16 h-16 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center mx-auto mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-red-400">Verification Failed</h2>
            <p className="mt-4 text-gray-300">{errorMessage}</p>
            <div className="mt-6">
              <a 
                href="/omi-browser-link" 
                className="inline-flex justify-center py-2 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-gradient-to-r from-pink-500 to-orange-500 hover:from-pink-600 hover:to-orange-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-pink-500"
              >
                Try Again
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
} 