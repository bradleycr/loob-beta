// settings.tsx
"use client";

import React, { useState, useEffect, useContext, useCallback } from "react";
import { useGlobalState } from "./GlobalStateContext";
import { Dropdown } from "./Dropdown";
import StickDashboard from "./StickDashboard";
import dynamic from 'next/dynamic';
import "./Settings.css";
import { FaCog, FaBuilding, FaTools, FaGamepad, FaHeart, FaRobot, FaTelegram, FaBroadcastTower, FaMagic } from 'react-icons/fa';
import { SmorgasbordModal } from './SmorgasbordModal';
import { OmiAccountLink } from './OmiAccountLink';
import { TelegramLinkModal } from './TelegramLinkModal';

// Dynamic imports to reduce initial bundle size
const GameOfLife = dynamic(() => import('./GameOfLife').then(mod => ({ default: mod.GameOfLife })), {
  ssr: false,
  loading: () => <div className="loading-placeholder">Loading Game of Life...</div>
});

const LLMTester = dynamic(() => import('./LLMTester').then(mod => ({ default: mod.LLMTester })), {
  ssr: false,
  loading: () => <div className="loading-placeholder">Loading LLM Tester...</div>
});

const SimeticWisp = dynamic(() => import('./SimeticWisp').then(mod => ({ default: mod.SimeticWisp })), {
  ssr: false,
  loading: () => <div className="loading-placeholder">Loading Simetic Wisp...</div>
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

// Update SmorgasbordItem interface
interface SmorgasbordItem {
  id: string;
  category: string;
  label: string;
  description: string;
  intensity?: number;  // 0-100 for slider
  status: 'yes' | 'no' | 'maybe' | 'future' | 'custom';
  customLabel?: string;
  notes?: string;
  partnerStatus?: 'yes' | 'no' | 'maybe' | 'future' | 'custom';
  partnerIntensity?: number;
  partnerNotes?: string;
  isCustom?: boolean;
}

// Add interface for linking code
interface TelegramLinkCode {
  code: string;
  expiresAt: Date;
}

// Add this utility function for stable IDs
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
  } = useGlobalState();

  const [selectedLlm, setSelectedLlm] = useState(llm);
  const [selectedUseRag, setSelectedUseRag] = useState(useRag);
  const [selectedSimilarityMetric, setSelectedSimilarityMetric] = useState(similarityMetric);
  const [selectedShowThinking, setSelectedShowThinking] = useState(showThinking);
  const [showStickDashboard, setShowStickDashboard] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('general');
  const [showJoinInfo, setShowJoinInfo] = useState(false);
  const [showGameOfLife, setShowGameOfLife] = useState(false);
  const [showSmorgasbord, setShowSmorgasbord] = useState(false);
  const [showSmorgasbordModal, setShowSmorgasbordModal] = useState(false);
  const [smorgasbordItems, setSmorgasbordItems] = useState<SmorgasbordItem[]>([
    {
      id: 'communication',
      category: 'Communication',
      label: 'Communication Frequency & Method',
      description: 'How and how often we communicate',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'emotional-intimacy',
      category: 'Intimacy',
      label: 'Emotional Intimacy',
      description: 'Sharing feelings, vulnerabilities, and deep connections',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'physical-intimacy',
      category: 'Intimacy',
      label: 'Physical Intimacy',
      description: 'Non-sexual physical touch and affection',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'sexual-intimacy',
      category: 'Intimacy',
      label: 'Sexual Intimacy',
      description: 'Sexual relationship and activities',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'companionship',
      category: 'Connection',
      label: 'Companionship',
      description: 'Spending time together, shared activities',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'caregiving',
      category: 'Care',
      label: 'Caregiving',
      description: 'Providing care and support',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'co-caregiving',
      category: 'Care',
      label: 'Co-Caregiving',
      description: 'Sharing caregiving responsibilities',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'cohabitation',
      category: 'Living',
      label: 'Cohabitation',
      description: 'Living together',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'short-term',
      category: 'Partnership',
      label: 'Short Term Partnership',
      description: 'Temporary or casual relationship',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'long-term',
      category: 'Partnership',
      label: 'Long Term Partnership',
      description: 'Committed long-term relationship',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'collaborative',
      category: 'Partnership',
      label: 'Collaborative Partnership',
      description: 'Working together on projects/goals',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'social',
      category: 'Social',
      label: 'Social Partnership',
      description: 'Public acknowledgment of relationship',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'kink',
      category: 'Intimacy',
      label: 'Kink',
      description: 'BDSM and kink dynamics',
      status: 'maybe',
      intensity: 50,
      notes: ''
    },
    {
      id: 'legal',
      category: 'Legal',
      label: 'Legal Partnership',
      description: 'Marriage or legal commitment',
      status: 'maybe',
      intensity: 50,
      notes: ''
    }
  ]);

  // Add new state for collaboration
  const [isCollaborationMode, setIsCollaborationMode] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [partnerCode, setPartnerCode] = useState('');
  const [collaborationId, setCollaborationId] = useState<string | null>(null);
  const [collaborationStatus, setCollaborationStatus] = useState<'idle' | 'creating' | 'joining' | 'active' | 'error'>('idle');
  const [collaborationError, setCollaborationError] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [showLLMTester, setShowLLMTester] = useState(false);
  const [showTelegramLink, setShowTelegramLink] = useState(false);
  const [showOmiLink, setShowOmiLink] = useState(false);
  const [telegramCode, setTelegramCode] = useState<TelegramLinkCode | null>(null);
  const [telegramLinkError, setTelegramLinkError] = useState<string | null>(null);
  const [isGeneratingTelegramCode, setIsGeneratingTelegramCode] = useState(false);
  const [showSimeticWisp, setShowSimeticWisp] = useState(false);

  useEffect(() => {
    if (isOpen) {
      // Sync all settings with current props when modal opens
      setSelectedLlm(llm);
      setSelectedUseRag(useRag);
      setSelectedSimilarityMetric(similarityMetric);
      
      // Debug log
      console.log('Settings opened, received showThinking value:', showThinking);
      setSelectedShowThinking(showThinking);
    }
  }, [isOpen, llm, useRag, similarityMetric, showThinking]);

  const llmOptions = [
    { id: 'gpt-3.5-turbo', label: "GPT 3.5 Turbo", value: "gpt-3.5-turbo" },
    { id: 'gpt-4', label: "GPT 4", value: "gpt-4" },
    { id: 'mixtral-8x7b', label: "Mixtral 8x7B", value: "mistralai/Mixtral-8x7B-Instruct-v0.1" },
    { id: 'yi-34b-chat', label: "Yi 34B Chat", value: "zero-one-ai/Yi-34B-Chat" },
    { id: 'llama-2-13b', label: "Llama 2 13B", value: "togethercomputer/llama-2-13b-chat" },
    { id: 'groq-mixtral-8x7b', label: "Groq Mixtral 8x7B", value: "groq-mixtral-8x7b" },
    { id: 'groq-llama2-70b', label: "Groq LLaMA2 70B", value: "groq-llama2-70b" },
    { id: 'groq-gemma-7b', label: "Groq Gemma 7B", value: "groq-gemma-7b" },
    { id: 'deepseek-llama-70b', label: "DeepSeek Llama 70B", value: "deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free" }
  ];

  const handleSave = () => {
    // Debug logs
    console.log('Saving settings:', {
      llm: selectedLlm,
      useRag: selectedUseRag,
      similarityMetric: selectedSimilarityMetric,
      showThinking: selectedShowThinking
    });

    // Update localStorage with the current values
    localStorage.setItem('llm', selectedLlm);
    localStorage.setItem('useRag', String(selectedUseRag));
    localStorage.setItem('similarityMetric', selectedSimilarityMetric);
    localStorage.setItem('showThinking', String(selectedShowThinking));
    console.log('Saved showThinking to localStorage:', String(selectedShowThinking), 'as string, value:', selectedShowThinking);

    // Check what was actually saved to localStorage
    const savedValue = localStorage.getItem('showThinking');
    console.log('Verified localStorage value after save:', savedValue);

    // Trigger a storage event for other components to detect the change
    window.dispatchEvent(new Event('storage'));
    console.log('Dispatched storage event');

    // Call the configuration setter if provided
    if (setConfiguration) {
      console.log('Calling setConfiguration with showThinking:', selectedShowThinking);
      setConfiguration(selectedUseRag, selectedLlm, selectedSimilarityMetric, selectedShowThinking);
    }

    // Close the settings modal
    onClose();
  };

  const tools = [
    {
      id: 'stick-magic',
      title: 'Stick Magic',
      description: 'Access video frame extraction and other stick-related tools',
      onClick: () => setShowStickDashboard(true),
    },
    {
      id: 'game-of-life',
      title: 'Game of Life',
      description: 'Play Conway\'s Game of Life simulation',
      icon: <FaGamepad />,
      onClick: () => setShowGameOfLife(true),
    },
    {
      id: 'relationship-smorgasbord',
      title: 'Relationship Smorgasbord',
      description: 'Customize and explore your relationship preferences',
      icon: <FaHeart />,
      onClick: () => setShowSmorgasbordModal(true),
    },
    {
      id: 'llm-tester',
      title: 'Test LLM Configuration',
      description: 'Test all configured LLM models and their response times',
      icon: <FaRobot />,
      onClick: () => setShowLLMTester(true),
    },
    {
      id: 'simetic-wisp',
      title: 'Simetic Wisp',
      description: 'Customize an audio-reactive 3D wisp',
      icon: <FaMagic />,
      onClick: () => setShowSimeticWisp(true),
    },
  ];

  const handleSignIn = () => {
    window.location.reload();
  };

  const generateTelegramLinkCode = async () => {
    setIsGeneratingTelegramCode(true);
    setTelegramLinkError(null);
    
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

  // Function to format remaining time
  const formatTimeRemaining = (expiresAt: Date) => {
    const now = new Date();
    const diff = Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));
    const minutes = Math.floor(diff / 60);
    const seconds = diff % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  // Modify the generateCollaborationId function to be client-side only
  const generateCollaborationId = useCallback(() => {
    if (typeof window === 'undefined') return '';
    return `smorg-${Math.random().toString(36).substring(2, 9)}`;
  }, []);
  
  // Modify the startCollaboration function
  const startCollaboration = () => {
    if (!partnerName) {
      setCollaborationError('Please enter your partner\'s name');
      return;
    }
    
    setCollaborationStatus('creating');
    
    // Only generate collaboration ID on client side
    if (typeof window !== 'undefined') {
      const newCollabId = generateCollaborationId();
      setCollaborationId(newCollabId);
    }
    
    // In a real implementation, this would save to a database or server
    // For now, we'll simulate with local state
    setTimeout(() => {
      setCollaborationStatus('active');
      setCollaborationError(null);
      
      // Initialize partner responses as empty
      setSmorgasbordItems(prev => 
        prev.map(item => ({
          ...item,
          partnerStatus: 'maybe',
          partnerIntensity: 50,
          partnerNotes: ''
        }))
      );
    }, 1000);
  };
  
  // Modify the joinCollaboration function to use stable initial values
  const joinCollaboration = () => {
    if (!partnerName) {
      setCollaborationError('Please enter your partner\'s name');
      return;
    }
    
    if (!partnerCode) {
      setCollaborationError('Please enter a collaboration code');
      return;
    }
    
    setCollaborationStatus('joining');
    
    // In a real implementation, this would validate with a server
    // For now, we'll simulate with a timeout
    setTimeout(() => {
      // Check if the code matches our expected format
      if (partnerCode.startsWith('smorg-') && partnerCode.length >= 10) {
        setCollaborationId(partnerCode);
        setCollaborationStatus('active');
        setCollaborationError(null);
        
        // Use client-side effect for random values
        if (typeof window !== 'undefined') {
          setSmorgasbordItems(prev => 
            prev.map(item => ({
              ...item,
              partnerStatus: ['yes', 'no', 'maybe', 'future'][Math.floor(Math.random() * 4)] as 'yes' | 'no' | 'maybe' | 'future',
              partnerIntensity: Math.floor(Math.random() * 101),
              partnerNotes: Math.random() > 0.5 ? `Some thoughts from ${partnerName}...` : ''
            }))
          );
        }
      } else {
        setCollaborationStatus('error');
        setCollaborationError('Invalid collaboration code');
      }
    }, 1500);
  };
  
  // Exit collaboration mode
  const exitCollaboration = () => {
    setIsCollaborationMode(false);
    setPartnerName('');
    setPartnerCode('');
    setCollaborationId(null);
    setCollaborationStatus('idle');
    setCollaborationError(null);
    
    // Reset partner data
    setSmorgasbordItems(prev => 
      prev.map(item => ({
        ...item,
        partnerStatus: undefined,
        partnerIntensity: undefined,
        partnerNotes: undefined
      }))
    );
  };

  const settingsSections = [
    {
      id: 'general',
      title: 'General Settings',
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

                {/* Omi Integration Section */}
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
              </>
            )}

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
                Select the LLM model to use for chat interactions. Changes will take effect after saving.
              </div>
            </div>

            <div className="bg-gray-800 p-4 rounded-md">
              <h3 className="text-lg font-medium mb-3">Thinking Toggle</h3>
              <div className="toggle-switch">
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={selectedShowThinking}
                    onChange={(e) => {
                      const newValue = e.target.checked;
                      console.log('Toggling showThinking to:', newValue, 'Previous value:', selectedShowThinking);
                      
                      // Explicitly set as boolean to ensure consistency
                      setSelectedShowThinking(Boolean(newValue));
                      
                      // For immediate visual feedback, also update localStorage
                      // This doesn't replace the need for handleSave, but helps with debugging
                      localStorage.setItem('showThinking', String(newValue));
                      console.log('Temporary localStorage update for UI feedback:', String(newValue));
                    }}
                  />
                  <span className="slider round"></span>
                </label>
                <span className="toggle-label">
                  {selectedShowThinking ? 'Enabled' : 'Disabled'}
                </span>
              </div>
              <div className="mt-3 text-sm text-gray-400">
                Show model reasoning in collapsible sections. Only affects models that use thinking tags like DeepSeek.
              </div>
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'loobricate',
      title: 'Loobricate Settings',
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
              
              <div className="space-y-2">
                <button 
                  className="base-button w-full"
                  onClick={() => setShowJoinInfo(!showJoinInfo)}
                >
                  Join a Loobricate
                </button>
                {showJoinInfo && (
                  <div className="p-3 bg-gray-800 rounded-md text-sm text-gray-300">
                    At the moment, the only way to join a Loobricate is to have an admin add you. Find an admin to join a Loobricate :)
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )
    },
    {
      id: 'tools',
      title: 'Toys & Tools',
      icon: <FaTools className="text-lg" />,
      content: (
        <div className="space-y-4">
          {tools.map(tool => (
            <div key={tool.id} className="tool-item" onClick={tool.onClick}>
              <div className="flex items-center justify-between p-3 bg-gray-800 rounded-lg hover:bg-gray-700 cursor-pointer transition-colors">
                <div>
                  <h3 className="text-md font-medium">{tool.title}</h3>
                  <p className="text-sm text-gray-400">{tool.description}</p>
                </div>
                <span className="text-lg">→</span>
              </div>
            </div>
          ))}
        </div>
      )
    }
  ];

  // Add new component for custom item form
  const CustomItemForm = ({ onAdd, onCancel }: { 
    onAdd: (item: SmorgasbordItem) => void;
    onCancel: () => void;
  }) => {
    const [newItem, setNewItem] = useState<Partial<SmorgasbordItem>>({
      label: '',
      category: '',
      description: '',
      status: 'maybe',
      intensity: 50,
      notes: ''
    });

    const handleAdd = () => {
      if (newItem.label && newItem.category) {
        onAdd({
          ...newItem,
          id: `custom-${Date.now()}`,
          isCustom: true,
          status: 'maybe',
          intensity: 50,
          notes: '',
        } as SmorgasbordItem);
        onCancel();
      }
    };

    return (
      <div className="custom-item-form p-4 bg-gray-800 rounded-lg">
        <h4 className="text-lg font-medium mb-4">Add Custom Element</h4>
        <div className="space-y-4">
          <input
            type="text"
            placeholder="Label"
            className="w-full p-2 bg-gray-700 rounded"
            value={newItem.label}
            onChange={(e) => setNewItem({ ...newItem, label: e.target.value })}
          />
          <input
            type="text"
            placeholder="Category"
            className="w-full p-2 bg-gray-700 rounded"
            value={newItem.category}
            onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
          />
          <textarea
            placeholder="Description"
            className="w-full p-2 bg-gray-700 rounded"
            value={newItem.description}
            onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <button className="base-button" onClick={onCancel}>Cancel</button>
            <button className="base-button" onClick={handleAdd}>Add</button>
          </div>
        </div>
      </div>
    );
  };

  // Update SmorgasbordModal component with improved collaboration
  const SmorgasbordModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
    const categories = Array.from(new Set(smorgasbordItems.map(item => item.category)));
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [selectedItem, setSelectedItem] = useState<SmorgasbordItem | null>(null);
    const [detailsOpen, setDetailsOpen] = useState(false);

    useEffect(() => {
      if (categories.length > 0 && !selectedCategory) {
        setSelectedCategory(categories[0]);
      }
    }, [categories, selectedCategory]);
    
    // Collaboration UI component
    const CollaborationPanel = () => {
      if (!isCollaborationMode) {
        return (
          <div className="p-4 bg-gray-800 rounded-lg mb-4">
            <h3 className="text-lg font-medium mb-2">Relationship Collaboration</h3>
            <p className="text-sm text-gray-300 mb-3">
              Share and compare your preferences with a partner to better understand each other's relationship desires.
            </p>
            <div className="flex gap-3 mt-3">
              <input
                type="text"
                placeholder="Partner's name"
                className="flex-1 p-2 bg-gray-700 rounded text-white"
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
              />
              <button
                onClick={() => setIsCollaborationMode(true)}
                className="px-4 py-2 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 rounded-lg transition-colors"
              >
                Start Collaboration
              </button>
            </div>
          </div>
        );
      }
      
      if (collaborationStatus === 'idle' || collaborationStatus === 'error') {
        return (
          <div className="p-4 bg-gray-800 rounded-lg mb-4">
            <h3 className="text-lg font-medium mb-2">Collaboration with {partnerName}</h3>
            
            {collaborationError && (
              <div className="mb-3 px-3 py-2 bg-red-500/20 text-red-400 rounded-md text-sm">
                {collaborationError}
              </div>
            )}
            
            <div className="flex mb-3 gap-3">
              <div className="w-1/2">
                <p className="text-sm text-gray-300 mb-2">Create a new session:</p>
                <button
                  onClick={startCollaboration}
                  className="w-full px-4 py-2 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 rounded-lg transition-colors"
                >
                  Create & Share
                </button>
              </div>
              <div className="w-1/2">
                <p className="text-sm text-gray-300 mb-2">Or join an existing one:</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter code"
                    className="flex-1 p-2 bg-gray-700 rounded text-white text-sm"
                    value={partnerCode}
                    onChange={(e) => setPartnerCode(e.target.value)}
                  />
                  <button
                    onClick={joinCollaboration}
                    className="px-3 py-2 bg-gray-600 hover:bg-gray-500 rounded-lg transition-colors"
                  >
                    Join
                  </button>
                </div>
              </div>
            </div>
            
            <div className="flex justify-end">
              <button
                onClick={exitCollaboration}
                className="text-sm text-gray-400 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        );
      }
      
      if (collaborationStatus === 'creating' || collaborationStatus === 'joining') {
        return (
          <div className="p-4 bg-gray-800 rounded-lg mb-4">
            <div className="flex items-center justify-center py-4">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-pink-500 mr-3"></div>
              <span>
                {collaborationStatus === 'creating' ? 'Creating collaboration...' : 'Joining collaboration...'}
              </span>
            </div>
          </div>
        );
      }
      
      if (collaborationStatus === 'active') {
        return (
          <div className="p-4 bg-gray-800 rounded-lg mb-4">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-lg font-medium">Collaborating with {partnerName}</h3>
              <button
                onClick={exitCollaboration}
                className="text-sm px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded transition-colors"
              >
                Exit
              </button>
            </div>
            
            {collaborationId && (
              <div className="mb-3">
                <p className="text-sm text-gray-300 mb-1">Share this code with your partner:</p>
                <div className="flex">
                  <code className="bg-gray-900 px-3 py-2 rounded-l font-mono text-pink-400 flex-1 overflow-x-auto">
                    {collaborationId}
                  </code>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(collaborationId);
                      // Show a toast or some feedback here
                    }}
                    className="bg-gray-700 hover:bg-gray-600 px-3 rounded-r"
                    title="Copy to clipboard"
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}
            
            <div className="grid grid-cols-4 gap-2 mt-4">
              <div className="text-center">
                <div className="text-green-500 font-bold text-lg mb-1">
                  {smorgasbordItems.filter(i => i.status === 'yes').length}
                </div>
                <div className="text-xs text-gray-400">Your Yes</div>
              </div>
              <div className="text-center">
                <div className="text-yellow-500 font-bold text-lg mb-1">
                  {smorgasbordItems.filter(i => i.status === 'maybe').length}
                </div>
                <div className="text-xs text-gray-400">Your Maybe</div>
              </div>
              <div className="text-center">
                <div className="text-green-500 font-bold text-lg mb-1">
                  {smorgasbordItems.filter(i => i.partnerStatus === 'yes').length}
                </div>
                <div className="text-xs text-gray-400">Partner Yes</div>
              </div>
              <div className="text-center">
                <div className="text-yellow-500 font-bold text-lg mb-1">
                  {smorgasbordItems.filter(i => i.partnerStatus === 'maybe').length}
                </div>
                <div className="text-xs text-gray-400">Partner Maybe</div>
              </div>
            </div>
            
            <div className="mt-4">
              <p className="text-sm text-gray-300 mb-2">Mutual interests:</p>
              <div className="flex flex-wrap gap-2">
                {smorgasbordItems
                  .filter(i => i.status === 'yes' && i.partnerStatus === 'yes')
                  .map(item => (
                    <span 
                      key={item.id}
                      className="px-2 py-1 bg-green-500/20 text-green-400 rounded-full text-xs cursor-pointer"
                      onClick={() => {
                        setSelectedCategory(item.category);
                        setTimeout(() => handleOpenDetails(item), 100);
                      }}
                    >
                      {item.label}
                    </span>
                  ))}
                {smorgasbordItems.filter(i => i.status === 'yes' && i.partnerStatus === 'yes').length === 0 && (
                  <span className="text-sm text-gray-400">None found yet</span>
                )}
              </div>
            </div>
          </div>
        );
      }
      
      return null;
    };

    const toggleStatus = (id: string) => {
      setSmorgasbordItems(prev => 
        prev.map(item => {
          if (item.id !== id) return item;
          const statuses: ('yes' | 'no' | 'maybe' | 'future' | 'custom')[] = ['yes', 'no', 'maybe', 'future'];
          const currentIndex = statuses.indexOf(item.status);
          const nextStatus = statuses[(currentIndex + 1) % statuses.length];
          return { ...item, status: nextStatus };
        })
      );
    };

    const updateIntensity = (id: string, intensity: number) => {
      setSmorgasbordItems(prev =>
        prev.map(item =>
          item.id === id ? { ...item, intensity } : item
        )
      );
    };

    const addCustomItem = (item: SmorgasbordItem) => {
      setSmorgasbordItems(prev => [...prev, item]);
      setShowCustomForm(false);
    };

    const getStatusColor = (status: string) => {
      switch (status) {
        case 'yes': return 'bg-green-500 text-white';
        case 'no': return 'bg-red-500 text-white';
        case 'maybe': return 'bg-yellow-500 text-black';
        case 'future': return 'bg-blue-500 text-white';
        default: return 'bg-gray-500 text-white';
      }
    };
    
    const getStatusTextColor = (status: string) => {
      switch (status) {
        case 'yes': return 'text-green-500';
        case 'no': return 'text-red-500';
        case 'maybe': return 'text-yellow-500';
        case 'future': return 'text-blue-500';
        default: return 'text-gray-500';
      }
    };

    const handleOpenDetails = (item: SmorgasbordItem) => {
      setSelectedItem(item);
      setDetailsOpen(true);
    };

    const handleCloseDetails = () => {
      setDetailsOpen(false);
      setSelectedItem(null);
    };

    // Function to get items for the selected category
    const selectedItems = smorgasbordItems.filter(
      item => selectedCategory && item.category === selectedCategory
    );

    return (
      <div className={`modal-overlay ${isOpen ? "visible" : "hidden"}`}>
        <div className="modal-content p-6 max-w-5xl h-[85vh] overflow-hidden flex flex-col">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-2xl font-semibold">Relationship Smorgasbord</h2>
              {isCollaborationMode && collaborationStatus === 'active' && (
                <p className="text-sm text-gray-400">Collaborating with: {partnerName}</p>
              )}
            </div>
              <button onClick={onClose} className="text-3xl font-thin leading-8 hover:opacity-70">×</button>
          </div>

          {/* Collaboration UI */}
          <CollaborationPanel />

          <div className="flex-grow flex overflow-hidden">
            {/* Category selection wheel */}
            <div className="relative w-1/2 flex items-center justify-center">
              <div className="absolute w-[450px] h-[450px] rounded-full border-2 border-gray-600 bg-gray-800/50 backdrop-blur-sm">
                {/* Render category segments in a circle */}
                {categories.map((category, index) => {
                  const angleSegment = (2 * Math.PI) / categories.length;
                  const angle = index * angleSegment;
                  const radius = 225; // Half of 450px
                  
                  // Calculate position on the circle
                  const x = radius * Math.cos(angle - Math.PI/2); // -90° offset to start at top
                  const y = radius * Math.sin(angle - Math.PI/2);
                  
                  // Calculate the segment's arc
                  const startAngle = angle - (angleSegment / 2) - Math.PI/2;
                  const endAngle = angle + (angleSegment / 2) - Math.PI/2;
                  
                  // Create an SVG arc path for the segment
                  const largeArcFlag = endAngle - startAngle <= Math.PI ? "0" : "1";
                  const x1 = radius * Math.cos(startAngle);
                  const y1 = radius * Math.sin(startAngle);
                  const x2 = radius * Math.cos(endAngle);
                  const y2 = radius * Math.sin(endAngle);
                  
                  // Convert to the circle's coordinate system (center is 225,225)
                  const cx = 225;
                  const cy = 225;
                  const path = `M ${cx} ${cy} L ${cx + x1} ${cy + y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${cx + x2} ${cy + y2} Z`;
                  
                  // Calculate counts for this category
                  const categoryItems = smorgasbordItems.filter(item => item.category === category);
                  const matchingCount = categoryItems.filter(item => 
                    item.status === 'yes' && item.partnerStatus === 'yes'
                  ).length;
                  
                  // Determine fill color based on matches (if in collaboration mode)
                  let fillColor = selectedCategory === category ? "rgba(236, 72, 153, 0.4)" : "rgba(80, 80, 100, 0.4)";
                  if (isCollaborationMode && collaborationStatus === 'active') {
                    if (matchingCount > 0) {
                      // More matches = more intense green
                      const intensity = Math.min(0.3 + (matchingCount / categoryItems.length) * 0.7, 0.8);
                      fillColor = selectedCategory === category 
                        ? `rgba(34, 197, 94, ${intensity})` 
                        : `rgba(34, 197, 94, ${intensity * 0.7})`;
                    }
                  }
                  
                  return (
                    <svg key={category} className="absolute inset-0" style={{ overflow: 'visible' }}>
                      <path 
                        d={path} 
                        fill={fillColor}
                        className="cursor-pointer hover:brightness-125 transition-all"
                        onClick={() => setSelectedCategory(category)}
                      />
                      {/* Text position: halfway along the radius, at the segment's angle */}
                      <text
                        x={cx + (radius * 0.65 * Math.cos(angle - Math.PI/2))}
                        y={cy + (radius * 0.65 * Math.sin(angle - Math.PI/2))}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="white"
                        fontSize="16"
                        fontWeight={selectedCategory === category ? "bold" : "normal"}
                        className="pointer-events-none"
                      >
                        {category}
                      </text>
                      
                      {/* Indicate number of matching preferences in collaboration mode */}
                      {isCollaborationMode && collaborationStatus === 'active' && matchingCount > 0 && (
                        <text
                          x={cx + (radius * 0.85 * Math.cos(angle - Math.PI/2))}
                          y={cy + (radius * 0.85 * Math.sin(angle - Math.PI/2))}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="#10b981"
                          fontSize="14"
                          fontWeight="bold"
                          className="pointer-events-none"
                        >
                          {matchingCount} match{matchingCount !== 1 ? 'es' : ''}
                        </text>
                      )}
                    </svg>
                  );
                })}
                
                {/* Center circle with selected category */}
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[150px] h-[150px] rounded-full bg-gray-900 flex items-center justify-center">
                  <div className="text-center">
                    <span className="text-lg font-bold">
                      {selectedCategory || "Select a category"}
                    </span>
                    {selectedCategory && (
                      <div className="text-sm text-gray-400 mt-1">
                        {smorgasbordItems.filter(item => item.category === selectedCategory).length} items
            </div>
          )}
                  </div>
                </div>
              </div>
            </div>
            
            {/* Item plates */}
            <div className="w-1/2 pl-6 overflow-y-auto">
              <h3 className="text-xl font-medium text-pink-300 mb-4">{selectedCategory}</h3>
              
              <div className="grid grid-cols-2 gap-4">
                {selectedItems.map(item => (
                      <div
                        key={item.id}
                    className={`p-4 rounded-lg transition-all bg-gray-800 hover:bg-gray-700 shadow-md cursor-pointer ${
                      isCollaborationMode && item.status === 'yes' && item.partnerStatus === 'yes' 
                        ? 'ring-2 ring-green-500 ring-opacity-50' 
                        : ''
                    }`}
                    onClick={() => handleOpenDetails(item)}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <h4 className="font-medium">{item.label}</h4>
                      <div className={`px-3 py-1 rounded-full text-sm ${getStatusColor(item.status)}`}>
                        {item.status}
                      </div>
                    </div>
                    <p className="text-sm text-gray-300 mb-2 line-clamp-2">{item.description}</p>
                    
                    <div className="w-full bg-gray-700 h-2 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-pink-500"
                        style={{ width: `${item.intensity}%` }}
                      />
                    </div>
                    
                    {isCollaborationMode && collaborationStatus === 'active' && item.partnerStatus && (
                      <div className="flex items-center justify-between mt-3 pt-2 border-t border-gray-700">
                        <span className="text-xs text-gray-400">{partnerName}:</span>
                        <div className={`px-2 py-0.5 rounded-full text-xs ${getStatusColor(item.partnerStatus)}`}>
                          {item.partnerStatus}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              
              {selectedItems.length === 0 && (
                <div className="text-center py-8">
                  <p className="text-gray-400">No items in this category</p>
                </div>
              )}
            </div>
          </div>

          {/* Item details modal */}
          {detailsOpen && selectedItem && (
            <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
              <div className="bg-gray-800 p-6 rounded-xl max-w-2xl w-full">
                <div className="flex justify-between mb-4">
                  <h3 className="text-xl font-semibold">{selectedItem.label}</h3>
                  <button onClick={handleCloseDetails} className="text-2xl">×</button>
                </div>
                
                <p className="text-gray-300 mb-4">{selectedItem.description}</p>
                
                <div className="mb-4">
                  <label className="block text-sm text-gray-400 mb-1">Status</label>
                  <div className="flex gap-2">
                    {(['yes', 'no', 'maybe', 'future'] as const).map(status => (
                      <button
                        key={status}
                        className={`px-3 py-1 rounded-full ${selectedItem.status === status ? getStatusColor(status) : 'bg-gray-700'}`}
                        onClick={() => {
                          setSmorgasbordItems(prev =>
                            prev.map(i =>
                              i.id === selectedItem.id ? { ...i, status } : i
                            )
                          );
                        }}
                      >
                        {status}
                      </button>
                    ))}
                          </div>
                        </div>
                        
                <div className="mb-4">
                  <label className="block text-sm text-gray-400 mb-1">Intensity: {selectedItem.intensity}%</label>
                            <input
                              type="range"
                              min="0"
                              max="100"
                    value={selectedItem.intensity}
                    onChange={(e) => updateIntensity(selectedItem.id, parseInt(e.target.value))}
                              className="w-full"
                            />
                          </div>

                <div className="mb-6">
                  <label className="block text-sm text-gray-400 mb-1">Notes</label>
                          <textarea
                            placeholder="Add notes..."
                    className="w-full p-3 bg-gray-700 rounded text-sm min-h-[100px]"
                    value={selectedItem.notes}
                            onChange={(e) => {
                              setSmorgasbordItems(prev =>
                                prev.map(i =>
                          i.id === selectedItem.id ? { ...i, notes: e.target.value } : i
                                )
                              );
                            }}
                          />
                </div>

                {isCollaborationMode && collaborationStatus === 'active' && (
                  <div className="p-4 bg-gray-900 rounded-lg mb-4">
                              <div className="flex justify-between items-center mb-2">
                      <span className="text-sm font-medium text-gray-400">{partnerName}'s Response:</span>
                      <div className={`px-2 py-1 rounded-full text-xs ${getStatusColor(selectedItem.partnerStatus || 'maybe')}`}>
                        {selectedItem.partnerStatus || 'pending'}
                                </div>
                              </div>
                    
                    {selectedItem.partnerIntensity !== undefined && (
                      <div className="mb-3">
                        <label className="text-xs text-gray-400 block mb-1">Partner's Intensity: {selectedItem.partnerIntensity}%</label>
                                  <div className="h-2 bg-gray-700 rounded overflow-hidden">
                                    <div 
                                      className="h-full bg-pink-500"
                            style={{ width: `${selectedItem.partnerIntensity}%` }}
                                    />
                                  </div>
                                </div>
                              )}
                    
                    {selectedItem.partnerNotes && (
                      <div>
                        <label className="text-xs text-gray-400 block mb-1">Partner's Notes:</label>
                        <p className="text-sm text-gray-300">{selectedItem.partnerNotes}</p>
                      </div>
                              )}
                            </div>
                          )}
                
                <div className="flex justify-end">
                  <button
                    onClick={handleCloseDetails}
                    className="px-4 py-2 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 rounded-lg transition-colors"
                  >
                    Done
                  </button>
                        </div>
                      </div>
                </div>
          )}

            <div className="mt-6 flex justify-between">
              <button 
                onClick={() => setShowCustomForm(true)}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
              >
                Add Custom Element
              </button>
              <div className="flex gap-4">
                <button 
                  onClick={() => setSmorgasbordItems(prev => 
                    prev.map(item => ({ ...item, status: 'maybe', intensity: 50, notes: '' }))
                  )}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
                >
                  Reset All
                </button>
              <button onClick={onClose} className="px-4 py-2 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 border border-pink-500/30 rounded-lg transition-colors">
                Close
              </button>
              </div>
            </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className={`modal-overlay ${isOpen ? "visible" : "hidden"}`}>
        <div className="modal-content">
          <div className="flex flex-col">
            <div className="flex justify-between items-center pb-4">
              <h1 className="settings-title">Settings</h1>
              <button
                onClick={onClose}
                className="text-3xl font-thin leading-8 hover:opacity-70 transition-opacity"
              >
                ×
              </button>
            </div>

            <div className="flex flex-col md:flex-row gap-6">
              {/* Settings Navigation */}
              <div className="settings-nav md:w-1/4 border-b md:border-b-0 md:border-r border-gray-700 pb-4 md:pb-0 md:pr-4">
                {settingsSections.map(section => (
                  <div
                    key={section.id}
                    onClick={() => setActiveSection(section.id)}
                    className={`settings-nav-item ${
                      activeSection === section.id ? 'active' : ''
                    }`}
                  >
                    <span className="mr-2">{section.icon}</span>
                    <span>{section.title}</span>
                  </div>
                ))}
              </div>

              {/* Settings Content */}
              <div className="settings-content md:w-3/4 overflow-y-auto">
                <div className="settings-section">
                  {settingsSections.find(s => s.id === activeSection)?.content}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-gray-600">
              <button className="base-button" onClick={onClose}>
                Cancel
              </button>
              <button className="base-button" onClick={handleSave}>
                Save Settings
              </button>
            </div>
          </div>
        </div>

        {/* Stick Dashboard Modal */}
        {showStickDashboard && (
          <StickDashboard onClose={() => setShowStickDashboard(false)} />
        )}

        {/* Game of Life Modal */}
        {showGameOfLife && (
          <GameOfLife onClose={() => setShowGameOfLife(false)} />
        )}

        {/* Add Smorgasbord Modal */}
        <SmorgasbordModal 
          isOpen={showSmorgasbordModal} 
          onClose={() => setShowSmorgasbordModal(false)} 
        />

        {/* Add LLMTester modal */}
        {showLLMTester && (
          <div className="modal-overlay visible">
            <LLMTester onClose={() => setShowLLMTester(false)} />
          </div>
        )}

        {showSimeticWisp && (
          <div className="modal-overlay visible">
            <SimeticWisp onClose={() => setShowSimeticWisp(false)} />
          </div>
        )}

        {/* TelegramLink Modal */}
        {showTelegramLink && (
          <TelegramLinkModal
            telegramCode={telegramCode}
            isLoading={isGeneratingTelegramCode}
            error={telegramLinkError}
            onClose={() => setShowTelegramLink(false)}
          />
        )}
        
        {/* Omi Link Modal */}
        {showOmiLink && (
          <OmiAccountLink
            onClose={() => setShowOmiLink(false)}
          />
        )}
      </div>
    </>
  );
};

