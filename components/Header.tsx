"use client";

import React, { useState, useEffect } from "react";
import {
  UserIcon,
  MapIcon,
  Cog6ToothIcon,
  QrCodeIcon,
  PlusCircleIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import "./Header.css";
import Image from 'next/image';
import { Settings } from './Settings';

interface HeaderProps {
  toggleView: (view: "Chat" | "Profile" | "Map" | "NFCReader" | "AddEntry" | "LoobricateProfile") => void;
  activeView: "Chat" | "Profile" | "Map" | "NFCReader" | "AddEntry" | "LoobricateProfile";
  onConfigureClick: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  toggleView,
  activeView,
}) => {
  // Determine if we're in a special view that needs a back button
  const showBackButton = activeView === "LoobricateProfile";
  
  // Add state for settings modal
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  
  // Add state to track if we're on mobile
  const [isMobile, setIsMobile] = useState(false);
  
  // Check if we're on mobile when component mounts and when window resizes
  useEffect(() => {
    const checkIfMobile = () => {
      const isMobileWidth = window.innerWidth < 768;
      const hasMobileClass = document.body.classList.contains('mobile-view');
      setIsMobile(isMobileWidth || hasMobileClass);
    };
    
    // Initial check
    checkIfMobile();
    
    // Add event listener for window resize
    window.addEventListener('resize', checkIfMobile);
    
    // Create a MutationObserver to watch for class changes on body
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.attributeName === 'class') {
          checkIfMobile();
        }
      });
    });
    
    // Start observing the body for class changes
    observer.observe(document.body, { attributes: true });
    
    // Cleanup
    return () => {
      window.removeEventListener('resize', checkIfMobile);
      observer.disconnect();
    };
  }, []);
  
  return (
    <>
      <header className="header-container">
        {/* Left Section */}
        <div className={`left-icons ${isMobile ? 'mobile-left-icons' : ''}`}>
          {showBackButton ? (
            // Back button for LoobricateProfile view
            <button
              className="icon-button"
              onClick={() => toggleView("Map")}
              aria-label="Back to Map"
            >
              <ArrowLeftIcon className="h-6 w-6" />
            </button>
          ) : (
            <>
              {/* Add Entry Icon */}
              <button
                className={`icon-button ${
                  activeView === "AddEntry" ? "active" : ""
                }`}
                onClick={() => toggleView("AddEntry")}
                aria-label="Add Entry"
              >
                <PlusCircleIcon className="h-6 w-6" />
              </button>

              {/* NFC Reader Icon */}
              <button
                className={`icon-button ${
                  activeView === "NFCReader" ? "active" : ""
                }`}
                onClick={() => toggleView("NFCReader")}
                aria-label="NFC Reader"
              >
                <QrCodeIcon className="h-6 w-6" />
              </button>
            </>
          )}
        </div>

        <div className={`slider-container ${isMobile ? 'mobile-slider-container' : ''}`}>
          <div
            className={`slider-pill ${
              activeView === "Chat" || activeView === "LoobricateProfile" 
                ? "active-chat" 
                : "active-discover"
            }`}
          ></div>
          <button
            className={`slider-button flex items-center justify-center ${
              activeView === "Chat" ? "active" : ""
            }`}
            onClick={() => toggleView("Chat")}
          >
            <Image 
              src="/favicon.ico"
              alt="Loob"
              width={24}
              height={24}
              className="h-6 w-6 mr-2"
            />
            {!isMobile && "Chat"}
          </button>

          <button
            className={`slider-button flex items-center justify-center ${
              activeView === "Map" || activeView === "LoobricateProfile" ? "active" : ""
            }`}
            onClick={() => toggleView("Map")}
          >
            {!isMobile && "Explore"}
            <MapIcon className="h-6 w-6 ml-2" />
          </button>
        </div>

        {/* Right Section */}
        <div className={`right-icons ${isMobile ? 'mobile-right-icons' : ''}`}>
          {/* Profile Icon */}
          <button
            className={`icon-button ${
              activeView === "Profile" ? "active" : ""
            }`}
            onClick={() => toggleView("Profile")}
            aria-label="Profile"
          >
            <UserIcon className="h-6 w-6" />
          </button>

          {/* Settings Icon */}
          <button
            className="icon-button"
            onClick={() => setIsSettingsOpen(true)}
            aria-label="Settings"
          >
            <Cog6ToothIcon className="h-6 w-6" />
          </button>
        </div>
      </header>
      
      {/* Settings Modal */}
      <Settings
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        useRag={true} // Default to true since you mentioned RAG is always on
        llm="gpt-4" // Default LLM
        similarityMetric="cosine" // Default similarity metric
        setConfiguration={() => {}} // Empty function since you don't need this anymore
      />
    </>
  );
};

