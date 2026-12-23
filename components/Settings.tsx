'use client';

import React, { useState, useEffect, useRef } from "react";
import { useGlobalState } from "./GlobalStateContext";
import { Dropdown } from "./Dropdown";
import dynamic from 'next/dynamic';
import "./Settings.css";
import { FEATURES } from '@/lib/featureFlags';
import { FaCog, FaBuilding, FaTelegram, FaBroadcastTower, FaMagic, FaSpinner, FaStar, FaUser, FaPalette, FaVideo, FaMusic, FaBroom, FaSignOutAlt, FaEnvelope } from 'react-icons/fa';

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
      icon: <FaUser />,
      content: (
        <div className="settings-stack">
          {isAnonymous ? (
            <div className="settings-card settings-card--notice">
              <div className="settings-card-head">
                <span className="settings-card-icon"><FaUser /></span>
                <div className="settings-card-copy-wrap">
                  <h3 className="settings-card-title">Browsing as a guest</h3>
                  <p className="settings-card-hint">
                    Sign in to keep your circle, memories and settings across devices.
                  </p>
                </div>
              </div>
              <button type="button" className="settings-btn settings-btn--primary" onClick={handleSignIn}>
                Sign in
              </button>
            </div>
          ) : (
            <>
              <div className="settings-card">
                <div className="settings-card-head">
                  <span className="settings-card-icon"><FaUser /></span>
                  <div className="settings-card-copy-wrap">
                    <h3 className="settings-card-title">Display name</h3>
                    <p className="settings-card-hint">How companions greet you around Loob.</p>
                  </div>
                </div>
                <div className="settings-name-row">
                  <input
                    type="text"
                    aria-label="Display name"
                    value={displayName}
                    maxLength={32}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="What should we call you?"
                    className="settings-input"
                  />
                  <button
                    type="button"
                    className="settings-btn settings-btn--primary"
                    onClick={handleUpdateDisplayName}
                    disabled={nameSaving}
                  >
                    {nameSaving ? 'Saving…' : 'Update name'}
                  </button>
                </div>
                {nameMessage && <p className="settings-message settings-message--ok">{nameMessage}</p>}
                {nameError && <p className="settings-message settings-message--error">{nameError}</p>}
              </div>

              <div className="settings-card">
                <div className="settings-card-head">
                  <span className="settings-card-icon"><FaEnvelope /></span>
                  <div className="settings-card-copy-wrap">
                    <h3 className="settings-card-title">Email</h3>
                    <p className="settings-card-hint">Used for your passwordless sign-in link.</p>
                  </div>
                </div>
                <p className="settings-card-value">{email || 'No email on this account'}</p>
              </div>

              <div className="settings-card">
                <div className="settings-card-head">
                  <span className="settings-card-icon settings-card-icon--rose"><FaSignOutAlt /></span>
                  <div className="settings-card-copy-wrap">
                    <h3 className="settings-card-title">Session</h3>
                    <p className="settings-card-hint">Sign out on this device when you are done.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="settings-btn settings-btn--ghost settings-btn--signout settings-btn--full"
                  onClick={handleSignOut}
                  disabled={signingOut}
                >
                  <FaSignOutAlt />
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            </>
          )}
        </div>
      )
    },
    {
      id: 'connections',
      title: 'Connections',
      icon: <FaCog />,
      content: (
        <div className="settings-stack">
          {!isAnonymous && (
            <>
              {/* Telegram Integration Section */}
              <div className="settings-card">
                <div className="settings-card-head">
                  <span className="settings-card-icon"><FaTelegram /></span>
                  <div className="settings-card-copy-wrap">
                    <h3 className="settings-card-title">Telegram Integration</h3>
                    <p className="settings-card-hint">Bring your Loob nudges into Telegram.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="settings-btn settings-btn--ghost settings-btn--full"
                  onClick={() => {
                    setShowTelegramLink(true);
                    generateTelegramLinkCode();
                  }}
                >
                  <FaTelegram />
                  <span>Link Telegram Account</span>
                </button>
              </div>

              {FEATURES.omiIntegration && (
                <div className="settings-card">
                  <div className="settings-card-head">
                    <span className="settings-card-icon"><FaBroadcastTower /></span>
                    <div className="settings-card-copy-wrap">
                      <h3 className="settings-card-title">Omi Integration</h3>
                      <p className="settings-card-hint">
                        Connect your Omi device to sync memories and transcriptions with your Memory Bank.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="settings-btn settings-btn--ghost settings-btn--full"
                    onClick={() => setShowOmiLink(true)}
                  >
                    Link Omi Account
                  </button>
                </div>
              )}
            </>
          )}

          {pinnedModel === undefined ? null : pinnedModel ? (
            <div className="settings-card">
              <div className="settings-card-head">
                <span className="settings-card-icon"><FaStar /></span>
                <div className="settings-card-copy-wrap">
                  <h3 className="settings-card-title">Chat model</h3>
                  <p className="settings-card-hint">Fixed for this deployment.</p>
                </div>
              </div>
              <div className="settings-model" data-testid="pinned-llm-model">{pinnedModel}</div>
              <p className="settings-card-copy">
                This deployment runs chat on a fixed model, so model choice is set for you.
              </p>
            </div>
          ) : (
            <div className="settings-card">
              <h3 className="settings-card-title">LLM Configuration</h3>
              <Dropdown
                fieldId="llm"
                label="LLM Model"
                options={llmOptions}
                value={selectedLlm}
                onSelect={setSelectedLlm}
              />
              <p className="settings-card-copy">
                Select the LLM model to use for chat interactions. Saved when you close Settings.
              </p>
            </div>
          )}
        </div>
      )
    },
    {
      id: 'loobricates',
      title: 'Loobricates',
      icon: <FaBuilding />,
      content: (
        <div className="settings-stack">
          {isAnonymous ? (
            <div className="settings-card settings-card--notice">
              <div className="settings-card-head">
                <span className="settings-card-icon"><FaBuilding /></span>
                <div className="settings-card-copy-wrap">
                  <h3 className="settings-card-title">Loobricate Access</h3>
                  <p className="settings-card-hint">
                    Sign in to access and contribute to private Loobricates.
                  </p>
                </div>
              </div>
              <button type="button" className="settings-btn settings-btn--primary" onClick={handleSignIn}>
                Sign In
              </button>
            </div>
          ) : (
            <>
              <div className="settings-card">
                <div className="settings-card-head">
                  <span className="settings-card-icon"><FaBuilding /></span>
                  <div className="settings-card-copy-wrap">
                    <h3 className="settings-card-title">Your Loobricates</h3>
                    <p className="settings-card-hint">The circles you help shape.</p>
                  </div>
                </div>
                {connectedLoobricates.length > 0 ? (
                  <ul className="settings-list">
                    {connectedLoobricates.map((loobricate, index) => {
                      const isObject = typeof loobricate === 'object' && loobricate !== null;
                      const isAdmin = isObject && loobricate.role === 'admin';
                      return (
                        <li
                          key={isObject ? loobricate.id : generateStableId('loobricate', index)}
                          className="settings-list-item"
                        >
                          <span className="settings-list-name">
                            {isObject ? loobricate.name : 'Unknown Loobricate'}
                          </span>
                          <span className={`settings-role ${isAdmin ? '' : 'settings-role--member'}`}>
                            {isAdmin ? 'Admin' : 'Member'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="settings-empty">You haven&apos;t joined any Loobricates yet.</p>
                )}
              </div>

              <div className="settings-card">
                <div className="settings-card-head">
                  <span className="settings-card-icon settings-card-icon--rose"><FaStar /></span>
                  <div className="settings-card-copy-wrap">
                    <h3 className="settings-card-title">Joining a Loobricate</h3>
                  </div>
                </div>
                <p className="settings-card-copy">
                  Loobricates are invite-only today: a Loobricate admin has to add you. If you use an AI
                  agent, it can claim a Loobricate for you with the headless unlock flow documented in the
                  README.
                </p>
              </div>
            </>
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
        className={`settings-overlay ${isOpen ? "visible" : "hidden"}`}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={dialogRef}
          className="settings-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-title"
          tabIndex={-1}
        >
          <div className="settings-shell">
            <div className="settings-head">
              <div className="settings-head-copy">
                <p className="settings-eyebrow"><FaStar /> Your Loob space</p>
                <h1 id="settings-title" className="settings-title">Settings</h1>
                <p className="settings-subtitle">Name, sign-in and the companions you carry.</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="settings-close"
              >
                ×
              </button>
            </div>

            {/* Settings Navigation */}
            {showTabs && (
              <div
                className="settings-tabs"
                role="tablist"
                aria-label="Settings sections"
                aria-orientation="horizontal"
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
                    className={`settings-tab ${
                      activeSection === section.id ? 'is-active' : ''
                    }`}
                  >
                    {section.icon}
                    <span>{section.title}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Settings Content */}
            <div className="settings-body">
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

            <div className="settings-footer">
              <button type="button" className="settings-btn settings-btn--primary" onClick={handleSave}>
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

