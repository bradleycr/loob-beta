"use client";

import React, { useState, useEffect } from "react";
import { GlobalStateProvider } from "../components/GlobalStateContext";
import { ModalProvider } from "../components/ModalContext";
import { createBrowserClient } from '@supabase/ssr';
import { usePathname } from 'next/navigation';
import { SplashScreen } from "../components/SplashScreen";
import { Header } from "../components/Header";
import { Footer } from "../components/Footer";
import dynamic from 'next/dynamic';
import "./globals.css";
import { Inter, Space_Grotesk, Comfortaa } from "next/font/google";
import Head from 'next/head';
import { cn } from "../lib/utils";
import { ViewType } from "./page";
import Script from 'next/script';

// PWA Service Worker Registration
const registerServiceWorker = () => {
  if (
    typeof window !== 'undefined' && 
    typeof navigator !== 'undefined' && 
    'serviceWorker' in navigator && 
    window.location.hostname !== 'localhost'
  ) {
    // Defer service worker registration to ensure it only happens in the browser
    setTimeout(() => {
      window.addEventListener('load', function() {
        navigator.serviceWorker.register('/sw.js').then(
          function(registration) {
            console.log('ServiceWorker registration successful with scope: ', registration.scope);
          },
          function(err) {
            console.log('ServiceWorker registration failed: ', err);
          }
        );
      });
    }, 0);
  }
};

// Dynamic imports with better loading state components
const Profile = dynamic(() => import("../components/Profile").then(mod => ({ default: mod.Profile })), {
  ssr: false,
  loading: () => (
    <div className="loading-component flex items-center justify-center h-full w-full">
      <div className="text-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
        <p className="text-gray-300">Loading profile...</p>
      </div>
    </div>
  )
});

const Map = dynamic(() => import("../components/Map").then(mod => ({ default: mod.Map })), {
  ssr: false,
  loading: () => (
    <div className="loading-component flex items-center justify-center h-full w-full">
      <div className="text-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
        <p className="text-gray-300">Loading map...</p>
      </div>
    </div>
  )
});

const ConfigureModal = dynamic(() => import("../components/ConfigureModal").then(mod => ({ default: mod.ConfigureModal })), {
  ssr: false
});

const ChatModal = dynamic(() => import("../components/ChatModal").then(mod => ({ default: mod.ChatModal })), {
  ssr: false,
  loading: () => (
    <div className="loading-component flex items-center justify-center h-full w-full">
      <div className="text-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
        <p className="text-gray-300">Loading chat...</p>
      </div>
    </div>
  )
});

const NFCReader = dynamic(() => import("../components/NFCReader").then(mod => ({ default: mod.NFCReader })), {
  ssr: false,
  loading: () => (
    <div className="loading-component flex items-center justify-center h-full w-full">
      <div className="text-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
        <p className="text-gray-300">Loading NFC reader...</p>
      </div>
    </div>
  )
});

const AddEntry = dynamic(() => import("../components/AddEntry").then(mod => ({ default: mod.AddEntry })), {
  ssr: false,
  loading: () => (
    <div className="loading-component flex items-center justify-center h-full w-full">
      <div className="text-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
        <p className="text-gray-300">Loading entry form...</p>
      </div>
    </div>
  )
});

const LoobricateProfile = dynamic(() => import("../components/LoobricateProfile").then(mod => ({ default: mod.LoobricateProfile })), {
  ssr: false,
  loading: () => (
    <div className="loading-component flex items-center justify-center h-full w-full">
      <div className="text-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
        <p className="text-gray-300">Loading profile...</p>
      </div>
    </div>
  )
});

const MemoryBank = dynamic(() => import("../components/MemoryBank").then(mod => ({ default: mod.MemoryBank })), {
  ssr: false,
  loading: () => (
    <div className="loading-component flex items-center justify-center h-full w-full">
      <div className="text-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
        <p className="text-gray-300">Loading memory bank...</p>
      </div>
    </div>
  )
});

const EditEntry = dynamic(() => import("../components/AddEntry").then(mod => ({ default: mod.AddEntry })), {
  ssr: false,
  loading: () => (
    <div className="loading-component flex items-center justify-center h-full w-full">
      <div className="text-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
        <p className="text-gray-300">Loading entry editor...</p>
      </div>
    </div>
  )
});

