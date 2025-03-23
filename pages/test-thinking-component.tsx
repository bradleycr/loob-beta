import React, { useState } from 'react';
import { CollapsibleThinking } from '../components/CollapsibleThinking';
import useConfiguration from '../app/hooks/useConfiguration';
import '../components/CollapsibleThinking.css';
import '../components/Bubble.css';

const ThinkingComponentTest = () => {
  const { showThinking, setConfiguration } = useConfiguration();
  const [isToggled, setIsToggled] = useState(showThinking);

  // Sample thinking content with markdown
  const sampleContent = `
This is a complex reasoning process:

1. First, we need to analyze the problem domain
2. Then, we'll consider potential solutions
3. Finally, we'll evaluate and choose the best approach

\`\`\`typescript
// Example code
function calculateComplexity(n: number): number {
  return n * Math.log(n);
}
\`\`\`

Let's consider the tradeoffs:
- Time complexity: O(n log n)
- Space complexity: O(1)
- Readability: Moderate

**Conclusion**: This approach is optimal for our scenario.
  `.trim().replace(/\n/g, '<br/>');

  // Toggle function to update the showThinking setting
  const toggleThinking = () => {
    const newValue = !isToggled;
    setIsToggled(newValue);
    setConfiguration(true, 'groq-mixtral-8x7b', 'cosine', newValue);
  };

  return (
    <div className="container mx-auto p-4">
      <h1 className="text-2xl font-bold mb-6">CollapsibleThinking Component Test</h1>
      
      <div className="mb-8 p-4 border rounded-lg">
        <h2 className="text-xl font-semibold mb-4">Settings</h2>
        <div className="flex items-center">
          <span className="mr-2">Show Thinking Content:</span>
          <div className="thinking-toggle">
            <label>
              <input
                type="checkbox"
                checked={isToggled}
                onChange={toggleThinking}
              />
              <span className="thinking-toggle-slider"></span>
            </label>
          </div>
          <span className="ml-2">{isToggled ? 'Enabled' : 'Disabled'}</span>
        </div>
        <p className="mt-4 text-sm text-gray-600">
          Current showThinking value from useConfiguration: <strong>{showThinking ? 'true' : 'false'}</strong>
        </p>
      </div>
      
      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Component Test</h2>
        <div className="border rounded-lg p-4 bg-white">
          <p className="mb-4">This is the main content of a response.</p>
          
          <CollapsibleThinking content={sampleContent} />
          
          <p className="mt-4">This is the conclusion after the thinking section.</p>
        </div>
      </div>
      
      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Raw Content</h2>
        <pre className="bg-gray-100 p-3 rounded overflow-auto text-xs max-h-40">
          {sampleContent}
        </pre>
      </div>
    </div>
  );
};

export default ThinkingComponentTest; 