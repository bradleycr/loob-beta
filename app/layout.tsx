"use client";

import React, { useState, useEffect } from "react";
import { GlobalStateProvider, useGlobalState } from "../components/GlobalStateContext";
import { ModalProvider } from "../components/ModalContext";
import { createBrowserClient } from '@supabase/ssr';
import { usePathname } from 'next/navigation';
import { SplashScreen } from "../components/SplashScreen";
import { Header } from "../components/Header";
import { Footer } from "../components/Footer";
import dynamic from 'next/dynamic';
// Remove static imports for heavy components that can be lazy-loaded
// import { Profile } from "../components/Profile";
// import { Map } from "../components/Map";
// import { ConfigureModal } from "../components/ConfigureModal";
// import { ChatModal } from "../components/ChatModal";
// import { NFCReader } from "../components/NFCReader";
// import { AddEntry } from "../components/AddEntry";
// import { LoobricateProfile } from "../components/LoobricateProfile";
import "./globals.css";
import { Inter, Space_Grotesk, Comfortaa } from "next/font/google";
import Head from 'next/head';
// import { CompanionSelection } from "../components/CompanionSelection";
import { cn } from "../lib/utils";

// Dynamic imports for heavy components
const Profile = dynamic(() => import("../components/Profile").then(mod => ({ default: mod.Profile })), {
  ssr: false,
  loading: () => <div className="loading-component">Loading profile...</div>
});

const Map = dynamic(() => import("../components/Map").then(mod => ({ default: mod.Map })), {
  ssr: false,
  loading: () => <div className="loading-component">Loading map...</div>
});

const ConfigureModal = dynamic(() => import("../components/ConfigureModal").then(mod => ({ default: mod.ConfigureModal })), {
  ssr: false
});

const ChatModal = dynamic(() => import("../components/ChatModal").then(mod => ({ default: mod.ChatModal })), {
  ssr: false,
  loading: () => <div className="loading-component">Loading chat...</div>
});

const NFCReader = dynamic(() => import("../components/NFCReader").then(mod => ({ default: mod.NFCReader })), {
  ssr: false
});

const AddEntry = dynamic(() => import("../components/AddEntry").then(mod => ({ default: mod.AddEntry })), {
  ssr: false,
  loading: () => <div className="loading-component">Loading entry form...</div>
});

const LoobricateProfile = dynamic(() => import("../components/LoobricateProfile").then(mod => ({ default: mod.LoobricateProfile })), {
  ssr: false,
  loading: () => <div className="loading-component">Loading profile...</div>
});

