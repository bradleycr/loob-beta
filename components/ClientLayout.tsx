'use client';

import React, { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ModalProvider } from "./ModalContext";
import { useAuth } from "../hooks/useAuth";
import { LoginScreen } from "./LoginScreen";
import { AppSplash } from "./AppSplash";
import { FEATURES } from "@/lib/featureFlags";
import Script from 'next/script';

// PWA Service Worker Registration
const registerServiceWorker = () => {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    window.location.hostname === 'localhost'
  ) {
    return;
  }

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        // Check for a new deploy now and whenever the app returns to the
        // foreground, so a phone does not stay on yesterday's build.
        void registration.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void registration.update().catch(() => {});
          }
        });
      })
      .catch(() => {});
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
};

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPublicAbout = pathname === '/about' || pathname === '/about/';
  // A shared place link (/place/ID) is a public page: the server decides what a
  // signed-out visitor sees (the place, its public facts, one way in), so it
  // never sits behind the generic sign-in screen. Signed-in visitors keep the
  // usual splash-then-app flow. The not-found page uses the same address.
  const isPublicPlace = pathname === '/place' || pathname?.startsWith('/place/') === true;
  const [showSplash, setShowSplash] = useState(true);
  const [appReady, setAppReady] = useState(false);
  // `/?signin=1` (or /?signin) jumps straight to the sign-in screen, skipping
  // the splash animation. Signed-in visitors are sent to the app instead.
  const [forceLogin, setForceLogin] = useState(false);
  const { isAuthenticated, isAnonymous, authReady } = useAuth();
  const initialAuthChecked = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).has('signin')) {
      setForceLogin(true);
    }
  }, []);

  // If the visitor already has a real session, `?signin=1` should not trap them on the
  // sign-in screen — go straight to the app. Checked once so a signup that completes later
  // keeps the sign-in flow mounted (the starter companion picker lives inside it).
  useEffect(() => {
    if (!authReady || initialAuthChecked.current) return;
    initialAuthChecked.current = true;
    if (isAuthenticated) setForceLogin(false);
  }, [authReady, isAuthenticated]);

  // Initialize app state
  useEffect(() => {
    // Register service worker
    registerServiceWorker();
    
    // Set viewport height
    const setViewportHeight = () => {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
    };
    
    setViewportHeight();
    window.addEventListener('resize', setViewportHeight);
    
    return () => window.removeEventListener('resize', setViewportHeight);
  }, []);

  // Handle splash screen completion
  const handleSplashComplete = () => {
    setShowSplash(false);
    
    // If authenticated, show the app, otherwise LoginScreen is already set to show
    if (authReady && (isAuthenticated || (FEATURES.guestAccess && isAnonymous))) {
      setAppReady(true);
    }
  };

  // Handle successful login
  const handleLoginComplete = () => {
    setForceLogin(false);
    setShowSplash(false);
    setAppReady(true);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('signin')) {
        params.delete('signin');
        params.delete('magic');
        const qs = params.toString();
        window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : ''));
      }
    }
  };

  // Rendering logic
  // The public About tour is a signed-out marketing surface: it must not sit
  // behind the splash, auth check or app shell.
  if (isPublicAbout) {
    return <ModalProvider>{children}</ModalProvider>;
  }

  // Signed-out visitors to a shared place link see the page the server built for
  // them straight away — no splash, no login gate. Once the session says this
  // person is signed in, fall through to the app flow below.
  if (isPublicPlace && !(authReady && isAuthenticated)) {
    return <ModalProvider>{children}</ModalProvider>;
  }

  // 0. Wait for the session check before choosing between app and sign-in. Showing the
  // anonymous app immediately made arrivals from a magic link (or a signed-in reload)
  // flash guest state and risk saving the first-run companion bond as a guest.
  if (!authReady) {
    return <AppSplash onComplete={handleSplashComplete} />;
  }

  // 1. First show splash screen (skip it when the visitor explicitly asked to sign in)
  if (showSplash && !forceLogin) {
    return <AppSplash onComplete={handleSplashComplete} />;
  }
  
  // 2. After splash, show login if needed (or when explicitly requested). Once the real
  // sign-in screen is up it stays mounted until LoginScreen calls onComplete. New accounts
  // arrive by opening the emailed link, which reloads with a session and lands in the app.
  const allowGuest = FEATURES.guestAccess && isAnonymous;
  if ((!isAuthenticated && !allowGuest) || (forceLogin && !appReady && !isAuthenticated)) {
    return <LoginScreen onComplete={handleLoginComplete} />;
  }
  
  // 3. Finally, show the main app
  if (appReady || isAuthenticated || allowGuest) {
    return (
      <ModalProvider>
        {children}
        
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
      </ModalProvider>
    );
  }
  
  // Fallback loading state
  return (
    <div className="min-h-screen bg-background-primary flex items-center justify-center">
      <div className="text-center">
        <div className="animate-pulse text-2xl text-pink-300 mb-2">●●●</div>
        <p className="text-gray-400">Loading app...</p>
      </div>
    </div>
  );
} 