"use client";

import { useEffect, useState } from 'react';
import { useGlobalState } from '../../components/GlobalStateContext';
import { useRouter } from 'next/navigation';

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

  useEffect(() => {
    // Create global callback for Telegram widget
    window.dataOnauth = async (user) => {
      try {
        setLoading(true);
        setError(null);
        
        // Send the Telegram auth data to our API
        const response = await fetch('/api/telegram/auth', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(user),
        });

        const data = await response.json();

        if (response.ok) {
          // Update global state with user data
          setUserState({
            userId: data.user.id,
            pseudonym: data.user.pseudonym,
            email: data.user.email,
            phone: data.user.phone,
            isAnonymous: false,
            connectedLoobricates: data.user.connectedLoobricates || [],
            activeCompanion: data.user.activeCompanion || null,
            hasChosenCompanion: data.user.hasChosenCompanion || false,
            discoveredCompanions: data.user.discoveredCompanions || []
          });

          // Store in localStorage for persistence
          localStorage.setItem('userState', JSON.stringify(data.user));
          localStorage.setItem('isLoggedIn', 'true');

          // Redirect back to Telegram
          window.location.href = 'https://t.me/LoobAppBot?start=auth_success';
        } else {
          setError(data.error || 'Failed to link your Telegram account');
        }
      } catch (error) {
        console.error('Error linking Telegram account:', error);
        setError('An error occurred while linking your account');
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
  }, [setUserState, router]);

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
            Linking your account...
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