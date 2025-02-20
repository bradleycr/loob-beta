"use client";

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useGlobalState } from '../../components/GlobalStateContext';

export default function TelegramAuth() {
  const searchParams = useSearchParams();
  const { userId, isAnonymous } = useGlobalState();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Linking your Telegram account...');

  useEffect(() => {
    const linkAccount = async () => {
      const token = searchParams.get('token');

      if (!token) {
        setStatus('error');
        setMessage('Invalid authentication token');
        return;
      }

      if (isAnonymous) {
        setStatus('error');
        setMessage('Please log in to your Loob account first');
        return;
      }

      try {
        const response = await fetch('/api/telegram-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, userId })
        });

        if (!response.ok) {
          throw new Error('Failed to link account');
        }

        setStatus('success');
        setMessage('Your Telegram account has been linked successfully! You can now close this window and return to Telegram.');
      } catch (error) {
        setStatus('error');
        setMessage('Failed to link your Telegram account. Please try again.');
      }
    };

    if (userId && !isAnonymous) {
      linkAccount();
    }
  }, [userId, isAnonymous, searchParams]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900 text-white p-4">
      <div className="max-w-md w-full space-y-8 p-8 bg-gray-800 rounded-lg shadow-xl">
        <div className="text-center">
          <h2 className="text-3xl font-bold mb-4">
            Loob Telegram Authentication
          </h2>
          
          <div className={`mt-4 p-4 rounded-lg ${
            status === 'loading' ? 'bg-blue-900/50' :
            status === 'success' ? 'bg-green-900/50' :
            'bg-red-900/50'
          }`}>
            <p className="text-lg">
              {message}
            </p>
          </div>

          {status === 'error' && (
            <button
              onClick={() => window.close()}
              className="mt-6 px-6 py-2 bg-pink-600 hover:bg-pink-700 rounded-lg transition-colors"
            >
              Close Window
            </button>
          )}
        </div>
      </div>
    </div>
  );
} 