const CompanionSelection = dynamic(() => import("../components/CompanionSelection").then(mod => ({ default: mod.CompanionSelection })), {
  ssr: false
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
  const [supabase] = useState(() => createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  ));
  const [view, setView] = useState<"Chat" | "Profile" | "Map" | "NFCReader" | "AddEntry" | "LoobricateProfile">("Chat");
  const [configureOpen, setConfigureOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const pathname = usePathname();
  
  // Add state to track if we're on mobile
  const [isMobile, setIsMobile] = useState(false);
  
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

  // Add state for the active loobricate when in LoobricateProfile view
  const [activeLoobricate, setActiveLoobricate] = useState<any>(null);

  const handleSplashComplete = () => {
    setShowSplash(false);
  };

  const isAdminRoute = pathname?.startsWith('/admin');

  const handleToggleView = (
    newView: "Chat" | "Profile" | "Map" | "NFCReader" | "AddEntry" | "LoobricateProfile"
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

  // Set the viewport height variable for mobile devices
  function setViewportHeight() {
    requestAnimationFrame(() => {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
      
      // Get the current view from data attribute
      const currentView = document.body.getAttribute('data-current-view') || '';
      const shouldDisableScrolling = currentView === 'Chat';
      
      // Mobile-specific fixes
      if (window.innerWidth < 768) {
        // Always prevent horizontal scrolling
        document.documentElement.style.overflowX = 'hidden';
        document.body.style.overflowX = 'hidden';
        
        if (shouldDisableScrolling) {
          // Completely disable scrolling for chat view
          document.body.style.overflow = 'hidden';
          document.documentElement.style.overflow = 'hidden';
          document.body.style.position = 'fixed';
          document.body.style.width = '100%';
          document.body.style.height = '100%';
          document.body.style.top = '0';
          document.body.style.left = '0';
          
          // Apply these styles to chat containers
          const chatContainer = document.querySelector('.app-content');
          if (chatContainer) {
            chatContainer.setAttribute('style', 
              'height: calc(var(--vh, 1vh) * 100); ' +
              'max-height: calc(var(--vh, 1vh) * 100); ' +
              'position: fixed; ' +
              'top: 0; ' +
              'left: 0; ' +
              'right: 0; ' +
              'bottom: 0; ' +
              'display: flex; ' +
              'align-items: flex-start; ' +
              'justify-content: center; ' +
              'padding-top: var(--header-height); ' +
              'padding-bottom: 0; ' +
              'overflow: hidden; ' +
              'overscroll-behavior: none; ' +
              '-webkit-overflow-scrolling: auto;'
            );
          }
        } else {
          // Allow vertical scrolling for other views
          document.body.style.overflowY = 'auto';
          document.documentElement.style.overflowY = 'auto';
          document.body.style.position = 'relative';
          document.body.style.height = 'auto';
          
          // Reset app-content styles for non-chat views
          const contentContainer = document.querySelector('.app-content');
          if (contentContainer) {
            contentContainer.removeAttribute('style');
          }
        }
      } else {
        // Desktop styles
        document.body.style.overflow = '';
        document.documentElement.style.overflow = '';
        document.body.style.position = '';
        document.body.style.width = '';
        document.body.style.height = '';
        
        // Center content in desktop view
        const contentContainer = document.querySelector('.app-content');
        if (contentContainer && shouldDisableScrolling) {
          contentContainer.setAttribute('style', 
            'height: calc(100vh - var(--header-height) - var(--footer-height)); ' +
            'display: flex; ' +
            'align-items: center; ' +
            'justify-content: center; ' +
            'overflow: hidden; ' +
            'padding-top: var(--header-height); ' +
            'box-sizing: border-box;'
          );
        } else if (contentContainer) {
          contentContainer.removeAttribute('style');
        }
      }
    });
  }

  const renderAppContent = () => {
    switch (view) {
      case "Profile":
        return (
          <Profile 
            toggleView={handleToggleView}
            setActiveLoobricate={setActiveLoobricate}
          />
        );
      case "Map":
        return <Map onShowLoobricate={navigateToLoobricate} />;
      case "NFCReader":
        return <NFCReader />;
      case "AddEntry":
        return <AddEntry />;
      case "LoobricateProfile":
        return activeLoobricate ? (
          <LoobricateProfile 
            loobricate={activeLoobricate} 
            onClose={() => setView("Map")} 
            isMainView={true}
          />
        ) : (
          // Fallback if no loobricate is selected
          <div className="flex items-center justify-center h-full">
            <p>No loobricate selected. Please select a loobricate from the map.</p>
          </div>
        );
      case "Chat":
      default:
        return (
          <ChatModal
            onConfigureOpen={handleConfigureClick}
            showModal={() => {}}
          />
        );
    }
  };

  // After rendering, update the renderAppContent function to set the data-current-view attribute
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.setAttribute('data-current-view', view);
      // Trigger viewport height calculation after view change
      setViewportHeight();
    }
  }, [view]);

  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${comfortaa.variable}`}>
      <Head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover, height=device-height" />
        <script dangerouslySetInnerHTML={{
          __html: `
            // Set the viewport height variable for mobile devices
            function setViewportHeight() {
              requestAnimationFrame(() => {
                const vh = window.innerHeight * 0.01;
                document.documentElement.style.setProperty('--vh', \`\${vh}px\`);
                
                // Get the current view from data attribute
                const currentView = document.body.getAttribute('data-current-view') || '';
                const shouldDisableScrolling = currentView === 'Chat';
                
                // Mobile-specific fixes
                if (window.innerWidth < 768) {
                  // Always prevent horizontal scrolling
                  document.documentElement.style.overflowX = 'hidden';
                  document.body.style.overflowX = 'hidden';
                  
                  if (shouldDisableScrolling) {
                    // Completely disable scrolling for chat view
                    document.body.style.overflow = 'hidden';
                    document.documentElement.style.overflow = 'hidden';
                    document.body.style.position = 'fixed';
                    document.body.style.width = '100%';
                    document.body.style.height = '100%';
                    document.body.style.top = '0';
                    document.body.style.left = '0';
                    
                    // Apply these styles to chat containers
                    const chatContainer = document.querySelector('.app-content');
                    if (chatContainer) {
                      chatContainer.setAttribute('style', 
                        'height: calc(var(--vh, 1vh) * 100); ' +
                        'max-height: calc(var(--vh, 1vh) * 100); ' +
                        'position: fixed; ' +
                        'top: 0; ' +
                        'left: 0; ' +
                        'right: 0; ' +
                        'bottom: 0; ' +
                        'display: flex; ' +
                        'align-items: flex-start; ' +
                        'justify-content: center; ' +
                        'padding-top: var(--header-height); ' +
                        'padding-bottom: 0; ' +
                        'overflow: hidden; ' +
                        'overscroll-behavior: none; ' +
                        '-webkit-overflow-scrolling: auto;'
                      );
                    }
                  } else {
                    // Allow vertical scrolling for other views
                    document.body.style.overflowY = 'auto';
                    document.documentElement.style.overflowY = 'auto';
                    document.body.style.position = 'relative';
                    document.body.style.height = 'auto';
                    
                    // Reset app-content styles for non-chat views
                    const contentContainer = document.querySelector('.app-content');
                    if (contentContainer) {
                      contentContainer.removeAttribute('style');
                    }
                  }
                } else {
                  // Desktop styles
                  document.body.style.overflow = '';
                  document.documentElement.style.overflow = '';
                  document.body.style.position = '';
                  document.body.style.width = '';
                  document.body.style.height = '';
                  
                  // Center content in desktop view
                  const contentContainer = document.querySelector('.app-content');
                  if (contentContainer && shouldDisableScrolling) {
                    contentContainer.setAttribute('style', 
                      'height: calc(100vh - var(--header-height) - var(--footer-height)); ' +
                      'display: flex; ' +
                      'align-items: center; ' +
                      'justify-content: center; ' +
                      'overflow: hidden; ' +
                      'padding-top: var(--header-height); ' +
                      'box-sizing: border-box;'
                    );
                  } else if (contentContainer) {
                    contentContainer.removeAttribute('style');
                  }
                }
              });
            }
            // Run on initial load
            setViewportHeight();
            // Add event listener for resize with debounce
            let resizeTimer;
            window.addEventListener('resize', function() {
              clearTimeout(resizeTimer);
              resizeTimer = setTimeout(setViewportHeight, 100);
            });
            
            // Add event listener for orientation changes
            window.addEventListener('orientationchange', function() {
              // Short delay to ensure dimensions are updated
              setTimeout(setViewportHeight, 200);
            });
            
            // Add touch event handlers to prevent elastic scrolling on iOS
            document.addEventListener('touchmove', function(e) {
              if (document.body.getAttribute('data-current-view') === 'Chat') {
                const target = e.target;
                const scrollableContainer = target.closest('.native-scroll-container');
                
                // Allow scrolling only within scrollable containers
                if (!scrollableContainer) {
                  e.preventDefault();
                }
              }
            }, { passive: false });
          `
        }} />
      </Head>
      <body className={`${inter.className} bg-background-primary`}>
        <GlobalStateProvider>
          <ModalProvider>
            {isAdminRoute ? children : (
              showSplash ? (
                <SplashScreen onClose={handleSplashComplete} />
              ) : (
                <div className={`app-layout ${isMobile ? 'mobile-layout' : ''} ${view === 'Chat' ? 'chat-view' : ''}`}>
                  <Header 
                    toggleView={handleToggleView}
                    onConfigureClick={handleConfigureClick}
                    activeView={view}
                  />
                  <div className="app-content">
                    <div className={`content-container ${view === 'Chat' ? 'chat-container' : ''}`}>
                      {renderAppContent()}
                      {configureOpen && <ConfigureModal isOpen={configureOpen} onClose={handleCloseConfigure} />}
                    </div>
                  </div>
                  <Footer />
                </div>
              )
            )}
          </ModalProvider>
        </GlobalStateProvider>
        <style jsx global>{`
          :root {
            --header-height: 3.5rem;
            --footer-height: 3.5rem;
          }
          
          .app-layout {
            min-height: 100vh;
            min-height: calc(var(--vh, 1vh) * 100);
            display: flex;
            flex-direction: column;
            overflow: hidden;
          }
          
          .app-layout.chat-view {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            height: 100%;
            width: 100%;
          }
          
          .app-content {
            flex: 1;
            position: relative;
            padding-top: var(--header-height);
            padding-bottom: calc(var(--footer-height) - 1rem);
            display: flex;
            flex-direction: column;
          }
          
          .content-container {
            height: 100%;
            width: 100%;
          }
          
          .content-container.chat-container {
            display: flex;
            align-items: center;
            justify-content: center;
            padding-top: 1.5rem;
            margin-top: 2rem;
            overflow: hidden;
            box-sizing: border-box;
          }
          
          /* Mobile specific styles */
          @media (max-width: 767px) {
            .app-layout.mobile-layout.chat-view {
              height: calc(var(--vh, 1vh) * 100);
              overscroll-behavior: none;
              -webkit-overflow-scrolling: auto;
              touch-action: manipulation;
              position: fixed;
              top: 0;
              left: 0;
              right: 0;
              bottom: 0;
            }
            
            .content-container.chat-container {
              padding-top: 0;
              padding-bottom: 0;
              margin-top: 0;
              align-items: flex-start;
              overflow: hidden;
              position: fixed;
              top: 0;
              left: 0;
              right: 0;
              bottom: 0;
              height: 100%;
            }
            
            .app-content {
              padding-bottom: calc(var(--footer-height) - 1.75rem);
              padding-top: calc(var(--header-height));
              overflow: hidden;
            }
          }
          
          /* Desktop specific styles */
          @media (min-width: 768px) {
            .content-container.chat-container {
              padding-top: var(--header-height);
              padding-bottom: 0;
            }
            
            /* Add rounded corners for desktop chat container */
            .chatbot-section {
              border-radius: 16px;
              overflow: hidden;
            }
          }
          
          /* iOS specific fixes */
          @supports (-webkit-touch-callout: none) {
            .app-layout.chat-view {
              /* iOS height fix */
              height: -webkit-fill-available;
            }
            
            .content-container.chat-container {
              /* Additional padding for iOS safe areas */
              padding-bottom: calc(env(safe-area-inset-bottom, 0px));
            }
            
            /* iOS specific no-scroll fix */
            @media (max-width: 767px) {
              .app-layout.mobile-layout.chat-view,
              .content-container.chat-container,
              .app-content {
                overflow: hidden;
                position: fixed;
                touch-action: none;
                -webkit-overflow-scrolling: auto;
                overscroll-behavior: none;
              }
            }
          }
        `}</style>
      </body>
    </html>
  );
}