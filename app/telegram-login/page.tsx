"use client";

import { useEffect } from 'react';
import Script from 'next/script';
import { useRouter } from 'next/navigation';

export default function TelegramLogin() {
  const router = useRouter();

  useEffect(() => {
    // Handle successful login
    (window as any).onTelegramAuth = async (user: any) => {
      try {
        const response = await fetch('/api/telegram-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(user)
        });

        if (response.ok) {
          // Show success message
          alert('Successfully linked your Telegram account!');
          // Close window if opened from Telegram
          window.close();
        } else {
          throw new Error('Failed to link account');
        }
      } catch (error) {
        alert('Error linking account. Please try again.');
      }
    };
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900">
      <div className="bg-gray-800 p-8 rounded-lg shadow-xl text-white">
        <h1 className="text-2xl font-bold mb-6">Link Your Loob Account</h1>
        
        {/* Telegram Login Widget */}
        <Script
          src="https://telegram.org/js/telegram-widget.js?22"
          strategy="lazyOnload"
        />
        <div 
          id="telegram-login-loobbot"
          data-auth-url={`${process.env.NEXT_PUBLIC_APP_URL}/api/telegram-login`}
          data-request-access="write"
          data-size="large"
          data-radius="8"
        />
        
        <p className="mt-4 text-gray-400">
          Click the button above to securely link your Telegram account with Loob
        </p>
      </div>
    </div>
  );
} 