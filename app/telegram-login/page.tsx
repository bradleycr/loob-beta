"use client";

import { useEffect, useState } from 'react';
import { useGlobalState } from '../../components/GlobalStateContext';
import { useRouter } from 'next/navigation';
import SplashScreen from '../../components/SplashScreen';

declare global {
  interface Window {
    dataOnauth?: (user: any) => void;
  }
}

export default function TelegramLoginPage() {
  const { setUserState } = useGlobalState();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showSplash, setShowSplash] = useState(false);
  const [telegramData, setTelegramData] = useState<any>(null);

  useEffect(() => {
    // Create global callback for Telegram widget
    window.dataOnauth = async (user) => {
      try {
        setLoading(true);
        setError(null);
        
        // Store Telegram data and show splash screen
        setTelegramData(user);
        setShowSplash(true);

      } catch (error) {
        console.error('Error in Telegram auth:', error);
        setError('An error occurred during authentication');
      } finally {
        setLoading(false);
      }
    };

    // Add Telegram login widget script
    const script = document.createElement('script');
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.setAttribute('data-telegram-login', 'LoobAppBot');
    script.setAttribute('data-size', 'large');
    script.setAttribute('data-onauth', 'dataOnauth(user)');
    script.setAttribute('data-request-access', 'write');
    document.body.appendChild(script);

    // Cleanup
    return () => {
      document.body.removeChild(script);
      delete window.dataOnauth;
    };
  }, []);

  const handleSplashClose = async () => {
    try {
      setLoading(true);
      
      // Get the user state from localStorage (set by SplashScreen after auth)
      const userState = JSON.parse(localStorage.getItem('userState') || '{}');
      
      if (!userState.userId || !telegramData) {
        throw new Error('Missing user data');
      }

      // Link Telegram data with the authenticated user
      const response = await fetch('/api/auth/link-telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userState.userId,
          telegramData
        })
      });

      if (!response.ok) {
        throw new Error('Failed to link Telegram account');
      }

      // Redirect back to Telegram with success
      window.location.href = 'https://t.me/LoobAppBot?start=auth_success';
      
    } catch (error) {
      console.error('Error linking accounts:', error);
      setError('Failed to link accounts. Please try again.');
      setShowSplash(false);
    } finally {
      setLoading(false);
    }
  };

  if (showSplash) {
    return <SplashScreen onClose={handleSplashClose} />;
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-black text-white">
      <div className="max-w-md w-full space-y-8 text-center">
        <div>
          <h1 className="text-4xl font-bold mb-2">Link Your Telegram Account</h1>
          <p className="text-gray-400 mb-8">
            Connect your Telegram account to access personalized features and chat history.
          </p>
        </div>

        {loading && (
          <div className="text-gray-400">
            Setting up your connection...
          </div>
        )}

        {error && (
          <div className="text-red-500 mb-4">
            {error}
          </div>
        )}

        <div id="telegram-login-LoobAppBot" className="flex justify-center"></div>

        <div className="mt-8 text-sm text-gray-400">
          By linking your account, you'll be able to:
          <ul className="list-disc list-inside mt-2 space-y-1 text-left">
            <li>Access your personalized companions</li>
            <li>Maintain chat history across devices</li>
            <li>Sync your preferences and settings</li>
          </ul>
        </div>
      </div>
    </div>
  );
} 