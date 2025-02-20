"use client";

import { useEffect } from 'react';
import Script from 'next/script';
import { useRouter } from 'next/navigation';

export default function TelegramLogin() {
  const router = useRouter();

  useEffect(() => {
    // Handle successful login
    (window as any).onTelegramAuth = async (user: any) => {
      console.log('Telegram auth callback received:', user);
      
      try {
        const response = await fetch('/api/telegram-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(user)
        });

        const data = await response.json();
        console.log('Login response:', data);

        if (response.ok) {
          // Show success message
          alert('Successfully linked your Telegram account! You can now return to Telegram.');
          
          // Try to redirect back to Telegram app using universal link
          const telegramUrl = `tg://resolve?domain=${process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME}`;
          window.location.href = telegramUrl;
          
          // Fallback: close window after a short delay if redirect doesn't work
          setTimeout(() => {
            window.close();
          }, 2000);
        } else {
          throw new Error(data.error || 'Failed to link account');
        }
      } catch (error) {
        console.error('Login error:', error);
        alert('Error linking account. Please try again.');
      }
    };
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900">
      <div className="bg-gray-800 p-8 rounded-lg shadow-xl text-white max-w-md w-full">
        <h1 className="text-2xl font-bold mb-6 text-center">Link Your Loob Account</h1>
        
        {/* Telegram Login Widget */}
        <Script
          src="https://telegram.org/js/telegram-widget.js?22"
          strategy="afterInteractive"
          onLoad={() => {
            console.log('Telegram widget script loaded');
          }}
          onError={(e) => {
            console.error('Error loading Telegram widget:', e);
          }}
        />
        
        <div className="flex justify-center mb-6">
          <div 
            id="telegram-login-loobbot"
            data-telegram-login={process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME}
            data-size="large"
            data-radius="8"
            data-request-access="write"
            data-userpic="true"
            data-onauth="onTelegramAuth(user)"
          />
        </div>
        
        <div className="text-gray-400 text-sm space-y-4">
          <p>
            Click the button above to securely link your Telegram account with Loob.
            This will allow you to:
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>Chat with your companions in Telegram</li>
            <li>Add resources to your Loobrary directly from Telegram</li>
            <li>Get recommendations and updates</li>
          </ul>
          <p className="text-xs text-gray-500 mt-6">
            Note: After linking, you'll be redirected back to Telegram automatically.
            If the redirect doesn't work, you can manually return to your chat with the bot.
          </p>
        </div>
      </div>
    </div>
  );
} 