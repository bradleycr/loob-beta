'use client';

import React, { useState, useEffect, useRef } from "react";
import { useGlobalState } from "./GlobalStateContext";
import { Dropdown } from "./Dropdown";
import dynamic from 'next/dynamic';
import "./Settings.css";
import { FEATURES } from '@/lib/featureFlags';
import { FaCog, FaBuilding, FaTelegram, FaBroadcastTower, FaMagic, FaSpinner, FaStar, FaUser, FaPalette, FaVideo, FaMusic, FaBroom, FaSignOutAlt } from 'react-icons/fa';

// Only keep the essential dynamic imports
const OmiAccountLink = dynamic(() => import('./OmiAccountLink').then(mod => ({ default: mod.OmiAccountLink })), {
  ssr: false,
  loading: () => <div className="loading-placeholder">Loading Omi Link...</div>
});

const TelegramLinkModal = dynamic(() => import('./TelegramLinkModal').then(mod => ({ default: mod.TelegramLinkModal })), {
  ssr: false,
  loading: () => <div className="loading-placeholder">Loading Telegram Link...</div>
});

interface Props {
  isOpen: boolean;
  onClose: () => void;
  llm: string;
  useRag?: boolean;
  similarityMetric?: any;
  showThinking?: boolean;
  setConfiguration?: (useRag: boolean, llm: string, similarityMetric: any, showThinking: boolean) => void;
}

// Generate stable ID utility (moved outside component to avoid re-creation)
const generateStableId = (prefix: string, index: number) => `${prefix}-${index}`;

