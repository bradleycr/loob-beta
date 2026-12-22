"use client";

import React, { useState } from 'react';
import { useGlobalState } from './GlobalStateContext';
import Image from 'next/image';
import { FEATURES } from '@/lib/featureFlags';

interface UserProfileProps {
  onClose: () => void;
}

export const UserProfile: React.FC<UserProfileProps> = ({ onClose }) => {
  const { userId, user } = useGlobalState();
  const [copied, setCopied] = useState(false);
  const [showOmiInstructions, setShowOmiInstructions] = useState(false);
  
  // Determine the base URL dynamically based on environment
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://loob.vercel.app';
  const webhookUrl = `${baseUrl}/api/omi-webhook?userId=${userId}`;

  const copyUserId = () => {
    navigator.clipboard.writeText(userId || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  
  const copyWebhookUrl = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div 
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
        className="bg-gray-900 text-white rounded-xl shadow-2xl w-full max-w-2xl flex flex-col"
      >
        <div className="flex items-center justify-between p-6 border-b border-gray-800">
          <h2 id="profile-title" className="text-2xl font-semibold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            Your Profile
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-white transition-colors text-2xl"
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* User Information */}
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-gray-800 rounded-full flex items-center justify-center overflow-hidden">
                {user?.photoURL ? (
                  <Image 
                    src={user.photoURL} 
                    alt="User profile" 
                    width={64} 
                    height={64} 
                  />
                ) : (
                  <span className="text-2xl">{user?.displayName?.charAt(0) || '?'}</span>
                )}
              </div>
              <div>
                <h3 className="text-xl font-medium">{user?.displayName || 'User'}</h3>
                <p className="text-gray-400">{user?.email || ''}</p>
              </div>
            </div>
          </div>

          {/* User ID section */}
          <div className="bg-gray-800/50 rounded-lg p-4 space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-sm text-gray-400">Your User ID</label>
              <button 
                onClick={copyUserId}
                className="text-xs px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded transition-colors"
              >
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <code className="block bg-gray-800 p-2 rounded text-xs sm:text-sm font-mono break-all">
              {userId || 'Not available'}
            </code>
            <p className="text-xs text-gray-400">
              This is your unique identifier for Loob. You'll need this to connect external apps.
            </p>
          </div>

{FEATURES.omiIntegration && (
          <div>
            <button 
              onClick={() => setShowOmiInstructions(!showOmiInstructions)}
              className="text-blue-400 hover:text-blue-300 text-sm flex items-center gap-1"
            >
              <span>{showOmiInstructions ? '▼' : '►'}</span>
              <span>Connect with Omi app</span>
            </button>
            
            {showOmiInstructions && (
              <div className="mt-4 bg-gray-800/50 rounded-lg p-4 space-y-4">
                <h4 className="font-medium">How to connect your Omi device:</h4>
                <ol className="space-y-2 pl-4 text-sm text-gray-300">
                  <li>1. Open the Omi app on your device</li>
                  <li>2. Go to Settings → Integrations</li>
                  <li>3. Select "Custom Webhook"</li>
                  <li>4. Enter the following URL:</li>
                </ol>
                
                <div className="flex justify-between items-center">
                  <code className="block bg-gray-800 p-2 rounded text-xs font-mono break-all max-w-full overflow-x-auto">
                    {webhookUrl}
                  </code>
                  <button 
                    onClick={copyWebhookUrl}
                    className="flex-shrink-0 text-xs px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded transition-colors ml-2"
                  >
                    {copied ? 'Copied!' : 'Copy URL'}
                  </button>
                </div>
                
                <p className="text-xs text-gray-400">
                  After connecting, your Omi memories will automatically appear in your Memory Bank.
                </p>
              </div>
            )}
          </div>
          )}
        </div>
      </div>
    </div>
  );
}; 