const CompanionSelection = dynamic(() => import("../components/CompanionSelection").then(mod => ({ default: mod.CompanionSelection })), {
  ssr: false,
  loading: () => (
    <div className="loading-component flex items-center justify-center h-full w-full">
      <div className="text-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-300 mx-auto mb-4"></div>
        <p className="text-gray-300">Loading companions...</p>
      </div>
    </div>
  )
});

const inter = Inter({ subsets: ['latin'] });
const spaceGrotesk = Space_Grotesk({ 
  subsets: ['latin'],
  variable: '--font-primary'
});
const comfortaa = Comfortaa({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-loob',
  display: 'swap',
  fallback: ['Quicksand', 'Outfit', 'Nunito', 'Varela Round', 'sans-serif'],
  preload: true,
  adjustFontFallback: true
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [showSplash, setShowSplash] = useState(true);
  const [isMounted, setIsMounted] = useState(false);
  const [hideContent, setHideContent] = useState(true);
  const pathname = usePathname();
  
  // Define special routes that should bypass the splash screen
  const isSpecialRoute = 
    pathname?.startsWith('/reset-password') || 
    pathname?.startsWith('/telegram-auth') ||
    pathname?.includes('token=');
    
  const isAdminRoute = pathname?.startsWith('/admin') || false;

  // Initialize Supabase client
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    // Register service worker for PWA
    registerServiceWorker();
    
    setIsMounted(true);
    setViewportHeight();
    window.addEventListener('resize', setViewportHeight);
    
    // Skip splash screen for special routes
    if (isSpecialRoute) {
      setShowSplash(false);
      setHideContent(false);
    }
    
    return () => window.removeEventListener('resize', setViewportHeight);
  }, [isSpecialRoute]);

  const handleSplashComplete = () => {
    setShowSplash(false);
    setTimeout(() => setHideContent(false), 150); // Small delay to ensure smooth transition
  };

  function setViewportHeight() {
    // Function to set correct viewport height for mobile devices
    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        const vh = window.innerHeight * 0.01;
        document.documentElement.style.setProperty('--vh', `${vh}px`);
      });
    }
  }

  // PWA meta tags
  const pwaMetaTags = (
    <>
      <meta name="application-name" content="Loob" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      <meta name="apple-mobile-web-app-title" content="Loob" />
      <meta name="description" content="Loob - Connecting communities through advanced digital solutions" />
      <meta name="format-detection" content="telephone=no" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="msapplication-TileColor" content="#FF93A4" />
      <meta name="msapplication-tap-highlight" content="no" />
      <meta name="theme-color" content="#FF93A4" />
            
      <link rel="apple-touch-icon" href="/icons/icon-144x144.png" />
      <link rel="apple-touch-icon" sizes="152x152" href="/icons/icon-152x152.png" />
      <link rel="apple-touch-icon" sizes="192x192" href="/icons/icon-192x192.png" />
      <link rel="apple-touch-icon" sizes="128x128" href="/icons/icon-128x128.png" />
      
      <link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32x32.png" />
      <link rel="icon" type="image/png" sizes="16x16" href="/icons/icon-16x16.png" />
      <link rel="manifest" href="/manifest.json" />
      <link rel="shortcut icon" href="/favicon.ico" />
            
      <meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, viewport-fit=cover, user-scalable=no" />
      
      {/* iOS splash screens - update references to existing icon sizes */}
      <link rel="apple-touch-startup-image" href="/icons/icon-512x512.png" media="(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
      <link rel="apple-touch-startup-image" href="/icons/icon-384x384.png" media="(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
      <link rel="apple-touch-startup-image" href="/icons/icon-384x384.png" media="(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
      <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
      <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
      <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
      <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
      <link rel="apple-touch-startup-image" href="/icons/icon-192x192.png" media="(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" />
    </>
  );

  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${comfortaa.variable} h-full overflow-x-hidden`}>
      <head>
        {pwaMetaTags}
      </head>
      <body className={cn(
        "bg-background-primary text-text-primary min-h-screen h-screen flex flex-col overflow-hidden antialiased",
        isMounted ? 'mounted' : 'not-mounted',
        inter.className
      )}>
        <GlobalStateProvider>
          {!isSpecialRoute && (
            <div 
              className="fixed top-0 left-0 h-screen w-screen" 
              style={{ 
                zIndex: showSplash ? 9999 : -1,
                pointerEvents: showSplash ? 'auto' : 'none',
                visibility: showSplash ? 'visible' : 'hidden'
              }}
            >
              {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
            </div>
          )}
          
          {(!hideContent || isSpecialRoute) && (
            <ModalProvider>
              <div className="app-container flex flex-col min-h-screen h-screen-dynamic overflow-hidden">
                <AppContent isAdminRoute={isAdminRoute} supabase={supabase}>
                  {children}
                </AppContent>
              </div>
            </ModalProvider>
          )}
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
      </body>
    </html>
  );
}

// Create a separate AppContent component that uses the global state
function AppContent({ 
  children, 
  isAdminRoute,
  supabase,
}: { 
  children: React.ReactNode;
  isAdminRoute: boolean;
  supabase: any;
}) {
  const [view, setView] = useState<ViewType>("Chat");
  const [configureOpen, setConfigureOpen] = useState(false);
  const [activeLoobricate, setActiveLoobricate] = useState<any>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [showCompanionSelection, setShowCompanionSelection] = useState(false);
  const pathname = usePathname();
  
  // Define special routes that should have minimal UI
  const isSpecialRoute = 
    pathname?.startsWith('/reset-password') || 
    pathname?.startsWith('/telegram-auth') ||
    pathname?.includes('token=');
  
  // Check if we're on mobile when component mounts and when window resizes
  useEffect(() => {
    const checkIfMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    // Initial check
    checkIfMobile();
    
    // Add event listener for window resize
    window.addEventListener('resize', checkIfMobile);
    
    // Cleanup
    return () => window.removeEventListener('resize', checkIfMobile);
  }, []);
  
  // Apply mobile view class to body when in mobile mode
  useEffect(() => {
    if (isMobile) {
      document.body.classList.add('mobile-view');
    } else {
      document.body.classList.remove('mobile-view');
    }
    
    return () => {
      document.body.classList.remove('mobile-view');
    };
  }, [isMobile]);

  const handleToggleView = (
    newView: ViewType
  ) => {
    setView(newView);
  };

  // Add a function to navigate to the LoobricateProfile view with a specific loobricate
  const navigateToLoobricate = (loobricate: any) => {
    setActiveLoobricate(loobricate);
    setView("LoobricateProfile");
  };

  const handleConfigureClick = () => setConfigureOpen(true);
  const handleCloseConfigure = () => setConfigureOpen(false);

  // Set the viewport height function for mobile devices
  useEffect(() => {
    function setViewportHeight() {
      requestAnimationFrame(() => {
        const vh = window.innerHeight * 0.01;
        document.documentElement.style.setProperty('--vh', `${vh}px`);
        
        // Don't disable scrolling or interactions for any view
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.width = '';
        document.body.style.height = '';
      });
    }
    
    setViewportHeight();
    window.addEventListener('resize', setViewportHeight);
    window.addEventListener('orientationchange', setViewportHeight);
    
    return () => {
      window.removeEventListener('resize', setViewportHeight);
      window.removeEventListener('orientationchange', setViewportHeight);
    };
  }, [view]);

  // Set data attribute for the current view
  useEffect(() => {
    document.body.setAttribute('data-current-view', view);
  }, [view]);

  const renderAppContent = () => {
    // For admin routes or special routes like reset-password, just render the children
    if (isAdminRoute || isSpecialRoute) {
      return children;
    }

    return (
      <>
        <Header 
          toggleView={handleToggleView} 
          activeView={view} 
          onConfigureClick={handleConfigureClick}
        />
        <main className="app-content flex-grow flex flex-col items-center overflow-x-hidden">
          {view === "Profile" && (
            <Profile 
              toggleView={handleToggleView}
              setActiveLoobricate={setActiveLoobricate}
            />
          )}
          {view === "Map" && <Map />}
          {view === "Chat" && <ChatModal />}
          {view === "NFCReader" && <NFCReader />}
          {view === "AddEntry" && <AddEntry />}
          {view === "LoobricateProfile" && (
            <LoobricateProfile 
              loobricate={activeLoobricate}
              onClose={() => setView("Profile")}
            />
          )}
          {view === "EditEntry" && <AddEntry />}
          {view === "MemoryBank" && (
            <MemoryBank 
              onClose={() => setView("Profile")}
            />
          )}
          {configureOpen && (
            <ConfigureModal 
              isOpen={configureOpen}
              onClose={handleCloseConfigure} 
            />
          )}
        </main>
        <Footer />
        <CompanionSelection 
          isOpen={showCompanionSelection}
          onClose={() => setShowCompanionSelection(false)}
          onSelect={() => {}} // Provide an empty function for now
        />
      </>
    );
  };

  return renderAppContent();
}