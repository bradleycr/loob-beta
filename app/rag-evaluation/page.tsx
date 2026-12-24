'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';

interface EvaluationResult {
  name: string;
  similarity: number;
  relevanceScore: number;
  matchedTerms: string[];
  location: string;
  description: string;
}

interface EvaluationMetrics {
  totalVectorResults: number;
  totalKeywordResults: number;
  overlappingResults: number;
  vectorSearchTime: number;
  meanSimilarity: number;
  queryTermCount: number;
  topResultsMatchQueryTerms: boolean;
}

interface EvaluationResponse {
  query: string;
  metrics: EvaluationMetrics;
  results: EvaluationResult[];
  keywordResultsCount: number;
  overlappingResults: number;
}

export default function RAGEvaluation() {
  const [query, setQuery] = useState('');
  const [collection, setCollection] = useState('usersandloobricates');
  const [filter, setFilter] = useState(JSON.stringify({ dataType: "camp" }));
  const [limit, setLimit] = useState(10);
  const [isLoading, setIsLoading] = useState(false);
  const [evaluationResult, setEvaluationResult] = useState<EvaluationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    
    try {
      // Parse the filter JSON
      const parsedFilter = JSON.parse(filter);
      
      const response = await fetch('/api/rag-evaluation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query,
          collection,
          filter: parsedFilter,
          limit: parseInt(limit.toString()),
        }),
      });
      
      if (!response.ok) {
        throw new Error(`Error: ${response.status} - ${response.statusText}`);
      }
      
      const result = await response.json();
      setEvaluationResult(result);
    } catch (error) {
      console.error('Error evaluating RAG query:', error);
      setError(error instanceof Error ? error.message : 'Unknown error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-6">RAG Evaluation Tool</h1>
      <p className="text-gray-400 mb-6">
        Use this tool to test and evaluate your RAG (Retrieval Augmented Generation) implementation.
        Enter a query to see what documents would be retrieved and analyze the quality of results.
      </p>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 bg-[#26201a] p-6 rounded-lg">
          <form onSubmit={handleSubmit}>
            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">Test Query</label>
              <textarea
                className="w-full p-3 bg-[#36302a] rounded-lg text-white"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                rows={3}
                placeholder="Enter a query to test..."
                required
              />
            </div>
            
            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">Collection</label>
              <input
                type="text"
                className="w-full p-3 bg-[#36302a] rounded-lg text-white"
                value={collection}
                onChange={(e) => setCollection(e.target.value)}
                placeholder="Collection name"
              />
            </div>
            
            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">Filter (JSON)</label>
              <textarea
                className="w-full p-3 bg-[#36302a] rounded-lg text-white"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                rows={2}
                placeholder='{"dataType": "camp"}'
              />
            </div>
            
            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">Result Limit</label>
              <input
                type="number"
                className="w-full p-3 bg-[#36302a] rounded-lg text-white"
                value={limit}
                onChange={(e) => setLimit(parseInt(e.target.value) || 10)}
                min={1}
                max={50}
              />
            </div>
            
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 p-3 rounded-lg text-white font-medium"
              disabled={isLoading}
            >
              {isLoading ? 'Evaluating...' : 'Evaluate RAG Query'}
            </button>
          </form>
        </div>
        
        <div className="lg:col-span-2">
          {error && (
            <div className="bg-red-900/50 border border-red-500 p-4 rounded-lg mb-4">
              <h3 className="font-medium text-red-400">Error</h3>
              <p>{error}</p>
            </div>
          )}
          
          {isLoading && (
            <div className="bg-[#26201a] p-6 rounded-lg">
              <p className="text-center text-gray-400">Evaluating query...</p>
            </div>
          )}
          
          {!isLoading && evaluationResult && (
            <div className="space-y-6">
              <div className="bg-[#26201a] p-6 rounded-lg">
                <h2 className="text-xl font-bold mb-4">Evaluation Metrics</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-[#36302a] p-4 rounded-lg">
                    <h3 className="text-sm font-medium text-gray-400">Vector Results</h3>
                    <p className="text-2xl font-bold">{evaluationResult.metrics.totalVectorResults}</p>
                  </div>
                  <div className="bg-[#36302a] p-4 rounded-lg">
                    <h3 className="text-sm font-medium text-gray-400">Keyword Results</h3>
                    <p className="text-2xl font-bold">{evaluationResult.metrics.totalKeywordResults}</p>
                  </div>
                  <div className="bg-[#36302a] p-4 rounded-lg">
                    <h3 className="text-sm font-medium text-gray-400">Overlap</h3>
                    <p className="text-2xl font-bold">{evaluationResult.metrics.overlappingResults}</p>
                  </div>
                  <div className="bg-[#36302a] p-4 rounded-lg">
                    <h3 className="text-sm font-medium text-gray-400">Search Time</h3>
                    <p className="text-2xl font-bold">{evaluationResult.metrics.vectorSearchTime}ms</p>
                  </div>
                  <div className="bg-[#36302a] p-4 rounded-lg">
                    <h3 className="text-sm font-medium text-gray-400">Mean Similarity</h3>
                    <p className="text-2xl font-bold">{evaluationResult.metrics.meanSimilarity}</p>
                  </div>
                  <div className="bg-[#36302a] p-4 rounded-lg">
                    <h3 className="text-sm font-medium text-gray-400">Top Results Match Query</h3>
                    <p className="text-2xl font-bold">
                      {evaluationResult.metrics.topResultsMatchQueryTerms ? '✅' : '❌'}
                    </p>
                  </div>
                </div>
              </div>
              
              <div className="bg-[#26201a] p-6 rounded-lg">
                <h2 className="text-xl font-bold mb-4">Retrieved Documents</h2>
                <div className="space-y-4">
                  {evaluationResult.results.map((result, index) => (
                    <div key={index} className="bg-[#36302a] p-4 rounded-lg">
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="font-bold text-lg">{result.name}</h3>
                        <div className="flex space-x-2 text-sm">
                          <span className="bg-blue-900/50 text-blue-400 px-2 py-1 rounded">
                            Similarity: {result.similarity}
                          </span>
                          <span className="bg-green-900/50 text-green-400 px-2 py-1 rounded">
                            Relevance: {result.relevanceScore}
                          </span>
                        </div>
                      </div>
                      <p className="text-gray-300 text-sm mb-2">
                        <span className="font-medium">Location:</span> {result.location}
                      </p>
                      <p className="text-gray-400 text-sm mb-3">{result.description}</p>
                      
                      {result.matchedTerms.length > 0 && (
                        <div>
                          <h4 className="text-xs font-medium text-gray-400 mb-1">Matched Terms:</h4>
                          <div className="flex flex-wrap gap-1">
                            {result.matchedTerms.map((term, termIndex) => (
                              <span 
                                key={termIndex} 
                                className="text-xs bg-purple-900/40 text-purple-300 px-2 py-0.5 rounded"
                              >
                                {term}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  
                  {evaluationResult.results.length === 0 && (
                    <p className="text-gray-400 text-center py-4">No results found</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
} 