"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  UserIcon,
  MapIcon,
  Cog6ToothIcon,
  QrCodeIcon,
  PlusCircleIcon,
  ArrowLeftIcon,
  RectangleStackIcon,
} from "@heroicons/react/24/outline";
import "./Header.css";
import Image from 'next/image';
import { Settings } from './Settings';
import { ViewType } from './HomePage';

interface HeaderProps {
  toggleView: (view: ViewType) => void;
  activeView: ViewType;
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
  const [selectedLlm, setSelectedLlm] = useState<string>('gpt-3.5-turbo');
  
  // Add state to track if we're on mobile
  const [isMobile, setIsMobile] = useState(false);
  
  // Add state to track the last main navigation selection (Chat or Map)
  const [lastMainView, setLastMainView] = useState<"Chat" | "Map">("Chat");

  // The "+" button opens a small menu: add an entry or browse the Loobrary.
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement | null>(null);

  // Update the selected LLM when settings are opened
  useEffect(() => {
    if (isSettingsOpen && typeof window !== 'undefined') {
      setSelectedLlm(localStorage.getItem('llm') || 'gpt-3.5-turbo');
    }
  }, [isSettingsOpen]);

  useEffect(() => {
    const checkIfMobile = () => {
      setIsMobile(window.innerWidth < 640);
    };
    
    // Set the correct mobile state
    if (typeof window !== 'undefined') {
      checkIfMobile();
      window.addEventListener('resize', checkIfMobile);
    }
    
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', checkIfMobile);
      }
    };
  }, []);
  
  // Update lastMainView only when Chat or Map is explicitly selected
  useEffect(() => {
    if (activeView === "Chat" || activeView === "Map") {
      setLastMainView(activeView);
    }
  }, [activeView]);

  // Close the "+" menu whenever navigation happens.
  useEffect(() => {
    setIsAddMenuOpen(false);
  }, [activeView]);

  // Close the "+" menu on outside click or Escape.
  useEffect(() => {
    if (!isAddMenuOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(event.target as Node)) {
        setIsAddMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsAddMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isAddMenuOpen]);
  
  // Custom handler for main navigation views to update the lastMainView
  const handleMainViewToggle = (view: "Chat" | "Map") => {
    setLastMainView(view);
    toggleView(view);
  };

  const handleAddMenuSelect = (view: "AddEntry" | "Loobrary") => {
    setIsAddMenuOpen(false);
    toggleView(view);
  };

  const isAddMenuActive = activeView === "AddEntry" || activeView === "Loobrary";
  // Views that belong to one of the two centre tabs. Anything else (Loobrary,
  // AddEntry, NFC, ...) is not a tab, so the pill should not pretend one is active.
  const isMainView =
    activeView === "Chat" || activeView === "Map" || activeView === "LoobricateProfile";
  
  return (
    <>
      <header className="header-container" style={{ zIndex: 50 }}>
        {/* Left Section */}
        <div className={`left-icons ${isMobile ? 'mobile-left-icons' : ''}`}>
          {showBackButton ? (
            // Back button for LoobricateProfile view
            <button
              className="icon-button"
              onClick={() => toggleView("Map")}
              aria-label="Back to Map"
              title="Back to the map"
            >
              <ArrowLeftIcon className="h-6 w-6" />
            </button>
          ) : (
            <>
              {/* "+" menu: add to the Loobrary or browse it */}
              <div className="header-add" ref={addMenuRef}>
                <button
                  className={`icon-button ${
                    isAddMenuActive || isAddMenuOpen ? "active" : ""
                  }`}
                  onClick={() => setIsAddMenuOpen((open) => !open)}
                  aria-label="Add menu"
                  title="Add to the Loobrary or browse it"
                  aria-haspopup="menu"
                  aria-expanded={isAddMenuOpen}
                  aria-controls="header-add-menu"
                >
                  <PlusCircleIcon className="h-6 w-6" />
                </button>

                {isAddMenuOpen && (
                  <div
                    className="header-add-menu"
                    id="header-add-menu"
                    role="menu"
                    aria-label="Add menu"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      className={`header-add-menu__item ${
                        activeView === "AddEntry" ? "is-active" : ""
                      }`}
                      onClick={() => handleAddMenuSelect("AddEntry")}
                    >
                      <PlusCircleIcon className="header-add-menu__icon" aria-hidden="true" />
                      <span className="header-add-menu__text">
                        <strong>Add an entry</strong>
                        <small>Lend gear or a skill</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={`header-add-menu__item ${
                        activeView === "Loobrary" ? "is-active" : ""
                      }`}
                      onClick={() => handleAddMenuSelect("Loobrary")}
                    >
                      <RectangleStackIcon className="header-add-menu__icon" aria-hidden="true" />
                      <span className="header-add-menu__text">
                        <strong>Loobrary</strong>
                        <small>Browse what the village shares</small>
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* NFC Reader Icon */}
              <button
                className={`icon-button ${
                  activeView === "NFCReader" ? "active" : ""
                }`}
                onClick={() => toggleView("NFCReader")}
                aria-label="NFC Reader"
                title="Scan an NFC tag"
              >
                <QrCodeIcon className="h-6 w-6" />
              </button>
            </>
          )}
        </div>

        <div
          className={`slider-container ${isMobile ? 'mobile-slider-container' : ''} ${
            isMainView ? '' : 'is-detached'
          }`}
        >
          <div
            className={`slider-pill ${
              isMainView
                ? lastMainView === "Chat"
                  ? "active-chat"
                  : "active-discover"
                : "is-hidden"
            }`}
          ></div>
          <button
            className={`slider-button ${
              activeView === "Chat" ? "active" : ""
            }`}
            aria-label="Chat"
            aria-current={activeView === "Chat" ? "page" : undefined}
            onClick={() => handleMainViewToggle("Chat")}
          >
            <Image 
              src="/favicon.ico"
              alt="Loob"
              width={40}
              height={40}
              className="mr-1"
            />
            {!isMobile && <span className="ml-1">Chat</span>}
          </button>

          <button
            className={`slider-button ${
              activeView === "Map" || activeView === "LoobricateProfile" ? "active" : ""
            }`}
            onClick={() => handleMainViewToggle("Map")}
            aria-label="Explore the map"
            aria-current={
              activeView === "Map" || activeView === "LoobricateProfile"
                ? "page"
                : undefined
            }
          >
            {!isMobile && <span className="mr-1">Explore</span>}
            <MapIcon className="h-6 w-6 ml-1" />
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
            title="Your profile"
          >
            <UserIcon className="h-6 w-6" />
          </button>

          {/* Settings Icon */}
          <button
            className="icon-button"
            onClick={() => setIsSettingsOpen(true)}
            aria-label="Settings"
            title="Settings"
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
        llm={selectedLlm}
        similarityMetric="cosine" // Default similarity metric
        setConfiguration={() => {}} // Empty function since you don't need this anymore
      />
    </>
  );
};