export const Settings: React.FC<Props> = ({
  isOpen,
  onClose,
  llm,
  useRag = true,
  similarityMetric = "cosine",
  showThinking = false,
  setConfiguration,
}) => {
  const {
    connectedLoobricates = [],
    isAnonymous,
    userId,
    pseudonym = "",
    email = "",
    setUserState,
    clearUserState,
  } = useGlobalState();

  const [selectedLlm, setSelectedLlm] = useState("meta-llama/Llama-3.3-70B-Instruct-Turbo-Free");
  const [selectedUseRag, setSelectedUseRag] = useState(useRag);
  const [selectedSimilarityMetric, setSelectedSimilarityMetric] = useState(similarityMetric);
  const [selectedShowThinking, setSelectedShowThinking] = useState(showThinking);
  const [activeSection, setActiveSection] = useState<string>('account');
  const [showTelegramLink, setShowTelegramLink] = useState(false);
  const [showOmiLink, setShowOmiLink] = useState(false);
  // undefined = still loading config, null = unpinned (user picks), string = pinned model
  const [pinnedModel, setPinnedModel] = useState<string | null | undefined>(undefined);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Account: display name edit + sign out
  const [displayName, setDisplayName] = useState("");
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMessage, setNameMessage] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  
  // States for Telegram linking - lazily initialized when needed
  const [telegramCode, setTelegramCode] = useState<{code: string; expiresAt: string} | null>(null);
  const [telegramLinkError, setTelegramLinkError] = useState<string | null>(null);
  const [isGeneratingTelegramCode, setIsGeneratingTelegramCode] = useState(false);

  useEffect(() => {
    if (isOpen) {
      // Sync all settings with current props when modal opens
      if (llm !== "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free") {
        setSelectedLlm(llm);
      }
      setSelectedUseRag(useRag);
      setSelectedSimilarityMetric(similarityMetric);
      setSelectedShowThinking(showThinking);
      setDisplayName(pseudonym || "");
    }
  }, [isOpen, llm, useRag, similarityMetric, showThinking, pseudonym]);

  // Clear account messages each time the modal is opened (not when the name prop updates,
  // which happens right after a successful save and would wipe the confirmation).
  useEffect(() => {
    if (isOpen) {
      setNameMessage(null);
      setNameError(null);
      setPinnedModel(undefined);
      let cancelled = false;
      fetch('/api/chat/config')
        .then(r => (r.ok ? r.json() : null))
        .then(d => {
          if (!cancelled) setPinnedModel(d && d.pinned && d.model ? String(d.model) : null);
        })
        .catch(() => {
          if (!cancelled) setPinnedModel(null);
        });
      return () => { cancelled = true; };
    }
  }, [isOpen]);

  // Guests only have the Account section (a sign-in prompt); keep the tab valid.
  useEffect(() => {
    if (isAnonymous && activeSection !== 'account') {
      setActiveSection('account');
    }
  }, [isAnonymous, activeSection]);

  // Escape closes Settings (sub-modals stop propagation and handle it first).
  const subModalOpenRef = useRef(false);
  subModalOpenRef.current = showTelegramLink || showOmiLink;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !subModalOpenRef.current) {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Move focus into the dialog when it opens, restore it when it closes.
  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => {
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [isOpen]);

  // Auto-save when values change, but make sure to check if we should save
  useEffect(() => {
    // Only auto-save if the component is open and setConfiguration exists
    if (isOpen && setConfiguration) {
      // Add a small debounce to prevent excessive calls
      const timeoutId = setTimeout(() => {
        setConfiguration(
          selectedUseRag, 
          selectedLlm, 
          selectedSimilarityMetric,
          selectedShowThinking
        );
      }, 500);
      
      // Clear timeout on cleanup
      return () => clearTimeout(timeoutId);
    }
  }, [isOpen, selectedLlm, selectedUseRag, selectedSimilarityMetric, selectedShowThinking, setConfiguration]);

  const llmOptions = [
    { id: 'llama-3.3-70b', label: "Llama 3.3 70B", value: "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free" },
    { id: 'gpt-3.5-turbo', label: "GPT 3.5 Turbo", value: "gpt-3.5-turbo" },
    { id: 'gpt-4', label: "GPT 4", value: "gpt-4" },
    { id: 'mixtral-8x7b', label: "Mixtral 8x7B", value: "mistralai/Mixtral-8x7B-Instruct-v0.1" },
    { id: 'mistral-7b', label: "Mistral 7B", value: "mistralai/Mistral-7B-Instruct-v0.2" },
    { id: 'deepseek-llama-70b', label: "DeepSeek Llama 70B", value: "deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free" },
    { id: 'gemma-7b', label: "Gemma 7B", value: "google/gemma-7b-it" }
  ];

  const handleSave = () => {
    // Update localStorage with the current values
    localStorage.setItem('llm', selectedLlm);
    localStorage.setItem('useRag', String(selectedUseRag));
    localStorage.setItem('similarityMetric', selectedSimilarityMetric);
    localStorage.setItem('showThinking', String(selectedShowThinking));

    // Trigger a storage event for other components to detect the change
    window.dispatchEvent(new Event('storage'));

    // Call the configuration setter if provided
    if (setConfiguration) {
      setConfiguration(selectedUseRag, selectedLlm, selectedSimilarityMetric, selectedShowThinking);
    }

    // Close the settings modal
    onClose();
  };

  const handleSignIn = () => {
    // A plain reload re-enters anonymous browsing; `?signin=1` opens the real sign-in screen.
    window.location.href = '/?signin=1';
  };

  const handleUpdateDisplayName = async () => {
    const trimmed = displayName.trim();
    setNameMessage(null);
    setNameError(null);
    if (!trimmed) {
      setNameError('Enter a display name first.');
      return;
    }
    if (trimmed.length > 32) {
      setNameError('Display name must be 32 characters or fewer.');
      return;
    }
    if (trimmed === pseudonym) {
      setNameMessage('That is already your display name.');
      return;
    }
    setNameSaving(true);
    try {
      const response = await fetch('/api/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: trimmed }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Could not update display name');
      }
      if (data.user?.pseudonym) {
        setUserState({ pseudonym: data.user.pseudonym });
        setDisplayName(data.user.pseudonym);
      }
      setNameMessage('Display name updated.');
    } catch (error) {
      setNameError(error instanceof Error ? error.message : 'Could not update display name');
    } finally {
      setNameSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setNameError(null);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      clearUserState();
      onClose();
      window.location.href = '/';
    } catch (error) {
      console.error('Error signing out:', error);
      setNameError('Could not sign out. Try again.');
      setSigningOut(false);
    }
  };

  const generateTelegramLinkCode = async () => {
    setIsGeneratingTelegramCode(true);
    setTelegramLinkError(null);
    setTelegramCode(null);
    try {
      const response = await fetch('/api/telegram/link-code', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || 'Failed to generate linking code');
      }
      
      setTelegramCode(data);
    } catch (error) {
      console.error('Error generating Telegram link code:', error);
      setTelegramLinkError(error instanceof Error ? error.message : 'Unknown error occurred');
    } finally {
      setIsGeneratingTelegramCode(false);
    }
  };

  // Settings content is broken down into sections
  const settingsSections = [
    {
      id: 'account',
      title: 'Account',
      icon: <FaUser className="text-lg" />,
      content: (
        <div className="space-y-4">
          {isAnonymous ? (
            <div className="bg-gray-800 p-4 rounded-md">
              <h3 className="text-lg font-medium mb-2">Browsing as a guest</h3>
              <p className="text-gray-300 mb-3">
                Sign in to keep your circle, memories and settings across devices.
              </p>
              <button className="base-button" onClick={handleSignIn}>Sign in</button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-gray-800 p-4 rounded-md">
                <h3 className="text-lg font-medium mb-3">Display name</h3>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    aria-label="Display name"
                    value={displayName}
                    maxLength={32}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="What should we call you?"
                    className="flex-1 px-3 py-2 rounded-md bg-gray-700 text-white"
                  />
                  <button
                    className="base-button"
                    onClick={handleUpdateDisplayName}
                    disabled={nameSaving}
                  >
                    {nameSaving ? 'Saving…' : 'Update name'}
                  </button>
                </div>
                {nameMessage && <p className="mt-2 text-sm text-green-400">{nameMessage}</p>}
                {nameError && <p className="mt-2 text-sm text-red-400">{nameError}</p>}
              </div>

              <div className="bg-gray-800 p-4 rounded-md">
                <h3 className="text-lg font-medium mb-2">Email</h3>
                <p className="text-gray-300">{email || 'No email on this account'}</p>
              </div>

              <div className="bg-gray-800 p-4 rounded-md">
                <h3 className="text-lg font-medium mb-2">Session</h3>
                <button
                  className="base-button w-full flex items-center justify-center gap-2"
                  onClick={handleSignOut}
                  disabled={signingOut}
                >
                  <FaSignOutAlt />
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            </div>
          )}
        </div>
      )
    },
    {
      id: 'connections',
      title: 'Connections',
      icon: <FaCog className="text-lg" />,
      content: (
        <div className="space-y-4">
          <div className="flex flex-col gap-4">
            {!isAnonymous && (
              <>
                {/* Telegram Integration Section */}
                <div className="bg-gray-800 p-4 rounded-md">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-medium">Telegram Integration</h3>
                    <FaTelegram className="text-2xl text-blue-400" />
                  </div>
                  
                  <div className="space-y-4">
                    <button 
                      className="base-button w-full flex items-center justify-center gap-2"
                      onClick={() => {
                        setShowTelegramLink(true);
                        generateTelegramLinkCode();
                      }}
                    >
                      <FaTelegram />
                      Link Telegram Account
                    </button>
                  </div>
                </div>

{FEATURES.omiIntegration && (
                <div className="bg-gray-800 p-4 rounded-md">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-medium">Omi Integration</h3>
                    <svg className="text-2xl text-purple-400 w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
                    </svg>
                  </div>
                  
                  <div className="space-y-4">
                    <p className="text-gray-300 mb-3">
                      Connect your Omi device to sync memories and transcriptions with your Memory Bank.
                    </p>
                    <button 
                      className="base-button w-full flex items-center justify-center gap-2"
                      onClick={() => setShowOmiLink(true)}
                    >
                      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
                      </svg>
                      Link Omi Account
                    </button>
                  </div>
                </div>
                )}
              </>
            )}

            {pinnedModel === undefined ? null : pinnedModel ? (
              <div className="bg-gray-800 p-4 rounded-md">
                <h3 className="text-lg font-medium mb-1">Chat model</h3>
                <div className="text-white font-mono" data-testid="pinned-llm-model">{pinnedModel}</div>
                <div className="mt-3 text-sm text-gray-400">
                  This deployment runs chat on a fixed model, so model choice is set for you.
                </div>
              </div>
            ) : (
              <div className="bg-gray-800 p-4 rounded-md">
                <h3 className="text-lg font-medium mb-3">LLM Configuration</h3>
                <Dropdown
                  fieldId="llm"
                  label="LLM Model"
                  options={llmOptions}
                  value={selectedLlm}
                  onSelect={setSelectedLlm}
                />
                <div className="mt-3 text-sm text-gray-400">
                  Select the LLM model to use for chat interactions. Saved when you close Settings.
                </div>
              </div>
            )}
          </div>
        </div>
      )
    },
    {
      id: 'loobricates',
      title: 'Loobricates',
      icon: <FaBuilding className="text-lg" />,
      content: (
        <div className="space-y-4">
          {isAnonymous ? (
            <div className="bg-gray-800 p-4 rounded-md">
              <h3 className="text-lg font-medium mb-2">Loobricate Access</h3>
              <p className="text-gray-300 mb-3">
                Sign in to access and contribute to private Loobricates.
              </p>
              <button className="base-button" onClick={handleSignIn}>Sign In</button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-medium mb-2">Your Loobricates</h3>
                <div className="bg-gray-800 p-4 rounded-md">
                  {connectedLoobricates.length > 0 ? (
                    <ul className="space-y-2">
                      {connectedLoobricates.map((loobricate, index) => (
                        <li 
                          key={typeof loobricate === 'object' && loobricate !== null 
                            ? loobricate.id 
                            : generateStableId('loobricate', index)}
                          className="flex justify-between items-center p-2 bg-gray-700 rounded-md"
                        >
                          <div>
                            <span className="font-medium">
                              {typeof loobricate === 'object' && loobricate !== null 
                                ? loobricate.name 
                                : 'Unknown Loobricate'}
                            </span>
                            <span className="text-sm text-gray-400 ml-2">
                              {typeof loobricate === 'object' && loobricate !== null && loobricate.role === 'admin' 
                                ? '(Admin)' 
                                : '(Member)'}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-gray-400">You haven't joined any Loobricates yet.</p>
                  )}
                </div>
              </div>
              
              <div className="bg-gray-800 p-4 rounded-md">
                <h3 className="text-lg font-medium mb-2">Joining a Loobricate</h3>
                <p className="text-sm text-gray-300">
                  Loobricates are invite-only today: a Loobricate admin has to add you. If you use an AI
                  agent, it can claim a Loobricate for you with the headless unlock flow documented in the
                  README.
                </p>
              </div>
            </div>
          )}
        </div>
      )
    },
  ];

  const visibleSections = isAnonymous
    ? settingsSections.filter(section => section.id === 'account')
    : settingsSections;
  const currentSection = visibleSections.find(s => s.id === activeSection) || visibleSections[0];
  const showTabs = visibleSections.length > 1;

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = visibleSections.length - 1;
    let next = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = index === 0 ? last : index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else return;
    event.preventDefault();
    const nextSection = visibleSections[next];
    setActiveSection(nextSection.id);
    document.getElementById(`settings-tab-${nextSection.id}`)?.focus();
  };

  return (
    <>
      <div
        className={`modal-overlay ${isOpen ? "visible" : "hidden"}`}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={dialogRef}
          className="modal-content"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-title"
          tabIndex={-1}
        >
          <div className="flex flex-col">
            <div className="flex justify-between items-center pb-4">
              <h1 id="settings-title" className="settings-title">Settings</h1>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="settings-close text-3xl font-thin leading-8 hover:opacity-70 transition-opacity"
              >
                ×
              </button>
            </div>

            <div className="flex flex-col md:flex-row gap-6">
              {/* Settings Navigation */}
              {showTabs && (
                <div
                  className="settings-nav md:w-1/4 border-b md:border-b-0 md:border-r border-gray-700 pb-4 md:pb-0 md:pr-4"
                  role="tablist"
                  aria-label="Settings sections"
                  aria-orientation="vertical"
                >
                  {visibleSections.map((section, index) => (
                    <button
                      key={section.id}
                      id={`settings-tab-${section.id}`}
                      type="button"
                      role="tab"
                      aria-selected={activeSection === section.id}
                      aria-controls={`settings-panel-${section.id}`}
                      tabIndex={activeSection === section.id ? 0 : -1}
                      onClick={() => setActiveSection(section.id)}
                      onKeyDown={(e) => handleTabKeyDown(e, index)}
                      className={`settings-nav-item ${
                        activeSection === section.id ? 'active' : ''
                      }`}
                    >
                      <span className="mr-2">{section.icon}</span>
                      <span>{section.title}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Settings Content */}
              <div className={`settings-content overflow-y-auto ${showTabs ? 'md:w-3/4' : 'w-full'}`}>
                <div
                  className="settings-section"
                  role="tabpanel"
                  id={`settings-panel-${currentSection.id}`}
                  aria-labelledby={showTabs ? `settings-tab-${currentSection.id}` : undefined}
                  tabIndex={0}
                >
                  {currentSection.content}
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 -mb-6 flex justify-end gap-2 mt-4 pt-4 pb-2 border-t border-gray-600 bg-[#1a1a1a]">
              <button type="button" className="base-button" onClick={handleSave}>
                Done
              </button>
            </div>
          </div>
        </div>

        {/* Only keep essential modals */}
        {showTelegramLink && (
          <TelegramLinkModal
            telegramCode={telegramCode}
            isLoading={isGeneratingTelegramCode}
            error={telegramLinkError}
            onClose={() => setShowTelegramLink(false)}
            onRegenerate={generateTelegramLinkCode}
          />
        )}
        {FEATURES.omiIntegration && showOmiLink && <OmiAccountLink onClose={() => setShowOmiLink(false)} />}
      </div>
    </>
  );
};

