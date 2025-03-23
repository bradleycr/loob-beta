import React, { useState, useEffect } from 'react';
import { Bubble } from '../components/Bubble';
import { enhanceMarkdown } from '../lib/LLMResponseFormatter';
import Collapsible from 'react-collapsible';
import useConfiguration from '../app/hooks/useConfiguration';

export const TestDeepSeekThinking = () => {
  const { showThinking, setConfiguration, llm } = useConfiguration();
  const [testCases] = useState([
    {
      id: 'simple',
      name: 'Simple thinking',
      content: 'Here is my answer.\n\n<think>\nThis is my reasoning process.\nIt has multiple lines.\nAnd explains my thinking.\n</think>\n\nAnd here is my conclusion.'
    },
    {
      id: 'complex',
      name: 'Complex with markdown',
      content: 'Let me answer your question.\n\n<think>\n## Analysis\n1. First I need to consider X\n2. Then I need to evaluate Y\n3. Finally I can determine Z\n\n```typescript\nconst result = x + y * z;\n```\n</think>\n\nBased on my analysis, the answer is 42.'
    },
    {
      id: 'multiple',
      name: 'Multiple think sections',
      content: 'Let\'s break this down.\n\n<think>\nFirst part of my reasoning...\n</think>\n\nHere\'s an intermediate conclusion.\n\n<think>\nSecond part of my reasoning...\n</think>\n\nAnd my final answer is this.'
    },
    {
      id: 'raw',
      name: 'Raw formatter output',
      content: enhanceMarkdown('Here is my answer.\n\n<think>\nThis is my reasoning process.\nIt has multiple lines.\nAnd explains my thinking.\n</think>\n\nAnd here is my conclusion.')
    },
    {
      id: 'stream',
      name: 'Simulated stream output (details/summary)',
      content: `Here is my answer.

<div class="thinking-content">
  <details>
    <summary>View reasoning process</summary>
    <div class="thinking-details">This is my reasoning process.
It has multiple lines.
And explains my thinking.</div>
  </details>
</div>

And here is my conclusion.`
    },
    {
      id: 'direct-html',
      name: 'Direct HTML rendering test',
      content: `Here's a test with direct HTML rendering.

<div class="thinking-content">
  <details>
    <summary>View reasoning process</summary>
    <div class="thinking-details">
      <p>This tests if HTML is properly parsed by the Bubble component.</p>
      <ul>
        <li>Testing HTML list item 1</li>
        <li>Testing HTML list item 2</li>
      </ul>
      <p>This should be nicely formatted if the HTML is being properly rendered.</p>
    </div>
  </details>
</div>

After the thinking content.`
    }
  ]);

  // Initialize with DeepSeek model on load
  useEffect(() => {
    // Set DeepSeek as the selected model
    const deepSeekModel = 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free';
    
    if (llm !== deepSeekModel) {
      console.log('Setting model to DeepSeek for testing');
      setConfiguration(true, deepSeekModel, 'cosine', showThinking);
      
      // Also update localStorage directly for debugging
      localStorage.setItem('llm', deepSeekModel);
    }
  }, [llm, setConfiguration, showThinking]);

  return (
    <div className="container mx-auto p-4">
      <h1 className="text-2xl font-bold mb-6">DeepSeek Thinking Tag Tests</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {testCases.map((test) => (
          <div key={test.id} className="border rounded-lg p-4">
            <h2 className="text-xl font-semibold mb-3">{test.name}</h2>
            
            <div className="mb-4">
              <h3 className="text-md font-medium mb-2">Raw Content:</h3>
              <pre className="bg-gray-100 p-3 rounded overflow-auto text-xs max-h-40">
                {test.content}
              </pre>
            </div>
            
            <div className="mb-4">
              <h3 className="text-md font-medium mb-2">Rendered with Bubble:</h3>
              <div className="border border-gray-300 rounded-lg p-2">
                <Bubble
                  content={{
                    role: 'assistant', // Ensure role is always provided
                    content: test.content,
                    createdAt: new Date().toISOString(),
                  }}
                  icon="🤖"
                />
              </div>
            </div>
            
            <div>
              <h3 className="text-md font-medium mb-2">Enhanced Markdown:</h3>
              <pre className="bg-gray-100 p-3 rounded overflow-auto text-xs max-h-40">
                {enhanceMarkdown(test.content)}
              </pre>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// Define getStaticProps to ensure proper SSR handling
export async function getStaticProps() {
  return {
    props: {}, // will be passed to the page component as props
  };
}

export default TestDeepSeekThinking; 