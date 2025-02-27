"use client";

import { useEffect, useState } from 'react';
import { useGlobalState } from '../../components/GlobalStateContext';
import { useRouter, useSearchParams } from 'next/navigation';
import { SplashScreen } from '../../components/SplashScreen';

declare global {
  interface Window {
    dataOnauth?: (user: any) => void;
  }
}

export default function TelegramLoginPage() {
  const { setUserState } = useGlobalState();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showSplash, setShowSplash] = useState(false);
  const [telegramData, setTelegramData] = useState<any>(null);
  const [debugLogs, setDebugLogs] = useState<string[]>([]);

  const addDebugLog = (message: string) => {
    console.log(`[Telegram Auth Debug] ${message}`);
    setDebugLogs(prev => [...prev, `${new Date().toISOString()}: ${message}`]);
  };

  useEffect(() => {
    addDebugLog('Initializing Telegram login page');
    const telegramId = searchParams?.get('telegram_id');
    addDebugLog(`Telegram ID from URL: ${telegramId}`);
    
    // Create global callback for Telegram widget
    window.dataOnauth = async (user) => {
      addDebugLog('Received auth callback from Telegram widget');
      addDebugLog(`Auth data: ${JSON.stringify(user, null, 2)}`);
      
      try {
        setLoading(true);
        setError(null);
        
        // Validate Telegram data
        if (!user || !user.id) {
          throw new Error('Invalid Telegram user data received');
        }

        // Verify the Telegram ID matches if provided
        if (telegramId && user.id.toString() !== telegramId) {
          throw new Error('Telegram ID mismatch');
        }

        addDebugLog('Storing Telegram data and showing splash screen');
        // Store Telegram data and show splash screen
        setTelegramData(user);
        setShowSplash(true);

      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        addDebugLog(`Error in Telegram auth: ${errorMessage}`);
        console.error('Error in Telegram auth:', error);
        setError('An error occurred during authentication');
      } finally {
        setLoading(false);
      }
    };

    // Add Telegram login widget script
    try {
      addDebugLog('Adding Telegram login widget script');
      const script = document.createElement('script');
      script.src = 'https://telegram.org/js/telegram-widget.js?22';
      script.setAttribute('data-telegram-login', 'LoobAppBot');
      script.setAttribute('data-size', 'large');
      script.setAttribute('data-onauth', 'dataOnauth(user)');
      script.setAttribute('data-request-access', 'write');
      script.setAttribute('data-radius', '8');
      // Add origin and telegram_id for additional security
      const authUrl = new URL(window.location.origin + '/telegram-login');
      if (telegramId) {
        authUrl.searchParams.set('telegram_id', telegramId);
      }
      script.setAttribute('data-auth-url', authUrl.toString());
      document.body.appendChild(script);
      addDebugLog('Telegram widget script added successfully');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      addDebugLog(`Error adding Telegram widget: ${errorMessage}`);
      console.error('Error adding Telegram widget:', error);
      setError('Failed to initialize Telegram login');
    }

    // Cleanup
    return () => {
      addDebugLog('Cleaning up Telegram login page');
      const script = document.querySelector('script[data-telegram-login="LoobAppBot"]');
      if (script) {
        document.body.removeChild(script);
      }
      delete window.dataOnauth;
    };
  }, [searchParams]);

  const handleSplashClose = async () => {
    addDebugLog('Handling splash screen close');
    try {
      setLoading(true);
      
      // Get the user state from localStorage
      const userStateStr = localStorage.getItem('userState');
      addDebugLog(`Retrieved user state from localStorage: ${userStateStr}`);
      
      const userState = JSON.parse(userStateStr || '{}');
      
      if (!userState.userId || !telegramData) {
        const error = `Missing data - userId: ${!!userState.userId}, telegramData: ${!!telegramData}`;
        addDebugLog(`Validation error: ${error}`);
        throw new Error('Missing user data');
      }

      addDebugLog('Linking Telegram account with user');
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
        const responseText = await response.text();
        addDebugLog(`API error: ${response.status} - ${responseText}`);
        throw new Error('Failed to link Telegram account');
      }

      addDebugLog('Successfully linked Telegram account');
      // Redirect back to Telegram with success
      window.location.href = 'https://t.me/LoobAppBot?start=auth_success';
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      addDebugLog(`Error linking accounts: ${errorMessage}`);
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

        {process.env.NODE_ENV === 'development' && debugLogs.length > 0 && (
          <div className="mt-8 text-left text-xs text-gray-500 border border-gray-800 p-4 rounded">
            <h3 className="font-bold mb-2">Debug Logs:</h3>
            {debugLogs.map((log, i) => (
              <div key={i} className="mb-1">{log}</div>
            ))}
          </div>
        )}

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