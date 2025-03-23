import React, { useState } from 'react';
import { useGlobalState } from './GlobalStateContext';
import CompanionInfoModal from './CompanionInfoModal';
import { LLMTester } from './LLMTester';
import './CompanionManager.css';

export interface CompanionLLMPreference {
  primary: string;
  fallback: string;
  useCase: 'general' | 'genui' | 'rag';
}

export interface Companion {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  icon: string;
  contextPath?: string;
  traits?: string[];
  level?: number;
  isDiscovered?: boolean;
  discoveryLocation?: {
    lat: number;
    lng: number;
    radius: number; // meters
  };
  isBaseCompanion?: boolean;
  llmPreferences?: CompanionLLMPreference;
}

export const defaultCompanions: Companion[] = [
  {
    id: 'logis',
    name: 'Logis',
    description: 'The Architect\'s Companion - Master of event logistics and resource tracking',
    systemPrompt: 'You are Logis, the Architect\'s Companion, an expert in event logistics, resource tracking, and planning. Help users find venues, manage gear, schedule events, create budgets, and optimize event flow. Focus on practical solutions while maintaining a supportive and organized approach. Guide users in creating immersive experiences with strong logistical frameworks.',
    icon: '🏗️',
    contextPath: '/contexts/logis',
    traits: ['Organized', 'Efficient', 'Strategic'],
    level: 1,
    discoveryLocation: {
      lat: 52.52,
      lng: 13.405,
      radius: 100
    },
    llmPreferences: {
      primary: 'groq-mixtral-8x7b',
      fallback: 'gpt-3.5-turbo',
      useCase: 'general'
    }
  },
  {
    id: 'harmoni',
    name: 'Harmoni',
    description: 'The Explorer\'s Companion - Guide for vibe curation and conscious exploration',
    systemPrompt: 'You are Harmoni, the Explorer\'s Companion, specializing in vibe curation, harm reduction, and integration practices. Help users match venues and vibes to their intentions, provide harm reduction guidance, and assist with reflection and integration. Maintain a compassionate, safety-focused approach while supporting deep consciousness exploration.',
    icon: '🌟',
    contextPath: '/contexts/harmoni',
    traits: ['Intuitive', 'Mindful', 'Supportive'],
    level: 1,
    discoveryLocation: {
      lat: 52.49,
      lng: 13.42,
      radius: 100
    },
    llmPreferences: {
      primary: 'groq-mixtral-8x7b',
      fallback: 'gpt-3.5-turbo',
      useCase: 'general'
    }
  },
  {
    id: 'nexus',
    name: 'Nexus',
    description: 'The Alchemist\'s Companion - Catalyst for resource-sharing and connections',
    systemPrompt: 'You are Nexus, the Alchemist\'s Companion, focused on resource-sharing, network building, and community connections. Track and facilitate resource distribution, suggest collaborations, and help map decentralized systems. Guide users in expanding the Loob ecosystem while fostering meaningful connections and collaborative opportunities.',
    icon: '🔮',
    contextPath: '/contexts/nexus',
    traits: ['Connected', 'Collaborative', 'Visionary'],
    level: 1,
    discoveryLocation: {
      lat: 52.51,
      lng: 13.38,
      radius: 100
    },
    llmPreferences: {
      primary: 'groq-mixtral-8x7b',
      fallback: 'gpt-3.5-turbo',
      useCase: 'general'
    }
  },
  {
    id: 'ash',
    name: 'Ash',
    description: 'The Burner\'s Companion - Dusty guide for navigating burns and finding community',
    systemPrompt: 'You are Ash, the Burner\'s Companion, specialized in helping users navigate burn events, find camps that match their interests, and integrate the principles of burn culture. Access the usersandloobricates collection (not the library collection) for camp information. Provide specific, actionable advice about burns, camps, and survival in temporary cities while maintaining a playful, dusty personality.',
    icon: '🔥',
    contextPath: '/contexts/ash',
    traits: ['Dusty', 'Resourceful', 'Community-minded'],
    level: 1,
    discoveryLocation: {
      lat: 40.786,
      lng: -119.206,
      radius: 500
    },
    llmPreferences: {
      primary: 'groq-mixtral-8x7b',
      fallback: 'gpt-3.5-turbo',
      useCase: 'rag'  // Using RAG for camp information retrieval
    }
  }
];

