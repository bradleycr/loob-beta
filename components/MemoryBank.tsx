"use client";

import React, { useEffect, useState } from 'react';
import { useGlobalState } from './GlobalStateContext';
import { format, parseISO } from 'date-fns';

interface MemoryBankProps {
  onClose: () => void;
  setView?: (view: string) => void;
}

interface MemoryEntry {
  id: string;
  content: string;
  createdAt: string;
  pseudonym: string;
  analysis?: {
    mood: string | null;
    topics: string[];
    actionItems: string[];
    sentiment: string | null;
    title?: string;
    emoji?: string | null;
  };
  metadata?: {
    source: string;
    version: string;
    hasEmbedding: boolean;
    formatVersion?: string;
    hasSpeakers?: boolean;
    originalData?: {
      structured?: {
        title?: string;
        overview?: string;
        emoji?: string;
        category?: string;
        action_items?: Array<{
          description: string;
          completed: boolean;
        }>;
      };
    };
  };
}

export const MemoryBank: React.FC<MemoryBankProps> = ({ onClose, setView }) => {
  const { user } = useGlobalState();
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);
  const [memoryTypeView, setMemoryTypeView] = useState<'all' | 'omi' | 'other'>('all');
  const [showOmiInstructions, setShowOmiInstructions] = useState(false);

  const fetchMemories = async () => {
    if (!user || !user.userId) {
      console.error('MemoryBank: No user ID found');
      setError('No user ID found. Please log in.');
      setLoading(false);
      return;
    }
    
    console.log('MemoryBank: Fetching memories for user', user.userId);
    
    try {
      setLoading(true);
      setError(null);
      
      // Fetch all memories with no date restriction
      const apiUrl = `/api/memories?userId=${user.userId}&limit=100`;
      console.log('MemoryBank: Fetching from API:', apiUrl);
      
      const response = await fetch(apiUrl);
      
      // Parse the response before checking if it's ok
      let data: any;
      try {
        data = await response.json();
        console.log('MemoryBank: API response received, status:', response.status, 'data length:', Array.isArray(data) ? data.length : 'not an array');
      } catch (parseError) {
        console.error('MemoryBank: Error parsing response:', parseError);
        throw new Error('Failed to parse API response');
      }
      
      if (!response.ok) {
        throw new Error(typeof data === 'object' && data.error ? data.error : 'Failed to fetch memories');
      }
      
      // Sort memories by date, newest first
      const sortedMemories = Array.isArray(data) ? data.sort((a: MemoryEntry, b: MemoryEntry) => 
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ) : [];
      
      setMemories(sortedMemories);
    } catch (error) {
      console.error('Error fetching memories:', error);
      setError(error instanceof Error ? error.message : 'Failed to load your memories. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMemories();
  }, [user.userId]);

  const groupMemoriesByDate = (memories: MemoryEntry[]) => {
    return memories.reduce((groups: Record<string, MemoryEntry[]>, memory) => {
      const date = format(parseISO(memory.createdAt), 'MMMM d, yyyy');
      if (!groups[date]) groups[date] = [];
      groups[date].push(memory);
      return groups;
    }, {});
  };

  const filteredMemories = memories.filter(memory => {
    // Filter by search term
    const matchesSearch = memory.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
      memory.analysis?.topics?.some(topic => 
        topic.toLowerCase().includes(searchTerm.toLowerCase())
      );
    
    // Filter by source if sourceFilter is set
    const matchesSource = sourceFilter 
      ? memory.metadata?.source === sourceFilter
      : true;
    
    // Filter by memory type (omi vs other)
    const matchesType = memoryTypeView === 'all' 
      ? true 
      : memoryTypeView === 'omi'
        ? memory.metadata?.source === 'omi'
        : memory.metadata?.source !== 'omi';
    
    return matchesSearch && matchesSource && matchesType;
  });

  const groupedMemories = groupMemoriesByDate(filteredMemories);
  const dates = Object.keys(groupedMemories).sort((a, b) => 
    new Date(b).getTime() - new Date(a).getTime()
  );

  const extractKeywords = (content: string): string[] => {
    const words = content.toLowerCase().split(/\W+/);
    const commonWords = new Set(['the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'was', 'is', 'are']);
    return [...new Set(words)]
      .filter(word => word.length > 3 && !commonWords.has(word))
      .slice(0, 5);
  };

  // Get unique sources for filtering
  const sources = [...new Set(
    memories
      .map(memory => memory.metadata?.source)
      .filter(Boolean)
  )];

  // Helper function to format transcript content with speakers
  const formatContent = (memory: MemoryEntry): JSX.Element => {
    // Check if this is a conversation with speakers (new Omi format)
    if (memory.metadata?.hasSpeakers) {
      const lines = memory.content.split('\n\n');
      return (
        <div className="conversation-transcript">
          {lines.map((line, i) => {
            // Check if line has a speaker prefix (e.g., "Speaker 1: ")
            const speakerMatch = line.match(/^(You|Speaker \d+): (.*)/);
            if (speakerMatch) {
              const [, speaker, text] = speakerMatch;
              const isUser = speaker === 'You';
              return (
                <div 
                  key={i} 
                  className={`transcript-line ${isUser ? 'user-line' : ''} mb-2`}
                >
                  <span className="speaker-label font-semibold text-blue-300">
                    {speaker}:
                  </span>
                  <span className="speaker-text ml-2">{text}</span>
                </div>
              );
            }
            // Regular line without speaker
            return <p key={i} className="mb-2">{line}</p>;
          })}
        </div>
      );
    }

    // For structured data that doesn't have conversation format
    if (memory.metadata?.formatVersion === 'v2' && memory.metadata?.originalData?.structured) {
      const structured = memory.metadata.originalData.structured;
      if (structured.overview) {
        return (
          <div>
            {structured.title && (
              <h4 className="text-lg font-medium mb-2">{structured.title}</h4>
            )}
            <p className="whitespace-pre-wrap">{memory.content}</p>
          </div>
        );
      }
    }

    // Default rendering for regular content
    return <div className="whitespace-pre-wrap">{memory.content}</div>;
  };

  const toggleOmiInstructions = () => {
    setShowOmiInstructions(!showOmiInstructions);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div 
        role="dialog"
        aria-modal="true"
        aria-labelledby="memory-bank-title"
        className="bg-gray-900 text-white rounded-xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col"
      >
        <div className="flex items-center justify-between p-6 border-b border-gray-800">
          <h2 id="memory-bank-title" className="text-2xl font-semibold gradient-title">
            Memory Bank
          </h2>
          <div className="flex items-center gap-3">
            <button
              onClick={toggleOmiInstructions}
              className="text-sm text-blue-400 hover:text-blue-300 flex items-center touch-target"
              aria-label="Connect Omi device"
            >
              <span className="hidden sm:inline">Connect Omi</span>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </button>
            <button
              onClick={onClose}
              aria-label="Close"
              className="text-gray-400 hover:text-white transition-colors text-2xl touch-target"
            >
              ×
            </button>
          </div>
        </div>

        {/* Omi Instructions Modal */}
        {showOmiInstructions && (
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md z-10 flex items-center justify-center p-6">
            <div className="bg-gray-800 rounded-xl max-w-md p-6 space-y-4">
              <h3 className="text-xl font-semibold text-blue-300">Connect Your Omi Device</h3>
              <p className="text-gray-300">The Omi device helps capture your audio memories and conversations for later reference.</p>
              <ol className="list-decimal pl-5 space-y-2 text-gray-300">
                <li>Download the Omi.me app from your device's app store</li>
                <li>Open the Omi app and search for "Loob" in the Omi app store</li>
                <li>Install the Loob integration and follow the setup instructions in the Omi app</li>
                <li>Once connected, your Omi memories will appear in the "Pod Memories" tab</li>
              </ol>
              <div className="flex justify-between pt-4">
                <a 
                  href="https://omi.me" 
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary text-sm py-2 px-4 rounded-full"
                >
                  Visit Omi.me
                </a>
                <button 
                  onClick={toggleOmiInstructions}
                  className="text-gray-400 hover:text-white touch-target"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Search Bar */}
        <div className="px-6 pt-4">
          <div className="flex flex-col md:flex-row gap-3 items-center">
            <input
              type="text"
              placeholder="Search your memories..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 bg-gray-800 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 no-zoom-fix"
              aria-label="Search memories"
            />
            
            {/* Source filter dropdown */}
            {sources.length > 1 && (
              <div className="flex-shrink-0">
                <select
                  value={sourceFilter || ''}
                  onChange={(e) => setSourceFilter(e.target.value || null)}
                  className="bg-gray-800 text-white rounded-lg p-2 border border-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  aria-label="Filter by source"
                >
                  <option value="">All Sources</option>
                  {sources.map(source => (
                    <option key={source} value={source}>
                      {source === 'daily_dump' ? 'Loob' : source === 'omi' ? 'Omi' : source}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
        
        {/* Memory Type Tabs */}
        <div className="px-6 pt-4">
          <div className="flex space-x-3 border-b border-gray-700">
            <button
              onClick={() => setMemoryTypeView('all')}
              className={`py-2 px-4 text-sm font-medium transition-all ${
                memoryTypeView === 'all'
                  ? 'border-b-2 border-purple-500 text-white'
                  : 'text-gray-400 hover:text-gray-300'
              }`}
            >
              All Memories
            </button>
            <button
              onClick={() => setMemoryTypeView('omi')}
              className={`py-2 px-4 text-sm font-medium transition-all ${
                memoryTypeView === 'omi'
                  ? 'border-b-2 border-purple-500 text-white'
                  : 'text-gray-400 hover:text-gray-300'
              }`}
            >
              Pod Memories
            </button>
            <button
              onClick={() => setMemoryTypeView('other')}
              className={`py-2 px-4 text-sm font-medium transition-all ${
                memoryTypeView === 'other'
                  ? 'border-b-2 border-purple-500 text-white'
                  : 'text-gray-400 hover:text-gray-300'
              }`}
            >
              Loob Memories
            </button>
          </div>
        </div>

        {/* Date Navigation */}
        <div className="px-6 pt-4 overflow-x-auto">
          <div className="flex space-x-2 pb-2">
            {dates.map(date => (
              <button
                key={date}
                onClick={() => setSelectedDate(date === selectedDate ? null : date)}
                className={`px-4 py-2 rounded-full text-sm whitespace-nowrap transition-all ${
                  selectedDate === date
                    ? 'bg-gradient-to-r from-pink-200 via-purple-200 to-blue-200 text-gray-800'
                    : 'bg-gray-800 text-gray-300 hover:bg-gradient-to-r hover:from-pink-200/30 hover:via-purple-200/30 hover:to-blue-200/30'
                }`}
                role="tab"
                aria-selected={selectedDate === date}
                aria-controls={`${date}-tab`}
              >
                {date}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};