"use client";

import { useEffect } from 'react';
import Script from 'next/script';
import { useAuth } from '@clerk/nextjs';

declare global {
  interface Window {
    TelegramLoginWidget: {
      dataOnauth: (user: any) => void;
    };
  }
}

export default function TelegramLogin() {
  const { userId } = useAuth();

  useEffect(() => {
    // Define the global callback that Telegram widget will use
    window.TelegramLoginWidget = {
      dataOnauth: async (user) => {
        console.log('Telegram auth received:', user);
        
        try {
          const response = await fetch('/api/telegram-login', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${userId}`
            },
            body: JSON.stringify(user)
          });

          const data = await response.json();
          console.log('Login response:', data);

          if (response.ok) {
            // Redirect back to Telegram
            window.location.href = `https://t.me/${process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME}`;
          } else {
            throw new Error(data.error || 'Failed to link account');
          }
        } catch (error) {
          console.error('Login error:', error);
          alert(error instanceof Error ? error.message : 'Error linking account');
        }
      }
    };
  }, [userId]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900">
      <div className="bg-gray-800 p-8 rounded-lg shadow-xl text-white max-w-md w-full">
        <h1 className="text-2xl font-bold mb-6 text-center">Link Your Loob Account</h1>
        
        <Script
          src="https://telegram.org/js/telegram-widget.js?22"
          strategy="afterInteractive"
        />
        
        <div className="flex justify-center mb-6">
          <div 
            id="telegram-login-loobbot"
            data-telegram-login={process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME}
            data-size="large"
            data-auth-url={`${process.env.NEXT_PUBLIC_APP_URL}/api/telegram-login`}
            data-request-access="write"
          />
        </div>
        
        <div className="text-gray-400 text-sm space-y-4">
          <p>Click the button above to securely link your Telegram account.</p>
          <p className="text-xs text-gray-500">You'll be redirected back to Telegram after linking.</p>
        </div>
      </div>
    </div>
  );
} 