"use client";

import { useEffect } from 'react';
import { useGlobalState } from '../../components/GlobalStateContext';

declare global {
  interface Window {
    dataOnauth?: (user: any) => void;
  }
}

export default function TelegramLoginPage() {
  const { setUserState } = useGlobalState();

  useEffect(() => {
    // Create global callback for Telegram widget
    window.dataOnauth = async (user) => {
      try {
        // Send the Telegram auth data to our API
        const response = await fetch('/api/telegram', {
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

          // Redirect back to Telegram
          window.location.href = 'https://t.me/LoobAppBot';
        } else {
          console.error('Failed to link Telegram account:', data.error);
          alert('Failed to link your Telegram account. Please try again.');
        }
      } catch (error) {
        console.error('Error linking Telegram account:', error);
        alert('An error occurred while linking your Telegram account. Please try again.');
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
  }, [setUserState]);

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      padding: '20px',
      textAlign: 'center'
    }}>
      <h1>Link Your Telegram Account</h1>
      <p>Click the button below to link your Telegram account with Loob.</p>
      <div id="telegram-login-LoobAppBot"></div>
    </div>
  );
} 