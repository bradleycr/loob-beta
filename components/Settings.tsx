// settings.tsx
"use client";

import React, { useState, useEffect } from "react";
import { useGlobalState } from "./GlobalStateContext";
import Dropdown from "./Dropdown";
import Toggle from "./Toggle";
import { SimilarityMetric } from "../app/hooks/useConfiguration";
import StickDashboard from "./StickDashboard";
import GameOfLife from "./GameOfLife";
import { LLMTester } from "./LLMTester";
import "./Settings.css";
import { FaCog, FaBuilding, FaTools, FaGamepad, FaHeart, FaRobot, FaTelegram } from 'react-icons/fa';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  useRag: boolean;
  llm: string;
  similarityMetric: SimilarityMetric;
  setConfiguration: (
    useRag: boolean,
    llm: string,
    similarityMetric: SimilarityMetric
  ) => void;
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

const Settings: React.FC<Props> = ({
  isOpen,
  onClose,
  useRag,
  llm,
  similarityMetric,
  setConfiguration,
}) => {
  const {
    connectedLoobricates = [],
    isAnonymous,
    userId,
  } = useGlobalState();

  const [rag, setRag] = useState(useRag);
  const [selectedLlm, setSelectedLlm] = useState(llm);
  const [showStickDashboard, setShowStickDashboard] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('general');
  const [showJoinInfo, setShowJoinInfo] = useState(false);
  const [showGameOfLife, setShowGameOfLife] = useState(false);
  const [showSmorgasbord, setShowSmorgasbord] = useState(false);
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
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [showLLMTester, setShowLLMTester] = useState(false);
  const [showTelegramLink, setShowTelegramLink] = useState(false);
  const [linkCode, setLinkCode] = useState<TelegramLinkCode | null>(null);
  const [linkCodeError, setLinkCodeError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setRag(useRag);
      setSelectedLlm(llm);
    }
  }, [isOpen, useRag, llm]);

  // Auto-save effect
  useEffect(() => {
    if (isOpen) {
      setConfiguration(rag, selectedLlm, similarityMetric);
    }
  }, [rag, selectedLlm]); // Auto-save when these values change

  const llmOptions = [
    { id: 'gpt-3.5-turbo', label: "GPT 3.5 Turbo", value: "gpt-3.5-turbo" },
    { id: 'gpt-4', label: "GPT 4", value: "gpt-4" },
    { id: 'mixtral-8x7b', label: "Mixtral 8x7B", value: "mistralai/Mixtral-8x7B-Instruct-v0.1" },
    { id: 'yi-34b-chat', label: "Yi 34B Chat", value: "zero-one-ai/Yi-34B-Chat" },
    { id: 'llama-2-13b', label: "Llama 2 13B", value: "togethercomputer/llama-2-13b-chat" },
    { id: 'groq-mixtral-8x7b', label: "Groq Mixtral 8x7B", value: "mixtral-8x7b-32768" },
    { id: 'groq-llama2-70b', label: "Groq LLaMA2 70B", value: "llama2-70b-4096" },
    { id: 'groq-gemma-7b', label: "Groq Gemma 7B", value: "gemma-7b-it" }
  ];

  const handleSave = () => {
    setConfiguration(rag, selectedLlm, similarityMetric);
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
      onClick: () => setShowSmorgasbord(true),
    },
    {
      id: 'llm-tester',
      title: 'Test LLM Configuration',
      description: 'Test all configured LLM models and their response times',
      icon: <FaRobot />,
      onClick: () => setShowLLMTester(true),
    }
  ];

  const handleSignIn = () => {
    window.location.reload();
  };

  // Function to generate a new linking code
  const generateTelegramLinkCode = async () => {
    try {
      const response = await fetch('/api/telegram/generate-link-code', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to generate link code');
      }
      
      const data = await response.json();
      setLinkCode({
        code: data.code,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes from now
      });
      setLinkCodeError(null);
    } catch (error) {
      setLinkCodeError('Failed to generate link code. Please try again.');
      console.error('Error generating link code:', error);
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

  const settingsSections = [
    {
      id: 'general',
      title: 'General Settings',
      icon: <FaCog className="text-lg" />,
      content: (
        <div className="space-y-4">
          <div className="flex flex-col gap-4">
            {!isAnonymous && (
              // Telegram Integration Section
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

                  {showTelegramLink && (
                    <div className="mt-4 p-4 bg-gray-700 rounded-lg">
                      {linkCodeError ? (
                        <div className="text-red-400 mb-2">{linkCodeError}</div>
                      ) : linkCode ? (
                        <>
                          <div className="text-sm text-gray-300 mb-2">
                            Your linking code (expires in {formatTimeRemaining(linkCode.expiresAt)}):
                          </div>
                          <div className="bg-gray-800 p-3 rounded font-mono text-lg text-center mb-3">
                            {linkCode.code}
                          </div>
                          <div className="text-sm text-gray-400">
                            Send this code to the Loob bot on Telegram to link your account.
                          </div>
                          <button 
                            className="base-button w-full mt-3"
                            onClick={generateTelegramLinkCode}
                          >
                            Generate New Code
                          </button>
                        </>
                      ) : (
                        <div className="text-center text-gray-400">
                          Generating code...
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            <Dropdown
              fieldId="llm"
              label="LLM Model"
              options={llmOptions}
              value={selectedLlm}
              onSelect={setSelectedLlm}
            />
            <Toggle
              enabled={rag}
              label="Enable vector content (RAG)"
              onChange={() => setRag(!rag)}
            />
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
                      {connectedLoobricates.map(loobricate => (
                        <li 
                          key={loobricate.id}
                          className="flex items-center justify-between p-2 bg-gray-700 rounded-md"
                        >
                          <div>
                            <span className="font-medium">{loobricate.name}</span>
                            <span className="text-sm text-gray-400 ml-2">
                              {loobricate.role === 'admin' ? '(Admin)' : '(Member)'}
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
      title: 'Tools',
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

  // Update SmorgasbordModal component
  const SmorgasbordModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
    const categories = Array.from(new Set(smorgasbordItems.map(item => item.category)));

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
        case 'yes': return 'bg-green-500';
        case 'no': return 'bg-red-500';
        case 'maybe': return 'bg-yellow-500';
        case 'future': return 'bg-blue-500';
        default: return 'bg-gray-500';
      }
    };

    return (
      <div className={`modal-overlay ${isOpen ? "visible" : "hidden"}`}>
        <div className="modal-content p-6 max-w-6xl">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-2xl font-semibold">Relationship Smorgasbord</h2>
              {isCollaborationMode && (
                <p className="text-sm text-gray-400">Collaborating with: {partnerName}</p>
              )}
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setIsCollaborationMode(!isCollaborationMode)}
                className="base-button"
              >
                {isCollaborationMode ? 'Exit Collaboration' : 'Start Collaboration'}
              </button>
              <button onClick={onClose} className="text-3xl font-thin leading-8 hover:opacity-70">×</button>
            </div>
          </div>

          {isCollaborationMode && !partnerName && (
            <div className="mb-6">
              <input
                type="text"
                placeholder="Enter partner's name"
                className="w-full p-2 bg-gray-700 rounded"
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
              />
            </div>
          )}

          <div className="grid gap-6">
            {categories.map(category => (
              <div key={category} className="space-y-4 smorgasbord-category">
                <h3 className="text-xl font-medium text-pink-300">{category}</h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {smorgasbordItems
                    .filter(item => item.category === category)
                    .map(item => (
                      <div
                        key={item.id}
                        className={`p-4 rounded-lg transition-all bg-gray-800 hover:bg-gray-700`}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <h4 className="font-medium">{item.label}</h4>
                          <div 
                            className={`px-3 py-1 rounded-full text-sm ${getStatusColor(item.status)}`}
                            onClick={() => toggleStatus(item.id)}
                          >
                            {item.status}
                          </div>
                        </div>
                        <p className="text-sm text-gray-300 mb-4">{item.description}</p>
                        
                        <div className="space-y-4">
                          <div>
                            <label className="text-sm text-gray-400">Intensity</label>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={item.intensity}
                              onChange={(e) => updateIntensity(item.id, parseInt(e.target.value))}
                              className="w-full"
                            />
                          </div>

                          <textarea
                            placeholder="Add notes..."
                            className="w-full p-2 bg-gray-700 rounded text-sm"
                            value={item.notes}
                            onChange={(e) => {
                              setSmorgasbordItems(prev =>
                                prev.map(i =>
                                  i.id === item.id ? { ...i, notes: e.target.value } : i
                                )
                              );
                            }}
                          />

                          {isCollaborationMode && (
                            <div className="mt-4 p-3 bg-gray-900 rounded">
                              <div className="flex justify-between items-center mb-2">
                                <span className="text-sm text-gray-400">{partnerName}'s Response:</span>
                                <div className={`px-2 py-1 rounded-full text-xs ${getStatusColor(item.partnerStatus || 'maybe')}`}>
                                  {item.partnerStatus || 'pending'}
                                </div>
                              </div>
                              {item.partnerIntensity !== undefined && (
                                <div className="mb-2">
                                  <label className="text-xs text-gray-400">Partner's Intensity</label>
                                  <div className="h-2 bg-gray-700 rounded overflow-hidden">
                                    <div 
                                      className="h-full bg-pink-500"
                                      style={{ width: `${item.partnerIntensity}%` }}
                                    />
                                  </div>
                                </div>
                              )}
                              {item.partnerNotes && (
                                <p className="text-sm text-gray-400">{item.partnerNotes}</p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>

          {showCustomForm ? (
            <CustomItemForm
              onAdd={addCustomItem}
              onCancel={() => setShowCustomForm(false)}
            />
          ) : (
            <div className="mt-6 flex justify-between">
              <button 
                onClick={() => setShowCustomForm(true)}
                className="base-button"
              >
                Add Custom Element
              </button>
              <div className="flex gap-4">
                <button 
                  onClick={() => setSmorgasbordItems(prev => 
                    prev.map(item => ({ ...item, status: 'maybe', intensity: 50, notes: '' }))
                  )}
                  className="base-button"
                >
                  Reset All
                </button>
                <button onClick={onClose} className="base-button">Close</button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className={`modal-overlay ${isOpen ? "visible" : "hidden"}`}>
        <div className="modal-content p-4">
          <div className="flex flex-col">
            <div className="flex justify-between items-center pb-4">
              <h1 className="text-xl font-medium">Settings</h1>
              <button
                onClick={onClose}
                className="text-3xl font-thin leading-8 hover:opacity-70 transition-opacity"
              >
                ×
              </button>
            </div>

            <div className="flex flex-col">
              {/* Settings Navigation */}
              <div className="border-b border-gray-700 pb-2">
                {settingsSections.map(section => (
                  <div
                    key={section.id}
                    onClick={() => setActiveSection(section.id)}
                    className={`flex items-center p-2 rounded-lg cursor-pointer mb-2 ${
                      activeSection === section.id ? 'bg-gray-700' : 'hover:bg-gray-800'
                    }`}
                  >
                    <span className="mr-2">{section.icon}</span>
                    <span className="text-sm">{section.title}</span>
                  </div>
                ))}
              </div>

              {/* Settings Content */}
              <div className="overflow-y-auto">
                {settingsSections.find(s => s.id === activeSection)?.content}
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
          isOpen={showSmorgasbord} 
          onClose={() => setShowSmorgasbord(false)} 
        />

        {/* Add LLMTester modal */}
        {showLLMTester && (
          <LLMTester onClose={() => setShowLLMTester(false)} />
        )}
      </div>
    </>
  );
};

export default Settings;
