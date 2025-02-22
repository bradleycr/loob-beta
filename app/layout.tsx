"use client";

import React, { useState, useEffect } from "react";
import { GlobalStateProvider, useGlobalState } from "../components/GlobalStateContext";
import { createBrowserClient } from '@supabase/ssr';
import { usePathname } from 'next/navigation';
import SplashScreen from "../components/SplashScreen";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Profile from "../components/Profile";
import { Map } from "../components/Map";
import ConfigureModal from "../components/ConfigureModal";
import ChatSection from "../components/ChatModal";
import NFCReader from "../components/NFCReader";
import AddEntry from "../components/AddEntry";
import "./globals.css";
import { Inter, Space_Grotesk } from "next/font/google";
import Head from 'next/head';
import CompanionSelection from "../components/CompanionSelection";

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
  const [view, setView] = useState<"Chat" | "Profile" | "Map" | "NFCReader" | "AddEntry">("Chat");
  const [configureOpen, setConfigureOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const pathname = usePathname();

  const handleSplashComplete = () => {
    setShowSplash(false);
  };

  const isAdminRoute = pathname?.startsWith('/admin');

  const handleToggleView = (
    newView: "Chat" | "Profile" | "Map" | "NFCReader" | "AddEntry"
  ) => {
    setView(newView);
  };

  const handleConfigureClick = () => setConfigureOpen(true);
  const handleCloseConfigure = () => setConfigureOpen(false);

  const renderAppContent = () => {
    switch (view) {
      case "Profile":
        return <Profile />;
      case "Map":
        return <Map />;
      case "NFCReader":
        return <NFCReader />;
      case "AddEntry":
        return <AddEntry />;
      case "Chat":
      default:
        return (
          <ChatSection
            onConfigureOpen={handleConfigureClick}
            showModal={() => {}}
          />
        );
    }
  };

  const renderMainContent = () => {
    if (isAdminRoute) {
      return children;
    }

    if (showSplash) {
      return <SplashScreen onClose={handleSplashComplete} />;
    }

    return (
      <div className="app-layout">
        <Header 
          toggleView={handleToggleView}
          onConfigureClick={handleConfigureClick}
          activeView={view}
        />
        <div className="app-content">
          <div className="content-container">
            {renderAppContent()}
            {configureOpen && <ConfigureModal onClose={handleCloseConfigure} />}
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
      </Head>
      <body className={`${inter.className} ${spaceGrotesk.variable} bg-background-primary`}>
        <GlobalStateProvider>
          {isAdminRoute ? children : (
            showSplash ? (
              <SplashScreen onClose={handleSplashComplete} />
            ) : (
              <div className="app-layout">
                <Header 
                  toggleView={handleToggleView}
                  onConfigureClick={handleConfigureClick}
                  activeView={view}
                />
                <div className="app-content">
                  <div className="content-container">
                    {renderAppContent()}
                    {configureOpen && <ConfigureModal onClose={handleCloseConfigure} />}
                  </div>
                </div>
                <Footer />
              </div>
            )
          )}
        </GlobalStateProvider>
      </body>
    </html>
  );
}