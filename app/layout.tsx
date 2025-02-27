"use client";

import React, { useState, useEffect } from "react";
import { GlobalStateProvider, useGlobalState } from "../components/GlobalStateContext";
import { ModalProvider } from "../components/ModalContext";
import { createBrowserClient } from '@supabase/ssr';
import { usePathname } from 'next/navigation';
import { SplashScreen } from "../components/SplashScreen";
import { Header } from "../components/Header";
import { Footer } from "../components/Footer";
import { Profile } from "../components/Profile";
import { Map } from "../components/Map";
import { ConfigureModal } from "../components/ConfigureModal";
import { ChatModal } from "../components/ChatModal";
import { NFCReader } from "../components/NFCReader";
import { AddEntry } from "../components/AddEntry";
import { LoobricateProfile } from "../components/LoobricateProfile";
import "./globals.css";
import { Inter, Space_Grotesk } from "next/font/google";
import Head from 'next/head';
import { CompanionSelection } from "../components/CompanionSelection";

const inter = Inter({ subsets: ['latin'] });
const spaceGrotesk = Space_Grotesk({ 
  subsets: ['latin'],
  variable: '--font-primary'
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
  
  // Add state for testing mobile view
  const [forceMobileView, setForceMobileView] = useState(false);
  
  // Check if we're on mobile when component mounts and when window resizes
  useEffect(() => {
    const checkIfMobile = () => {
      setIsMobile(window.innerWidth < 768 || forceMobileView);
    };
    
    // Initial check
    checkIfMobile();
    
    // Add event listener for window resize
    window.addEventListener('resize', checkIfMobile);
    
    // Cleanup
    return () => window.removeEventListener('resize', checkIfMobile);
  }, [forceMobileView]);
  
  // Apply mobile view class to body when in mobile mode
  useEffect(() => {
    if (isMobile || forceMobileView) {
      document.body.classList.add('mobile-view');
    } else {
      document.body.classList.remove('mobile-view');
    }
    
    return () => {
      document.body.classList.remove('mobile-view');
    };
  }, [isMobile, forceMobileView]);

  // Add state for the active loobricate when in LoobricateProfile view
  const [activeLoobricate, setActiveLoobricate] = useState<any>(null);

  // Fix for mobile viewport height
  useEffect(() => {
    const setAppHeight = () => {
      const doc = document.documentElement;
      doc.style.setProperty('--app-height', `${window.innerHeight}px`);
    };
    
    // Set initial height
    setAppHeight();
    
    // Update height on resize and orientation change
    window.addEventListener('resize', setAppHeight);
    window.addEventListener('orientationchange', setAppHeight);
    
    return () => {
      window.removeEventListener('resize', setAppHeight);
      window.removeEventListener('orientationchange', setAppHeight);
    };
  }, []);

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

  const renderAppContent = () => {
    switch (view) {
      case "Profile":
        return <Profile />;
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

  // Test button for toggling mobile view
  const TestMobileButton = () => {
    if (isAdminRoute) return null;
    
    return (
      <button
        onClick={() => setForceMobileView(!forceMobileView)}
        style={{
          position: 'fixed',
          right: '10px',
          top: '10px',
          zIndex: 9999,
          background: '#333',
          color: 'white',
          border: '1px solid #666',
          borderRadius: '4px',
          padding: '4px 8px',
          fontSize: '12px',
        }}
      >
        {forceMobileView ? 'Desktop View' : 'Test Mobile View'}
      </button>
    );
  };

  const renderMainContent = () => {
    if (isAdminRoute) {
      return children;
    }

    if (showSplash) {
      return <SplashScreen onClose={handleSplashComplete} />;
    }

    return (
      <div className={`app-layout ${isMobile || forceMobileView ? 'mobile-layout' : ''}`}>
        <Header 
          toggleView={handleToggleView}
          onConfigureClick={handleConfigureClick}
          activeView={view}
        />
        <div className="app-content">
          <div className="content-container">
            {renderAppContent()}
            {configureOpen && <ConfigureModal isOpen={configureOpen} onClose={handleCloseConfigure} />}
          </div>
        </div>
        <Footer />
      </div>
    );
  };

  return (
    <html lang="en">
      <Head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
      </Head>
      <body className={`${inter.className} ${spaceGrotesk.variable} bg-background-primary ${isMobile || forceMobileView ? 'mobile-view' : ''}`}>
        <GlobalStateProvider>
          <ModalProvider>
            <TestMobileButton />
            {isAdminRoute ? children : (
              showSplash ? (
                <SplashScreen onClose={handleSplashComplete} />
              ) : (
                <div className={`app-layout ${isMobile || forceMobileView ? 'mobile-layout' : ''}`}>
                  <Header 
                    toggleView={handleToggleView}
                    onConfigureClick={handleConfigureClick}
                    activeView={view}
                  />
                  <div className="app-content">
                    <div className="content-container">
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
      </body>
    </html>
  );
}