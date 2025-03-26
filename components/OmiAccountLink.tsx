'use client';

import React, { useState } from 'react';
import { useGlobalState } from './GlobalStateContext';
import QRCode from 'react-qr-code';

interface OmiAccountLinkProps {
  onClose: () => void;
  onSuccess?: () => void;
}

export const OmiAccountLink: React.FC<OmiAccountLinkProps> = ({ onClose, onSuccess }) => {
  const { userId } = useGlobalState();
  const [token, setToken] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkSuccess, setLinkSuccess] = useState(false);

  // Generate a new token for linking
  const generateToken = async () => {
    if (!userId) {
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
        body: JSON.stringify({ userId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate authentication token');
      }

      setToken(data.token);
      
      // Base URL from environment or fall back to window.location
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
      
      // Create auth URL with token
      const authUrl = `${baseUrl}/api/omi-auth?token=${data.token}`;
      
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
              <p className="text-gray-400">Your Omi device is now connected to your Loob account.</p>
            </div>
          ) : qrUrl ? (
            <div className="text-center">
              <p className="text-gray-300 mb-4">
                Scan this QR code with your Omi app to link your accounts
              </p>
              
              <div className="bg-white p-4 rounded-lg inline-block mb-4">
                <QRCode value={qrUrl} size={200} />
              </div>
              
              <p className="text-sm text-gray-400 mb-6">
                Code expires in: <span className="text-yellow-400">{formatTimeRemaining()}</span>
              </p>
              
              <div className="flex flex-col space-y-4">
                <p className="text-gray-300 text-sm">
                  Or copy this URL and open it in your Omi app:
                </p>
                <div className="flex">
                  <input 
                    type="text" 
                    value={qrUrl} 
                    readOnly 
                    className="flex-1 px-3 py-2 bg-gray-800 rounded-l-lg text-sm text-gray-300"
                  />
                  <button 
                    onClick={() => {
                      navigator.clipboard.writeText(qrUrl);
                    }}
                    className="bg-gray-700 text-gray-300 px-3 py-2 rounded-r-lg hover:bg-gray-600 transition-colors"
                  >
                    Copy
                  </button>
                </div>
                
                {/* For the demo, add a button to simulate successful linking */}
                <button
                  onClick={handleSuccess}
                  className="mt-4 bg-purple-600 hover:bg-purple-500 text-white py-2 px-4 rounded-lg transition-colors"
                >
                  Simulate Successful Link
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-gray-300 mb-6">
                Connect your Omi device to your Loob account to view and manage your memories in one place.
              </p>
              
              {error && (
                <div className="bg-red-900/30 border border-red-800 text-red-300 px-4 py-3 rounded-lg mb-6">
                  {error}
                </div>
              )}
              
              <button
                onClick={generateToken}
                disabled={loading}
                className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white py-2 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Generating...' : 'Generate Connection Code'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}; 