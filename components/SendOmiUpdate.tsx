import React, { useState } from 'react';
import { useGlobalState } from './GlobalStateContext';
import type { GlobalState } from './GlobalStateContext';

interface SendOmiUpdateProps {
  onClose: () => void;
  isOpen: boolean;
}

type TabType = 'memory' | 'conversation';

export const SendOmiUpdate: React.FC<SendOmiUpdateProps> = ({ onClose, isOpen }) => {
  const { user } = useGlobalState() as GlobalState;
  const [activeTab, setActiveTab] = useState<TabType>('memory');
  
  // Memory states
  const [memoryContent, setMemoryContent] = useState('');
  const [memoryTags, setMemoryTags] = useState('');
  
  // Conversation states
  const [conversationContent, setConversationContent] = useState('');
  const [conversationTitle, setConversationTitle] = useState('');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const handleMemorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!memoryContent.trim()) {
      setSubmitStatus({
        success: false,
        message: 'Please enter content for your memory'
      });
      return;
    }
    
    try {
      setIsSubmitting(true);
      
      // Parse tags from comma-separated string to array
      const tagsArray = memoryTags
        ? memoryTags.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0)
        : [];
      
      const response = await fetch('/api/omi-create-memory', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.userId,
          content: memoryContent.trim(),
          tags: tagsArray,
          source: 'other'
        }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setSubmitStatus({
          success: true,
          message: 'Memory created successfully in your Omi account'
        });
        
        // Reset form after successful submission
        setMemoryContent('');
        setMemoryTags('');
        
        // Close modal after 2 seconds if successful
        setTimeout(() => {
          onClose();
          setSubmitStatus(null);
        }, 2000);
      } else {
        setSubmitStatus({
          success: false,
          message: data.error || 'Failed to create memory. Please try again.'
        });
      }
    } catch (error) {
      console.error('Error creating memory in Omi:', error);
      setSubmitStatus({
        success: false,
        message: 'An unexpected error occurred. Please try again.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConversationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!conversationContent.trim()) {
      setSubmitStatus({
        success: false,
        message: 'Please enter content for your conversation'
      });
      return;
    }
    
    try {
      setIsSubmitting(true);
      
      const response = await fetch('/api/omi-create-conversation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.userId,
          content: conversationContent.trim(),
          title: conversationTitle.trim() || 'Conversation from Loob',
          source: 'message'
        }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setSubmitStatus({
          success: true,
          message: 'Conversation created successfully in your Omi account'
        });
        
        // Reset form after successful submission
        setConversationContent('');
        setConversationTitle('');
        
        // Close modal after 2 seconds if successful
        setTimeout(() => {
          onClose();
          setSubmitStatus(null);
        }, 2000);
      } else {
        setSubmitStatus({
          success: false,
          message: data.error || 'Failed to create conversation. Please try again.'
        });
      }
    } catch (error) {
      console.error('Error creating conversation in Omi:', error);
      setSubmitStatus({
        success: false,
        message: 'An unexpected error occurred. Please try again.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 px-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose}></div>
      
      <div className="bg-gray-900 rounded-xl w-full max-w-md p-6 relative z-10 border border-gray-800 shadow-xl">
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <span className="text-blue-400 text-2xl">🔄</span> Create in Omi
        </h2>
        
        {!user.omiUid ? (
          <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg mb-4">
            <p className="text-yellow-200 text-sm">
              You need to connect your Omi device first. Check the Omi Integration section in your profile.
            </p>
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="flex border-b border-gray-800 mb-6">
              <button
                className={`flex-1 px-4 py-3 font-medium text-sm ${
                  activeTab === 'memory'
                    ? 'text-blue-400 border-b-2 border-blue-400 bg-blue-400/5'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-800/50'
                }`}
                onClick={() => setActiveTab('memory')}
              >
                <div className="flex flex-col items-center gap-1">
                  <span className="text-lg">💭</span>
                  <span>Memory</span>
                </div>
              </button>
              <button
                className={`flex-1 px-4 py-3 font-medium text-sm ${
                  activeTab === 'conversation'
                    ? 'text-green-400 border-b-2 border-green-400 bg-green-400/5'
                    : 'text-gray-400 hover:text-gray-300 hover:bg-gray-800/50'
                }`}
                onClick={() => setActiveTab('conversation')}
              >
                <div className="flex flex-col items-center gap-1">
                  <span className="text-lg">💬</span>
                  <span>Conversation</span>
                </div>
              </button>
            </div>
            
            {/* Memory Form */}
            {activeTab === 'memory' && (
              <form onSubmit={handleMemorySubmit} className="space-y-5">
                <div className="border-l-2 border-blue-400/20 pl-3">
                  <p className="text-sm text-blue-300 mb-3">
                    Create a single, specific memory that Omi will remember about you.
                    Great for preferences, facts, or important details.
                  </p>
                </div>
                
                <div>
                  <label htmlFor="memoryContent" className="block text-sm font-medium text-blue-300 mb-2">
                    Memory Content*
                  </label>
                  <textarea
                    id="memoryContent"
                    value={memoryContent}
                    onChange={(e) => setMemoryContent(e.target.value)}
                    placeholder="Enter a specific fact or memory (e.g., 'I prefer window seats when flying')"
                    className="w-full rounded-lg bg-gray-800/80 border border-blue-500/30 px-4 py-3 text-sm focus:ring-blue-500 focus:border-blue-500"
                    rows={4}
                    maxLength={500}
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    {memoryContent.length}/500 characters
                  </p>
                </div>
                
                <div>
                  <label htmlFor="memoryTags" className="block text-sm font-medium text-blue-300 mb-2">
                    Tags (Optional)
                  </label>
                  <input
                    type="text"
                    id="memoryTags"
                    value={memoryTags}
                    onChange={(e) => setMemoryTags(e.target.value)}
                    placeholder="food, preferences, travel (comma-separated)"
                    className="w-full rounded-lg bg-gray-800/80 border border-blue-500/30 px-4 py-3 text-sm focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Add comma-separated tags to help organize your memories
                  </p>
                </div>
                
                {submitStatus && (
                  <div className={`p-3 rounded-lg ${submitStatus.success ? 'bg-green-500/10 border border-green-500/30 text-green-300' : 'bg-red-500/10 border border-red-500/30 text-red-300'}`}>
                    <p className="text-sm">{submitStatus.message}</p>
                  </div>
                )}
                
                <div className="flex gap-3 justify-end pt-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-sm rounded-lg bg-gray-800 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`px-4 py-2 text-sm font-medium rounded-lg ${isSubmitting ? 'bg-blue-700/50 text-blue-300/50 cursor-not-allowed' : 'bg-blue-700 hover:bg-blue-600 text-white'} focus:outline-none focus:ring-2 focus:ring-blue-500`}
                  >
                    {isSubmitting ? 'Creating...' : 'Create Memory'}
                  </button>
                </div>
              </form>
            )}
            
            {/* Conversation Form */}
            {activeTab === 'conversation' && (
              <form onSubmit={handleConversationSubmit} className="space-y-5">
                <div className="border-l-2 border-green-400/20 pl-3">
                  <p className="text-sm text-green-300 mb-3">
                    Create a full conversation that will be processed by Omi.
                    Perfect for meeting notes, discussions, or long-form content.
                  </p>
                </div>
                
                <div>
                  <label htmlFor="conversationTitle" className="block text-sm font-medium text-green-300 mb-2">
                    Title (Optional)
                  </label>
                  <input
                    type="text"
                    id="conversationTitle"
                    value={conversationTitle}
                    onChange={(e) => setConversationTitle(e.target.value)}
                    placeholder="e.g., Meeting Notes, Interview, Discussion"
                    className="w-full rounded-lg bg-gray-800/80 border border-green-500/30 px-4 py-3 text-sm focus:ring-green-500 focus:border-green-500"
                    maxLength={50}
                  />
                </div>
                
                <div>
                  <label htmlFor="conversationContent" className="block text-sm font-medium text-green-300 mb-2">
                    Conversation Content*
                  </label>
                  <textarea
                    id="conversationContent"
                    value={conversationContent}
                    onChange={(e) => setConversationContent(e.target.value)}
                    placeholder="Enter the full conversation text. This will be processed as a complete conversation in Omi."
                    className="w-full rounded-lg bg-gray-800/80 border border-green-500/30 px-4 py-3 text-sm focus:ring-green-500 focus:border-green-500"
                    rows={8}
                    maxLength={2000}
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    {conversationContent.length}/2000 characters
                  </p>
                </div>
                
                {submitStatus && (
                  <div className={`p-3 rounded-lg ${submitStatus.success ? 'bg-green-500/10 border border-green-500/30 text-green-300' : 'bg-red-500/10 border border-red-500/30 text-red-300'}`}>
                    <p className="text-sm">{submitStatus.message}</p>
                  </div>
                )}
                
                <div className="flex gap-3 justify-end pt-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-sm rounded-lg bg-gray-800 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`px-4 py-2 text-sm font-medium rounded-lg ${isSubmitting ? 'bg-green-700/50 text-green-300/50 cursor-not-allowed' : 'bg-green-700 hover:bg-green-600 text-white'} focus:outline-none focus:ring-2 focus:ring-green-500`}
                  >
                    {isSubmitting ? 'Creating...' : 'Create Conversation'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}; 