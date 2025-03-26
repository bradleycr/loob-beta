'use client';

import React from "react";
import { GlobalStateProvider } from "./GlobalStateContext";
import Script from 'next/script';
import { ClientLayoutContent } from './ClientLayoutContent';

// PWA Service Worker Registration
const registerServiceWorker = () => {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.location.hostname !== 'localhost') {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('/sw.js');
    });
  }
};

export function ClientLayout({ children }: { children: React.ReactNode }) {
  // Register service worker
  React.useEffect(() => {
    registerServiceWorker();
  }, []);

  return (
    <>
      <GlobalStateProvider>
        <ClientLayoutContent>
          {children}
        </ClientLayoutContent>
      </GlobalStateProvider>
      
      {/* PWA install prompt script */}
      <Script 
        id="pwa-install-prompt" 
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            let deferredPrompt;
            window.addEventListener('beforeinstallprompt', (e) => {
              e.preventDefault();
              deferredPrompt = e;
              // Show your custom PWA install button or UI if needed
              if (window.showPWAInstallPrompt) {
                window.showPWAInstallPrompt(true);
              }
            });
            
            // Add a function to the window to trigger the prompt when needed
            window.installPWA = () => {
              if (deferredPrompt) {
                deferredPrompt.prompt();
                deferredPrompt.userChoice.then((choiceResult) => {
                  if (choiceResult.outcome === 'accepted') {
                    console.log('User accepted the PWA installation');
                    if (window.showPWAInstallPrompt) {
                      window.showPWAInstallPrompt(false);
                    }
                  }
                  deferredPrompt = null;
                });
              }
            };
          `
        }}
      />
    </>
  );
} 