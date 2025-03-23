import React, { useState, useEffect } from 'react';
import useConfiguration from '../app/hooks/useConfiguration';

const TestModels = () => {
  const { llm, setConfiguration } = useConfiguration();
  const [modelTestResults, setModelTestResults] = useState<any[]>([]);
  const [testInProgress, setTestInProgress] = useState(false);
  const [manualModel, setManualModel] = useState('');

  // Define the models we want to test
  const models = [
    { name: 'GPT-3.5 Turbo', id: 'gpt-3.5-turbo' },
    { name: 'DeepSeek R1 Distill Llama 70B', id: 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free' },
    { name: 'Mixtral 8x7B (Groq)', id: 'groq-mixtral-8x7b' }
  ];

  const setModel = (modelId: string) => {
    console.log('Setting model to:', modelId);
    localStorage.setItem('llm', modelId);
    setConfiguration(true, modelId, 'cosine', true);
    window.dispatchEvent(new Event('storage'));
  };

  const testModel = async (modelId: string) => {
    try {
      setTestInProgress(true);
      
      // First set the model
      setModel(modelId);
      
      // Then make a test request
      const result = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: [{ role: 'user', content: 'Say hello and tell me which model you are in one sentence.' }],
          llm: modelId,
        }),
      });
      
      // Note: we won't be able to get the full streamed response this way,
      // but we can see in the console if the correct model was selected
      
      setModelTestResults(prev => [
        ...prev,
        {
          model: modelId,
          status: result.ok ? 'Request sent successfully' : 'Request failed',
          timestamp: new Date().toISOString()
        }
      ]);
      
    } catch (error) {
      console.error('Error testing model:', error);
      setModelTestResults(prev => [
        ...prev,
        {
          model: modelId,
          status: 'Error: ' + (error as Error).message,
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setTestInProgress(false);
    }
  };

  const handleManualModelChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setManualModel(e.target.value);
  };

  const handleManualModelSet = () => {
    if (manualModel.trim()) {
      setModel(manualModel.trim());
    }
  };

  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">Model Testing Utility</h1>
      
      <div className="mb-8 p-4 border border-gray-300 rounded-lg">
        <h2 className="text-xl font-bold mb-4">Current Model</h2>
        <div className="bg-gray-100 p-3 rounded-md mb-4">
          <p><strong>Active Model:</strong> {llm}</p>
          <p><strong>localStorage Model:</strong> {typeof window !== 'undefined' ? localStorage.getItem('llm') : 'N/A'}</p>
        </div>
        
        <h3 className="text-lg font-semibold mb-2">Set Model Manually</h3>
        <div className="flex items-center gap-2 mb-4">
          <input
            type="text"
            value={manualModel}
            onChange={handleManualModelChange}
            placeholder="Enter model ID"
            className="border p-2 rounded flex-grow"
          />
          <button
            onClick={handleManualModelSet}
            className="px-4 py-2 bg-blue-500 text-white rounded"
          >
            Set Model
          </button>
        </div>
      </div>
      
      <div className="mb-8">
        <h2 className="text-xl font-bold mb-4">Test Models</h2>
        <div className="space-y-4">
          {models.map((model) => (
            <div key={model.id} className="border p-4 rounded-lg">
              <h3 className="text-lg font-semibold">{model.name}</h3>
              <p className="text-sm text-gray-500 mb-2">{model.id}</p>
              <div className="flex gap-2">
                <button
                  onClick={() => setModel(model.id)}
                  className="px-4 py-2 bg-green-500 text-white rounded"
                  disabled={testInProgress}
                >
                  Set as Current Model
                </button>
                <button
                  onClick={() => testModel(model.id)}
                  className="px-4 py-2 bg-purple-500 text-white rounded"
                  disabled={testInProgress}
                >
                  Test Model
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      
      <div>
        <h2 className="text-xl font-bold mb-4">Test Results</h2>
        {modelTestResults.length === 0 ? (
          <p>No tests run yet.</p>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <table className="min-w-full">
              <thead className="bg-gray-100">
                <tr>
                  <th className="px-4 py-2 text-left">Timestamp</th>
                  <th className="px-4 py-2 text-left">Model</th>
                  <th className="px-4 py-2 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {modelTestResults.map((result, index) => (
                  <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="px-4 py-2">{new Date(result.timestamp).toLocaleTimeString()}</td>
                    <td className="px-4 py-2 font-mono text-sm">{result.model}</td>
                    <td className="px-4 py-2">{result.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      
      <div className="mt-8 p-4 bg-gray-100 rounded-lg">
        <h2 className="text-xl font-bold mb-2">Instructions</h2>
        <p className="mb-4">
          1. Use the buttons above to set a model or test it.
          <br />
          2. Check the browser console to see detailed logs about the model selection process.
          <br />
          3. When testing, the API call is made but we don't show the response here - check the Network tab
          and console for details.
        </p>
        <p>
          <strong>Note:</strong> To properly test streaming responses, use the chat interface after setting the model here.
        </p>
      </div>
    </div>
  );
};

export default TestModels; 