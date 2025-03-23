import React, { useState, useEffect } from 'react';
import { Settings } from '../components/Settings';
import useConfiguration from '../app/hooks/useConfiguration';

const TestSettings = () => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const config = useConfiguration();
  const [savedValues, setSavedValues] = useState({
    llm: '',
    useRag: false,
    similarityMetric: 'cosine',
    showThinking: false
  });

  // Read values from localStorage on mount
  useEffect(() => {
    const loadSettings = () => {
      if (typeof window !== 'undefined') {
        const llm = localStorage.getItem('llm') || 'gpt-3.5-turbo';
        const useRag = localStorage.getItem('useRag') === 'true';
        const similarityMetric = localStorage.getItem('similarityMetric') || 'cosine';
        const showThinking = localStorage.getItem('showThinking') === 'true';
        
        setSavedValues({
          llm,
          useRag,
          similarityMetric,
          showThinking
        });
      }
    };

    loadSettings();
    
    // Set up listener for storage changes
    const handleStorageChange = () => {
      loadSettings();
    };
    
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const handleSettingsChange = (
    useRag: boolean, 
    llm: string, 
    similarityMetric: any, 
    showThinking: boolean
  ) => {
    console.log('Settings updated:', { useRag, llm, similarityMetric, showThinking });
    
    // This will be automatically persisted to localStorage by the useConfiguration hook
    config.setConfiguration(useRag, llm, similarityMetric, showThinking);
    
    // Force reload of saved values
    setSavedValues({
      llm,
      useRag,
      similarityMetric,
      showThinking
    });
  };

  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">Settings Tester</h1>
      
      <div className="mb-8 p-4 border border-gray-300 rounded-lg">
        <h2 className="text-xl font-bold mb-4">Current Configuration</h2>
        
        <div className="mb-4">
          <h3 className="text-lg font-semibold mb-2">From useConfiguration Hook</h3>
          <div className="bg-gray-100 p-3 rounded-md">
            <p><strong>LLM:</strong> {config.llm}</p>
            <p><strong>Use RAG:</strong> {config.useRag ? 'Yes' : 'No'}</p>
            <p><strong>Similarity Metric:</strong> {config.similarityMetric}</p>
            <p><strong>Show Thinking:</strong> {config.showThinking ? 'Yes' : 'No'}</p>
          </div>
        </div>
        
        <div className="mb-4">
          <h3 className="text-lg font-semibold mb-2">From localStorage</h3>
          <div className="bg-gray-100 p-3 rounded-md">
            <p><strong>LLM:</strong> {savedValues.llm}</p>
            <p><strong>Use RAG:</strong> {savedValues.useRag ? 'Yes' : 'No'}</p>
            <p><strong>Similarity Metric:</strong> {savedValues.similarityMetric}</p>
            <p><strong>Show Thinking:</strong> {savedValues.showThinking ? 'Yes' : 'No'}</p>
          </div>
        </div>
        
        <button 
          className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-md"
          onClick={() => setIsSettingsOpen(true)}
        >
          Open Settings
        </button>
      </div>
      
      <div className="mb-8">
        <h2 className="text-xl font-bold mb-4">Manual Testing</h2>
        <div className="space-y-4">
          <button 
            className="px-4 py-2 bg-green-500 text-white rounded-md block w-full"
            onClick={() => {
              localStorage.setItem('showThinking', 'true');
              setSavedValues(prev => ({ ...prev, showThinking: true }));
              // Dispatch storage event to trigger hooks
              window.dispatchEvent(new Event('storage'));
            }}
          >
            Enable Show Thinking
          </button>
          
          <button 
            className="px-4 py-2 bg-red-500 text-white rounded-md block w-full"
            onClick={() => {
              localStorage.setItem('showThinking', 'false');
              setSavedValues(prev => ({ ...prev, showThinking: false }));
              // Dispatch storage event to trigger hooks
              window.dispatchEvent(new Event('storage'));
            }}
          >
            Disable Show Thinking
          </button>
          
          <button 
            className="px-4 py-2 bg-purple-500 text-white rounded-md block w-full"
            onClick={() => {
              localStorage.setItem('llm', 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free');
              setSavedValues(prev => ({ ...prev, llm: 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free' }));
              // Dispatch storage event to trigger hooks
              window.dispatchEvent(new Event('storage'));
            }}
          >
            Set LLM to DeepSeek
          </button>
          
          <button 
            className="px-4 py-2 bg-gray-500 text-white rounded-md block w-full"
            onClick={() => {
              localStorage.setItem('llm', 'gpt-3.5-turbo');
              setSavedValues(prev => ({ ...prev, llm: 'gpt-3.5-turbo' }));
              // Dispatch storage event to trigger hooks
              window.dispatchEvent(new Event('storage'));
            }}
          >
            Set LLM to GPT 3.5
          </button>
        </div>
      </div>
      
      <div className="mb-8">
        <h2 className="text-xl font-bold mb-4">Test Results</h2>
        <p>
          Check the browser console for logs about the settings values.
          After making changes, try opening the Settings modal again to verify
          that the values are correctly synchronized.
        </p>
      </div>

      {isSettingsOpen && (
        <Settings
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          llm={savedValues.llm}
          useRag={savedValues.useRag}
          similarityMetric={savedValues.similarityMetric}
          showThinking={savedValues.showThinking}
          setConfiguration={handleSettingsChange}
        />
      )}
    </div>
  );
};

export default TestSettings; 