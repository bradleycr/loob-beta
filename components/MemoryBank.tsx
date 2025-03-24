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

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div 
        role="dialog"
        aria-modal="true"
        aria-labelledby="memory-bank-title"
        className="bg-gray-900 text-white rounded-xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col"
      >
        <div className="flex items-center justify-between p-6 border-b border-gray-800">
          <h2 id="memory-bank-title" className="text-2xl font-semibold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            Memory Bank
          </h2>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setView && setView("Profile")}
              className="text-sm text-blue-400 hover:text-blue-300 flex items-center"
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
              className="text-gray-400 hover:text-white transition-colors text-2xl"
            >
              ×
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="px-6 pt-4">
          <div className="flex flex-col md:flex-row gap-3 items-center">
            <input
              type="text"
              placeholder="Search your memories..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 bg-gray-800 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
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

        {/* Content */}
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-blue-400 animate-pulse" role="status" aria-live="polite">Loading your memories...</div>
          </div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center flex-col gap-4">
            <div className="text-red-400" role="alert">{error}</div>
            <button
              onClick={fetchMemories}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 rounded-lg text-white transition-colors"
              aria-label="Try loading memories again"
            >
              Try Again
            </button>
          </div>
        ) : dates.length === 0 ? (
          <div className="flex-1 flex items-center justify-center flex-col gap-4">
            <div className="text-gray-400" role="status">
              {searchTerm || sourceFilter ? 'No memories found matching your filters' : 'No memories found'}
            </div>
            {(searchTerm || sourceFilter) && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setSourceFilter(null);
                }}
                className="text-purple-400 hover:text-purple-300"
                aria-label="Clear filters"
              >
                Clear filters
              </button>
            )}
          </div>
        ) :
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {(selectedDate ? [selectedDate] : dates).map(date => (
              <div key={date} className="space-y-4" role="tabpanel" id={`${date}-tab`} aria-labelledby={date}>
                <h3 className="text-lg font-semibold text-gray-300">{date}</h3>
                {groupedMemories[date].map((memory) => (
                  <div
                    key={memory.id}
                    className="bg-gray-800/50 backdrop-blur rounded-lg p-6 space-y-3 hover:bg-gray-800/70 transition-colors"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-2">
                        <div className="text-sm text-gray-400">
                          {format(parseISO(memory.createdAt), 'h:mm a')}
                        </div>
                        
                        {/* Source badge with emoji if available */}
                        <div className="flex items-center">
                          {memory.analysis?.emoji && (
                            <span className="mr-1 text-lg" role="img" aria-label="memory emoji">
                              {memory.analysis.emoji}
                            </span>
                          )}
                          {memory.metadata?.source && (
                            <div className="text-xs px-2 py-1 rounded-full bg-gray-700 text-gray-300">
                              {memory.metadata.source === 'daily_dump' ? 'Loob' : memory.metadata.source === 'omi' ? 'Omi' : memory.metadata.source}
                            </div>
                          )}
                        </div>
                        
                        {/* Conversation badge for multi-speaker content */}
                        {memory.metadata?.hasSpeakers && (
                          <div className="text-xs px-2 py-1 rounded-full bg-blue-900/50 text-blue-300">
                            Conversation
                          </div>
                        )}
                      </div>
                      
                      {/* Memory title for new format */}
                      {memory.analysis?.title && memory.metadata?.formatVersion === 'v2' && (
                        <div className="text-sm font-medium text-purple-300">
                          {memory.analysis.title}
                        </div>
                      )}
                      
                      {memory.analysis?.mood && (
                        <div className="text-sm px-3 py-1 rounded-full bg-gray-700 text-gray-300" role="note">
                          {memory.analysis.mood}
                        </div>
                      )}
                    </div>
                    
                    <div className="text-gray-200">
                      {formatContent(memory)}
                    </div>

                    {/* Topics */}
                    {memory.analysis?.topics && memory.analysis.topics.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2" role="list" aria-label="Topics">
                        {memory.analysis.topics.map((topic, i) => (
                          <span
                            key={i}
                            className="text-xs px-2 py-1 rounded-full bg-purple-900/50 text-purple-200"
                            role="listitem"
                          >
                            {topic}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Keywords - only for non-structured memories */}
                    {!memory.metadata?.formatVersion && (
                      <div className="flex flex-wrap gap-2 pt-2" role="list" aria-label="Keywords">
                        {extractKeywords(memory.content).map((keyword, i) => (
                          <span
                            key={i}
                            className="text-xs px-2 py-1 rounded-full bg-blue-900/50 text-blue-200"
                            role="listitem"
                          >
                            {keyword}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Action Items */}
                    {memory.analysis?.actionItems && memory.analysis.actionItems.length > 0 && (
                      <div className="border-t border-gray-700 mt-3 pt-3">
                        <h4 className="text-sm font-medium text-gray-300 mb-2">Action Items</h4>
                        <ul className="space-y-1 text-sm">
                          {memory.analysis.actionItems.map((item, i) => (
                            <li key={i} className="flex items-start gap-2 text-gray-400">
                              <span className="text-green-400">•</span>
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    
                    {/* Structured data if available */}
                    {memory.metadata?.originalData?.structured?.action_items && 
                     memory.metadata.originalData.structured.action_items.length > 0 && (
                      <div className="border-t border-gray-700 mt-3 pt-3">
                        <h4 className="text-sm font-medium text-gray-300 mb-2">Original Action Items</h4>
                        <ul className="space-y-1 text-sm">
                          {memory.metadata.originalData.structured.action_items.map((item, i) => (
                            <li key={i} className="flex items-start gap-2 text-gray-400">
                              <span className={item.completed ? "text-green-400" : "text-yellow-400"}>
                                {item.completed ? "✓" : "•"}
                              </span>
                              {item.description}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        }
      </div>
    </div>
  );
}; 