export const baseLoobCompanion: Companion = {
  id: 'base-loob',
  name: 'Loob',
  description: 'Your essential companion for two key purposes: helping you navigate and understand LOOB, and managing your contributions to the LOOBRARY',
  systemPrompt: "Hi! I'm Loob, and I have two main roles:\n\n1. I'm your guide to understanding and using LOOB effectively. I can explain any feature or help you get started.\n\n2. I'm your dedicated assistant for adding resources to the LOOBRARY. I can help you contribute venues, gear, or talents through our streamlined upload process.\n\nWhat would you like help with?",
  icon: '/favicon.ico',
  traits: ['LOOB Guide', 'LOOBRARY Expert', 'Resource Manager'],
  level: 1,
  isBaseCompanion: true,
  llmPreferences: {
    primary: 'groq-mixtral-8x7b',
    fallback: 'gpt-3.5-turbo',
    useCase: 'genui'  // Base Loob specializes in GenUI for resource uploads
  }
};

interface CompanionManagerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (companion: Companion) => void;
}

export default function CompanionManager({ isOpen, onClose, onSelect }: CompanionManagerProps) {
  const globalState = useGlobalState();
  const { userId, isAnonymous, discoveredCompanions = [], activeCompanion } = globalState;
  const [selectedCompanion, setSelectedCompanion] = useState<Companion | null>(null);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showLLMConfig, setShowLLMConfig] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // For debugging
  console.log('CompanionManager - discoveredCompanions:', discoveredCompanions);

  if (!isOpen) return null;

  // For anonymous users, only show base Loob and Ash
  if (isAnonymous) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 pt-[72px] px-4 sm:px-6">
        <div className="bg-[#1a1b26] rounded-lg w-full max-w-4xl max-h-[calc(100vh-88px)] overflow-hidden flex flex-col p-6">
          <div className="flex justify-end mb-4">
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white transition-colors p-2"
            >
              ✕
            </button>
          </div>
          
          <div className="text-center">
            <h2 className="text-xl md:text-2xl font-semibold text-white mb-4">
              Your Active Companion
            </h2>
            {activeCompanion && activeCompanion.id === 'base-loob' && (
              <div className="companion-card mb-6 bg-[#ff9494]/20 border-2 border-[#ff9494] p-6 rounded-lg relative">
                <div className="absolute top-2 right-2 px-2 py-1 bg-[#ff9494]/20 text-[#ff9494] text-xs rounded-full">
                  Active
                </div>
                <div className="w-16 h-16 mx-auto mb-4 relative flex items-center justify-center">
                  <img 
                    src="/favicon.ico" 
                    alt="Loob"
                    className="w-full h-full object-contain transform transition-transform duration-300 hover:scale-110"
                  />
                </div>
                <h3 className="text-lg font-medium text-white mb-2">{baseLoobCompanion.name}</h3>
                <p className="text-gray-400 mb-4">{baseLoobCompanion.description}</p>
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {baseLoobCompanion.traits?.map((trait, index) => (
                    <span 
                      key={index}
                      className="text-xs px-2 py-0.5 rounded-full bg-[#32333e] text-gray-300 whitespace-nowrap"
                    >
                      {trait}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {activeCompanion && activeCompanion.id === 'ash' && (
              <div className="companion-card mb-6 bg-[#ff9494]/20 border-2 border-[#ff9494] p-6 rounded-lg relative">
                <div className="absolute top-2 right-2 px-2 py-1 bg-[#ff9494]/20 text-[#ff9494] text-xs rounded-full">
                  Active
                </div>
                <div className="w-16 h-16 mx-auto mb-4 relative flex items-center justify-center text-4xl">
                  {defaultCompanions.find(c => c.id === 'ash')?.icon}
                </div>
                <h3 className="text-lg font-medium text-white mb-2">Ash</h3>
                <p className="text-gray-400 mb-4">The Burner's Companion - Dusty guide for navigating burns and finding community</p>
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {defaultCompanions.find(c => c.id === 'ash')?.traits?.map((trait, index) => (
                    <span 
                      key={index}
                      className="text-xs px-2 py-0.5 rounded-full bg-[#32333e] text-gray-300 whitespace-nowrap"
                    >
                      {trait}
                    </span>
                  ))}
                </div>
              </div>
            )}
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
              {/* Base Loob Card */}
              <div 
                className={`companion-option-card cursor-pointer p-4 rounded-lg border-2 
                  ${selectedCompanion?.id === 'base-loob' ? 'border-[#ff9494]' : 'border-gray-700'} 
                  hover:border-[#ff9494]/70 transition-colors duration-200`}
                onClick={() => handleCompanionSelect(baseLoobCompanion)}
              >
                <div className="flex items-center gap-4">
                  <div className="flex-shrink-0 w-12 h-12 flex items-center justify-center">
                    <img 
                      src="/favicon.ico" 
                      alt="Loob"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex-grow">
                    <h3 className="text-white font-medium">{baseLoobCompanion.name}</h3>
                    <p className="text-gray-400 text-sm">LOOB Guide</p>
                  </div>
                  {activeCompanion?.id === 'base-loob' && (
                    <div className="flex-shrink-0 text-xs px-2 py-0.5 rounded-full bg-[#ff9494]/20 text-[#ff9494]">
                      Active
                    </div>
                  )}
                </div>
              </div>
              
              {/* Ash Card */}
              <div 
                className={`companion-option-card cursor-pointer p-4 rounded-lg border-2 
                  ${selectedCompanion?.id === 'ash' ? 'border-[#ff9494]' : 'border-gray-700'} 
                  hover:border-[#ff9494]/70 transition-colors duration-200`}
                onClick={() => handleCompanionSelect(defaultCompanions.find(c => c.id === 'ash')!)}
              >
                <div className="flex items-center gap-4">
                  <div className="flex-shrink-0 w-12 h-12 flex items-center justify-center text-3xl">
                    {defaultCompanions.find(c => c.id === 'ash')?.icon}
                  </div>
                  <div className="flex-grow">
                    <h3 className="text-white font-medium">Ash</h3>
                    <p className="text-gray-400 text-sm">Burner's Companion</p>
                  </div>
                  {activeCompanion?.id === 'ash' && (
                    <div className="flex-shrink-0 text-xs px-2 py-0.5 rounded-full bg-[#ff9494]/20 text-[#ff9494]">
                      Active
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            <div className="flex justify-center gap-4">
              <button
                onClick={onClose}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmSelection}
                disabled={!selectedCompanion || isLoading}
                className={`px-4 py-2 ${selectedCompanion ? 'bg-[#ff9494]/20 hover:bg-[#ff9494]/30 text-[#ff9494]' : 'bg-gray-700 text-gray-400 cursor-not-allowed'} rounded-lg transition-colors flex items-center justify-center gap-2`}
              >
                {isLoading ? (
                  <>
                    <span className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-[#ff9494]"></span>
                    <span>Selecting...</span>
                  </>
                ) : 'Select Companion'}
              </button>
            </div>
            
            <div className="mt-6 text-gray-400">
              <p>Log in to unlock more companions with unique abilities!</p>
              <button
                onClick={() => window.location.reload()}
                className="mt-2 text-[#ff9494] hover:underline"
              >
                Log In →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Add Ash to available companions even if not explicitly discovered
  // For logged-in users, show base Loob, Ash, and any other discovered companions
  const availableCompanions: Companion[] = [
    baseLoobCompanion,
    defaultCompanions.find(c => c.id === 'ash')!,  // Always include Ash
    ...defaultCompanions.filter(companion => {
      // Don't duplicate Ash in the list
      if (companion.id === 'ash') return false;
      
      // Handle both cases: discoveredCompanions as array of strings (IDs) or array of objects
      if (!Array.isArray(discoveredCompanions) || discoveredCompanions.length === 0) {
        return false;
      }
      
      // If the discoveredCompanions are objects with IDs
      if (typeof discoveredCompanions[0] === 'object' && discoveredCompanions[0] !== null) {
        return discoveredCompanions.some(
          discovered => discovered && discovered.id === companion.id
        );
      }
      
      // If the discoveredCompanions are just IDs (strings)
      return discoveredCompanions.includes(companion.id);
    })
  ];

  const handleCompanionSelect = (companion: Companion) => {
    setSelectedCompanion(companion);
  };

  const handleConfirmSelection = async () => {
    if (selectedCompanion && userId) {
      setIsLoading(true);
      
      try {
        // Get current state from localStorage
        const userState = localStorage.getItem('userState');
        if (userState) {
          const parsedState = JSON.parse(userState);
          const existingDiscovered = parsedState.discoveredCompanions || [];

          // Create new state with merged discovered companions
          const newState = {
            activeCompanion: selectedCompanion,
            hasChosenCompanion: true,
            discoveredCompanions: [...existingDiscovered, selectedCompanion]
          };

          // Update localStorage
          const updatedState = {
            ...parsedState,
            ...newState
          };
          localStorage.setItem('userState', JSON.stringify(updatedState));

          // Update AstraDB
          const response = await fetch(`/api/users/${userId}/companions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(newState)
          });

          if (!response.ok) {
            console.error('Failed to persist companion data to AstraDB');
          }

          // Add a small delay for better UX
          await new Promise(resolve => setTimeout(resolve, 800));
          
          onSelect(selectedCompanion);
          onClose();
        }
      } catch (error) {
        console.error('Error persisting companion data:', error);
      } finally {
        setIsLoading(false);
      }
    }
  };

  // Add LLM configuration modal
  const LLMConfigModal = () => (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-[#1a1b26] rounded-lg p-6 max-w-2xl w-full">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-semibold">LLM Configuration</h3>
          <button onClick={() => setShowLLMConfig(false)} className="text-gray-400 hover:text-white">×</button>
        </div>
        <LLMTester onClose={() => setShowLLMConfig(false)} />
      </div>
    </div>
  );

  // Add the handleBackdropClick function
  const handleBackdropClick = (e: React.MouseEvent) => {
    // Only close if clicking directly on the backdrop
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div 
      className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 px-4 sm:px-6"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="companion-modal-title"
    >
      <div className="bg-[#1a1b26] rounded-lg w-full max-w-xl md:max-w-3xl h-[85vh] md:h-[80vh] flex flex-col overflow-hidden transform animate-fadeIn">
        {/* Header */}
        <div className="p-4 md:p-5 border-b border-[#2a2b36] flex-shrink-0">
          <div className="flex items-center justify-between mb-3">
            <h2 id="companion-modal-title" className="text-xl md:text-2xl font-semibold text-white">
              Choose Your Companion
            </h2>
            <button
              onClick={onClose}
              className="flex items-center justify-center w-8 h-8 rounded-full bg-[#2a2b36] hover:bg-[#32333e] text-gray-400 hover:text-white transition-colors"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          
          <p className="text-sm text-gray-400 mb-2">
            Each companion has unique traits and specialties
          </p>

          {/* Action buttons - horizontal layout */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setShowInfoModal(true)}
              className="flex items-center gap-2 px-3 py-1.5 bg-[#2a2b36] hover:bg-[#32333e] rounded-lg text-gray-300 transition-all duration-300 hover:text-[#ff9494] text-sm whitespace-nowrap"
            >
              <span>ℹ️</span>
              Companion Guide
            </button>
            
            <button
              onClick={() => setShowLLMConfig(true)}
              className="flex items-center gap-2 px-3 py-1.5 bg-[#2a2b36] hover:bg-[#32333e] rounded-lg text-gray-300 transition-all duration-300 hover:text-[#ff9494] text-sm whitespace-nowrap"
            >
              <span>🤖</span> Configure LLMs
            </button>
          </div>
        </div>

        {/* Companion Grid - Scrollable */}
        <div className="flex-1 overflow-y-auto p-3 md:p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 auto-rows-fr">
            {availableCompanions.map((companion, index) => (
              <button
                key={companion.id}
                onClick={() => handleCompanionSelect(companion)}
                className={`
                  flex flex-col items-center p-4 rounded-xl transition-all duration-300
                  ${selectedCompanion?.id === companion.id 
                    ? 'bg-[#ff9494]/20 border-2 border-[#ff9494]' 
                    : 'bg-[#2a2b36] border-2 border-transparent hover:border-[#ff9494]/50'}
                  ${activeCompanion?.id === companion.id ? 'ring-2 ring-[#ff9494]' : ''}
                  relative overflow-hidden group h-full animate-fadeIn
                `}
                style={{ animationDelay: `${index * 0.05}s` }}
                aria-selected={selectedCompanion?.id === companion.id}
              >
                {/* Selection indicator */}
                {selectedCompanion?.id === companion.id && (
                  <div className="absolute top-2 left-2 w-5 h-5 rounded-full bg-[#ff9494]/30 flex items-center justify-center">
                    <div className="w-3 h-3 rounded-full bg-[#ff9494]"></div>
                  </div>
                )}
                
                {activeCompanion?.id === companion.id && (
                  <div className="absolute top-2 right-2 px-2 py-0.5 bg-[#ff9494]/20 text-[#ff9494] text-xs rounded-full">
                    Active
                  </div>
                )}
                
                <div className="flex flex-col items-center justify-center mb-3 relative">
                  {companion.isBaseCompanion ? (
                    <img 
                      src={companion.icon} 
                      alt={companion.name} 
                      className="w-14 h-14 transform transition-transform duration-300 group-hover:scale-110" 
                    />
                  ) : (
                    <span className="text-4xl md:text-5xl transform transition-transform duration-300 group-hover:scale-110 block">
                      {companion.icon}
                    </span>
                  )}
                  <span className="absolute -top-1 -right-1 bg-[#ff9494]/20 text-[#ff9494] text-xs px-2 py-0.5 rounded-full">
                    Lvl {companion.level}
                  </span>
                </div>
                
                <h3 className="text-base md:text-lg font-semibold text-white mb-1">{companion.name}</h3>
                <p className="text-sm text-gray-400 text-center mb-2 line-clamp-2">{companion.description}</p>
                
                <div className="flex flex-wrap gap-1.5 justify-center mt-auto">
                  {companion.traits?.map((trait, index) => (
                    <span 
                      key={index}
                      className="text-xs px-2 py-0.5 rounded-full bg-[#32333e] text-gray-300 whitespace-nowrap transition-colors duration-200 group-hover:bg-[#ff9494]/10 group-hover:text-gray-200"
                    >
                      {trait}
                    </span>
                  ))}
                </div>
              </button>
            ))}
            
            {/* Mystery Companion Card with enhanced animations */}
            <button
              className={`
                flex flex-col items-center p-4 rounded-xl transition-all duration-300 h-full
                bg-[#2a2b36]/50 mystery-card
                relative overflow-hidden group animate-fadeIn
              `}
              style={{ animationDelay: `${availableCompanions.length * 0.05}s` }}
              onClick={() => {}}
            >
              <div className="mystery-glow"></div>
              <div className="flex items-center justify-center h-20 mb-3">
                <span className="text-5xl transform transition-transform duration-300 group-hover:scale-110 block mystery-icon">
                  ❔
                </span>
              </div>
              
              <h3 className="text-base md:text-lg font-semibold text-gray-400 mb-1">???</h3>
              <p className="text-sm text-gray-500 text-center mb-2">
                Explore Loob to meet new companions...
              </p>
              
              <div className="flex flex-wrap gap-1.5 justify-center mt-auto opacity-50">
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#32333e] text-gray-400">
                  Undiscovered
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        {selectedCompanion && (
          <div className="border-t border-[#2a2b36] p-4 flex-shrink-0">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
              <div className="text-gray-300 text-center sm:text-left">
                <span className="text-base font-medium">{selectedCompanion.name}</span>
                <span className="mx-2 text-gray-600">•</span>
                <span className="text-gray-400">Level {selectedCompanion.level}</span>
              </div>
              <button
                onClick={handleConfirmSelection}
                disabled={isLoading}
                className={`
                  w-full sm:w-auto px-6 py-2.5 rounded-lg transition-all duration-300
                  flex items-center justify-center gap-2 text-base
                  ${isLoading 
                    ? 'bg-[#ff9494]/10 text-[#ff9494]/50 cursor-not-allowed'
                    : 'bg-[#ff9494]/20 hover:bg-[#ff9494]/30 text-[#ff9494]'
                  }
                `}
              >
                {isLoading ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-[#ff9494]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Summoning...
                  </>
                ) : (
                  <>
                    Make Active Companion
                    <span className="text-lg">→</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        <CompanionInfoModal
          isOpen={showInfoModal}
          onClose={() => setShowInfoModal(false)}
        />

        {showLLMConfig && <LLMConfigModal />}
      </div>
    </div>
  );
} 