"use client";

import React, { useState, useEffect } from "react";
import ChatModal from "../components/ChatModal";
import ModalOverlay from "../components/ModalOverlay";
import ConfigureModal from "../components/ConfigureModal";
import Profile from "../components/Profile";
import { Map } from "../components/Map";
import NFCReader from "../components/NFCReader";
import AddEntry from "../components/AddEntry";
import LoobricateProfile from "../components/LoobricateProfile";
import CompanionSelection from '../components/CompanionSelection';
import { useGlobalState } from '../components/GlobalStateContext';

export default function Page() {
  const { hasChosenCompanion, setUserState, activeCompanion, isAnonymous, view, setView, activeLoobricate, setActiveLoobricate } = useGlobalState();
  const [showModal, setShowModal] = useState(false);
  const [configureOpen, setConfigureOpen] = useState(false);
  const [showCompanionSelection, setShowCompanionSelection] = useState(false);

  useEffect(() => {
    // Only show companion selection for logged-in users without a companion
    const shouldShowSelection = !isAnonymous && !hasChosenCompanion && !activeCompanion;
    
    console.log('Companion Selection State:', {
      isAnonymous,
      hasChosenCompanion,
      activeCompanion,
      shouldShowSelection
    });

    setShowCompanionSelection(shouldShowSelection);
  }, [isAnonymous, hasChosenCompanion, activeCompanion]);

  const handleToggleView = (newView: "Chat" | "Profile" | "Map" | "NFCReader" | "AddEntry" | "LoobricateProfile") => {
    setView(newView);
  };

  const handleConfigureClick = () => {
    setConfigureOpen(true);
  };

  const handleCompanionSelect = (servitor) => {
    console.log('Companion Selected:', servitor);
    
    // Update both the active companion and mark as chosen
    setUserState({ 
      activeCompanion: servitor,
      hasChosenCompanion: true 
    });

    // Update localStorage to persist the selection
    const userState = localStorage.getItem('userState');
    if (userState) {
      const updatedState = {
        ...JSON.parse(userState),
        activeCompanion: servitor,
        hasChosenCompanion: true
      };
      localStorage.setItem('userState', JSON.stringify(updatedState));
    }
    
    setShowCompanionSelection(false);
  };

  // Function to render the current view
  const renderView = () => {
    switch (view) {
      case "Profile":
        return <Profile />;
      case "Map":
        return <Map />;
      case "AddEntry":
        return <AddEntry />;
      case "LoobricateProfile":
        return activeLoobricate ? (
          <LoobricateProfile
            loobricate={activeLoobricate}
            onClose={() => {
              setActiveLoobricate(null);
              setView("Map"); // Or whatever the previous view was
            }}
            onUpdate={(updatedLoobricate) => {
              // Transform LoobricateData to Loobricate
              const transformedLoobricate = {
                ...updatedLoobricate,
                dataType: 'loobricate' as const,
                type: (updatedLoobricate.type || 'community') as 'community' | 'venue' | 'gear' | 'talent',
                description: updatedLoobricate.description || '',
                address: updatedLoobricate.addressLine1 ? `${updatedLoobricate.addressLine1}, ${updatedLoobricate.city || 'Berlin'}` : '',
                adminUsername: updatedLoobricate.adminUsername || '',
                tags: updatedLoobricate.tags || [],
                members: updatedLoobricate.members || [],
                admins: updatedLoobricate.admins || []
              };
              setActiveLoobricate(transformedLoobricate);
            }}
          />
        ) : null;
      case "Chat":
        return (
          <ChatModal
            onConfigureOpen={handleConfigureClick}
            showModal={() => setShowModal(true)}
          />
        );
      case "NFCReader":
        return <NFCReader />;
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col h-screen bg-black text-white">
      {/* Main Content Area */}
      <main className="flex-1 relative">
        {renderView()}
        {configureOpen && <ConfigureModal onClose={() => setConfigureOpen(false)} />}
      </main>

      {/* Footer */}
      <footer className="p-4 bg-gray-800 text-center">Footer content here</footer>
    </div>
  );
}
