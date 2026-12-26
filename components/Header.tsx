"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  UserIcon,
  MapIcon,
  Cog6ToothIcon,
  QrCodeIcon,
  PlusCircleIcon,
  ArrowLeftIcon,
  ChatBubbleLeftIcon,
  BookOpenIcon,
} from "@heroicons/react/24/outline";
import "./Header.css";
import { Settings } from './Settings';
import { ViewType } from './HomePage';

interface HeaderProps {
  toggleView: (view: ViewType) => void;
  activeView: ViewType;
  onConfigureClick: () => void;
  /** The /settings route opens the app with Settings showing. */
  openSettings?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  toggleView,
  activeView,
  openSettings = false,
}) => {
  // Add state for settings modal
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedLlm, setSelectedLlm] = useState<string>('gpt-3.5-turbo');
  
  // Add state to track if we're on mobile
  const [isMobile, setIsMobile] = useState(false);

  // The place page carries its own 44px back button over the cover, so the
  // header arrow is only for the mobile bottom bar: on a wide screen the two
  // sat side by side. One back arrow per screen.
  const showBackButton = activeView === "LoobricateProfile" && isMobile;

  // The "+" button opens a small menu: add an entry or scan a code or tag.
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement | null>(null);

  // Opened directly at /settings: show the dialog on arrival.
  useEffect(() => {
    if (openSettings) setIsSettingsOpen(true);
  }, [openSettings]);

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
  
  // The pill follows the view that is actually open, so a jump from a chat link
  // (which does not go through this header) still highlights the right tab.
  const handleMainViewToggle = (view: "Map" | "Chat" | "Loobrary") => {
    toggleView(view);
  };

  const handleAddMenuSelect = (view: "AddEntry" | "NFCReader") => {
    setIsAddMenuOpen(false);
    toggleView(view);
  };

  // Views that belong to the "+" menu: add an entry, or scan a code or tag.
  const isAddMenuActive = activeView === "AddEntry" || activeView === "NFCReader";
  // Views that belong to one of the three centre tabs. Anything else
  // (AddEntry, NFCReader, Profile, ...) is not a tab, so the pill stays hidden.
  const isMainView =
    activeView === "Map" ||
    activeView === "LoobricateProfile" ||
    activeView === "Chat" ||
    activeView === "Loobrary";
  const pillClass = !isMainView
    ? "is-hidden"
    : activeView === "Chat"
      ? "active-chat"
      : activeView === "Loobrary"
        ? "active-library"
        : "active-explore";
  const onExplore = activeView === "Map" || activeView === "LoobricateProfile";
  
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
            /* "+" menu: add an entry, or scan a QR code / NFC tag */
            <div className="header-add" ref={addMenuRef}>
              <button
                className={`icon-button ${
                  isAddMenuActive || isAddMenuOpen ? "active" : ""
                }`}
                onClick={() => setIsAddMenuOpen((open) => !open)}
                aria-label="Add menu"
                title="Add an entry or scan a code"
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
                      <small>Share gear, a space or a skill</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={`header-add-menu__item ${
                      activeView === "NFCReader" ? "is-active" : ""
                    }`}
                    onClick={() => handleAddMenuSelect("NFCReader")}
                  >
                    <QrCodeIcon className="header-add-menu__icon" aria-hidden="true" />
                    <span className="header-add-menu__text">
                      <strong>Scan a code or tag</strong>
                      <small>QR code or NFC sticker</small>
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div
          className={`slider-container ${isMobile ? 'mobile-slider-container' : ''} ${
            isMainView ? '' : 'is-detached'
          }`}
        >
          <div className={`slider-pill ${pillClass}`}></div>

          <button
            className={`slider-button ${onExplore ? "active" : ""}`}
            onClick={() => handleMainViewToggle("Map")}
            aria-label="Explore the map"
            aria-current={onExplore ? "page" : undefined}
          >
            <MapIcon className="h-6 w-6 slider-button__icon" aria-hidden="true" />
            {!isMobile && <span className="slider-button__label">Explore</span>}
          </button>

          <button
            className={`slider-button ${activeView === "Chat" ? "active" : ""}`}
            aria-label="Chat"
            aria-current={activeView === "Chat" ? "page" : undefined}
            onClick={() => handleMainViewToggle("Chat")}
          >
            <ChatBubbleLeftIcon className="h-6 w-6 slider-button__icon" aria-hidden="true" />
            {!isMobile && <span className="slider-button__label">Chat</span>}
          </button>

          <button
            className={`slider-button ${activeView === "Loobrary" ? "active" : ""}`}
            aria-label="Loobrary"
            aria-current={activeView === "Loobrary" ? "page" : undefined}
            onClick={() => handleMainViewToggle("Loobrary")}
          >
            <BookOpenIcon className="h-6 w-6 slider-button__icon" aria-hidden="true" />
            {!isMobile && <span className="slider-button__label">Loobrary</span>}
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
