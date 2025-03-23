import React, { useEffect, useState } from 'react';
import useConfiguration from '../app/hooks/useConfiguration';
import { useChat } from "ai/react";

const TestDeepSeek = () => {
  const { llm, setConfiguration, showThinking } = useConfiguration();
  const [message, setMessage] = useState('');
  const [isLoaded, setIsLoaded] = useState(false);
  
  // Define the DeepSeek model ID exactly as it should be used with Together.ai
  const DEEPSEEK_MODEL_ID = 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free';
  
  // On component mount, set the DeepSeek model
  useEffect(() => {
    const initializeDeepSeek = () => {
      console.log('Setting up DeepSeek model');
      
      // Set it in localStorage
      localStorage.setItem('llm', DEEPSEEK_MODEL_ID);
      localStorage.setItem('showThinking', 'true');
      
      // Set it using the configuration hook
      setConfiguration(true, DEEPSEEK_MODEL_ID, 'cosine', true);
      
      // Dispatch storage event to ensure all components are updated
      window.dispatchEvent(new Event('storage'));
      
      setIsLoaded(true);
    };
    
    initializeDeepSeek();
  }, [setConfiguration]);
  
  // Chat setup with explicit model parameter
  const { messages, input, handleInputChange, handleSubmit, isLoading } = useChat({
    body: {
      llm: DEEPSEEK_MODEL_ID
    }
  });
  
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim() === '') return;
    
    console.log('Sending message with model:', llm);
    
    const form = e.target as HTMLFormElement;
    const formData = new FormData(form);
    const formDataObj = Object.fromEntries(formData.entries());
    
    handleSubmit(e);
    setMessage('');
  };
  
  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">DeepSeek Model Test</h1>
      
      <div className="mb-8 p-4 border border-gray-300 rounded-lg">
        <h2 className="text-xl font-bold mb-4">Current Settings</h2>
        
        <div className="bg-gray-100 p-3 rounded-md">
          <p><strong>Current LLM:</strong> {llm}</p>
          <p><strong>Show Thinking:</strong> {showThinking ? 'Enabled' : 'Disabled'}</p>
          <p><strong>localStorage LLM:</strong> {typeof window !== 'undefined' ? localStorage.getItem('llm') : 'N/A'}</p>
          <p><strong>Status:</strong> {isLoaded ? 'DeepSeek Model Initialized' : 'Initializing...'}</p>
        </div>
        
        <div className="flex gap-2 mt-4">
          <button 
            onClick={() => {
              localStorage.setItem('llm', DEEPSEEK_MODEL_ID);
              setConfiguration(true, DEEPSEEK_MODEL_ID, 'cosine', true);
              window.dispatchEvent(new Event('storage'));
            }}
            className="px-4 py-2 bg-blue-500 text-white rounded"
          >
            Reinitialize DeepSeek
          </button>
          
          <button 
            onClick={() => {
              localStorage.setItem('showThinking', showThinking ? 'false' : 'true');
              setConfiguration(true, llm, 'cosine', !showThinking);
              window.dispatchEvent(new Event('storage'));
            }}
            className="px-4 py-2 bg-green-500 text-white rounded"
          >
            Toggle Thinking: {showThinking ? 'Off' : 'On'}
          </button>
        </div>
      </div>
      
      <div className="border rounded-lg shadow-lg bg-white">
        <div className="p-4 border-b">
          <h2 className="text-xl font-semibold">DeepSeek Chat Test</h2>
          <p className="text-sm text-gray-500">
            This chat will directly use the DeepSeek model. Try to ask a complex question to see the thinking tags in action.
          </p>
        </div>
        
        <div className="h-96 overflow-y-auto p-4 bg-gray-50">
          {messages.map(m => (
            <div 
              key={m.id} 
              className={`mb-4 p-3 rounded-lg max-w-[80%] ${
                m.role === 'user' 
                  ? 'bg-blue-100 ml-auto' 
                  : 'bg-white border border-gray-200'
              }`}
            >
              {m.role === 'assistant' ? (
                <div dangerouslySetInnerHTML={{ __html: m.content }} />
              ) : (
                <div>{m.content}</div>
              )}
            </div>
          ))}
          {isLoading && (
            <div className="flex items-center text-gray-500 mb-4">
              <div className="w-3 h-3 bg-gray-400 rounded-full mr-1 animate-bounce"></div>
              <div className="w-3 h-3 bg-gray-400 rounded-full mr-1 animate-bounce" style={{ animationDelay: '0.2s' }}></div>
              <div className="w-3 h-3 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
            </div>
          )}
        </div>
        
        <form onSubmit={handleSendMessage} className="p-4 border-t">
          <div className="flex gap-2">
            <input
              className="flex-1 px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400"
              value={input}
              onChange={handleInputChange}
              placeholder="Ask a complex question to test DeepSeek's thinking..."
              disabled={isLoading}
            />
            <button
              type="submit"
              className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-gray-400"
              disabled={isLoading || !input.trim()}
            >
              Send
            </button>
          </div>
        </form>
      </div>
      
      <div className="mt-8 p-4 bg-gray-100 rounded-lg">
        <h2 className="text-xl font-bold mb-2">Testing Instructions</h2>
        <p className="mb-4">
          1. Check the Current Settings section to ensure DeepSeek is selected.
          <br />
          2. Type a complex question in the chat box that would require reasoning.
          <br />
          3. Look for &lt;think&gt; tags in the response, which should be rendered as collapsible sections.
          <br />
          4. Try toggling the "Show Thinking" setting to see how it affects the display.
        </p>
        <p>
          <strong>Sample questions to try:</strong>
          <br />
          - Explain quantum entanglement and its implications for quantum computing.
          <br />
          - What are the ethical considerations of AI development in healthcare?
          <br />
          - How would you solve this problem: You have 12 balls, all identical except for one that is either heavier or lighter. Using a balance scale, how can you identify the odd ball and determine whether it's heavier or lighter in just 3 weighings?
        </p>
      </div>
    </div>
  );
};

export default TestDeepSeek; 