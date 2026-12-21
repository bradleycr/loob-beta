'use client';

import React, { useState, useEffect } from 'react';
import { useGlobalState } from './GlobalStateContext';
import qrcode from 'qrcode-generator';

interface OmiAccountLinkProps {
  onClose: () => void;
  onSuccess?: () => void;
}

export const OmiAccountLink = ({ onClose, onSuccess }: OmiAccountLinkProps) => {
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { user } = useGlobalState();
  const [linkSuccess, setLinkSuccess] = useState(false);

  const generateLinkToken = async () => {
    try {
      const response = await fetch('/api/omi-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user?.userId,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to generate link token');
      }

      const data = await response.json();
      const token = data.token;
      
      // Create the auth URL with the production URL
      const authUrl = `https://www.loob.club/omi-browser-link?uid=${token}`;
      
      // Generate QR code
      const qr = qrcode(0, 'M');
      qr.addData(authUrl);
      qr.make();
      setQrCode(qr.createDataURL(4, 0));
    } catch (err) {
      setError('Failed to generate link token');
      console.error('Error generating link token:', err);
    }
  };

  useEffect(() => {
    generateLinkToken();
  }, []);

  const [token, setToken] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);

  // Generate a new token for linking
  const generateToken = async () => {
    if (!user?.userId) {
      setError('You must be logged in to link your Omi account');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/omi-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId: user.userId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate authentication token');
      }

      setToken(data.token);
      
      // Base URL from environment or fall back to window.location
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
      
      // Create auth URL with token
      const authUrl = `${baseUrl}/omi-browser-link?uid=${data.token}`;
      
      // Set QR code URL
      setQrUrl(authUrl);
      
      // Set expiration time
      setExpiresAt(new Date(data.expiresAt));
      
    } catch (error) {
      console.error('Error generating token:', error);
      setError(error instanceof Error ? error.message : 'Failed to generate token');
    } finally {
      setLoading(false);
    }
  };

  // Function to format time remaining
  const formatTimeRemaining = () => {
    if (!expiresAt) return '';
    
    const now = new Date();
    const diffMs = expiresAt.getTime() - now.getTime();
    
    if (diffMs <= 0) return 'Expired';
    
    const diffMinutes = Math.floor(diffMs / 60000);
    const diffSeconds = Math.floor((diffMs % 60000) / 1000);
    
    return `${diffMinutes}:${diffSeconds.toString().padStart(2, '0')}`;
  };

  // Handle successful linking
  const handleSuccess = () => {
    setLinkSuccess(true);
    if (onSuccess) {
      onSuccess();
    }
    
    // Close modal after 3 seconds
    setTimeout(() => {
      onClose();
    }, 3000);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div 
        role="dialog"
        aria-modal="true"
        aria-labelledby="omi-link-title"
        className="bg-gray-900 text-white rounded-xl shadow-2xl w-full max-w-md flex flex-col"
      >
        <div className="flex items-center justify-between p-6 border-b border-gray-800">
          <h2 id="omi-link-title" className="text-2xl font-semibold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            Link Omi Account
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-white transition-colors text-2xl"
          >
            ×
          </button>
        </div>

        <div className="p-6 flex-1">
          {linkSuccess ? (
            <div className="text-center py-8">
              <div className="w-16 h-16 rounded-full bg-green-500/20 text-green-400 flex items-center justify-center mx-auto mb-4">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              </div>
              <h3 className="text-xl font-semibold text-green-400 mb-2">Account Linked Successfully!</h3>
              <p className="text-gray-400">Your Omi account is now connected to your Loob account.</p>
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-gray-300 mb-6">
                To link your Omi account:
              </p>
              
              <ol className="text-left space-y-4 mb-8">
                <li className="flex items-start">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-sm mr-2">1</span>
                  <span className="text-gray-300">Open the Omi app on your phone</span>
                </li>
                <li className="flex items-start">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-sm mr-2">2</span>
                  <span className="text-gray-300">Go to Settings and find the Loob integration</span>
                </li>
                <li className="flex items-start">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-sm mr-2">3</span>
                  <span className="text-gray-300">Click "Link Account" and follow the prompts</span>
                </li>
              </ol>
              
              {error && (
                <div className="bg-red-900/30 border border-red-800 text-red-300 px-4 py-3 rounded-lg mb-6">
                  {error}
                </div>
              )}
              
              {/* For the demo, add a button to simulate successful linking */}
              <button
                onClick={handleSuccess}
                className="mt-4 bg-purple-600 hover:bg-purple-500 text-white py-2 px-4 rounded-lg transition-colors"
              >
                Simulate Successful Link
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}; 