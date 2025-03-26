'use client';

import React, { useState } from 'react';
import { testLLMConfiguration, LLMTestResult } from '../lib/llm-test';

interface Props {
  onClose: () => void;
}

export const LLMTester: React.FC<Props> = ({ onClose }) => {
  const [results, setResults] = useState<LLMTestResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const models = [
    'gpt-3.5-turbo',
    'gpt-4',
    'groq-mixtral-8x7b',
    'groq-llama2-70b',
    'groq-gemma-7b',
    'mistralai/Mixtral-8x7B-Instruct-v0.1',
    'zero-one-ai/Yi-34B-Chat',
    'togethercomputer/llama-2-13b-chat',
    'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free'
  ];

  const runTests = async () => {
    setIsLoading(true);
    setResults([]);
    
    for (const model of models) {
      const result = await testLLMConfiguration(model);
      setResults(prev => [...prev, result]);
    }
    
    setIsLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-gray-900 rounded-lg p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-semibold">LLM Configuration Test</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white"
          >
            ×
          </button>
        </div>

        <button
          onClick={runTests}
          disabled={isLoading}
          className="base-button mb-6 w-full"
        >
          {isLoading ? 'Testing...' : 'Test All Models'}
        </button>

        <div className="space-y-4">
          {results.map((result, index) => (
            <div
              key={index}
              className={`p-4 rounded-lg ${
                result.success ? 'bg-green-900/20' : 'bg-red-900/20'
              }`}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-medium">{result.provider}</h3>
                  <p className="text-sm text-gray-400">{result.model}</p>
                </div>
                <span
                  className={`px-2 py-1 rounded text-sm ${
                    result.success ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'
                  }`}
                >
                  {result.success ? 'Success' : 'Failed'}
                </span>
              </div>
              
              <div className="mt-2 text-sm">
                <p>Response time: {result.responseTime}ms</p>
                {result.error && (
                  <p className="text-red-400 mt-1">Error: {result.error}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}; 