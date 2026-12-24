# DeepSeek `<think>` Tag Implementation

This document outlines the implementation of the `<think>` tag handling for DeepSeek models in the loob application.

## Overview

DeepSeek models have a feature where they can use `<think>` tags to show their reasoning process. This implementation ensures that:

1. The content inside `<think>` tags is displayed in a collapsible UI element using React Collapsible
2. The stream parser properly handles these tags even when they span across multiple chunks
3. The UI renders the thinking content in a user-friendly way with more styling control
4. All models, especially DeepSeek, are instructed to use these tags consistently

## Implementation Components

### 1. Stream Parser Enhancement

In `loob-beta/app/api/chat/route.ts`, we've enhanced the `togetherStreamParser` function to:

- Track whether we're inside a `<think>` tag
- Accumulate content between `<think>` and `</think>` tags
- Format the thinking content with HTML using the React Collapsible format
- Handle cases where tags span across multiple chunks
- Detect partial tags that may be split across different chunks (e.g., `<th` in one chunk and `ink>` in the next)

```typescript
// Inside togetherStreamParser function
let buffer = '';
let insideThinkTag = false;
let thinkContent = '';
let searchForPartialTag = false;

// Process thinking content with React Collapsible format
const formattedThinkContent = `
<div class="react-collapsible-wrapper">
  <div class="react-collapsible-trigger">View reasoning process</div>
  <div class="react-collapsible-content">
${thinkContent.trim()}
  </div>
</div>
`.trim();
```

### 2. CSS Styling

In `loob-beta/components/Bubble.css`, we've added styling for the React Collapsible components:

- Customized triggers for expanding/collapsing
- Responsive design for mobile/desktop
- Proper visual cues for the expand/collapse functionality
- Dark mode compatibility
- Better transitions and animations

```css
.thinking-collapsible {
  background-color: rgba(30, 30, 37, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 0.5rem;
  margin: 1rem 0;
  overflow: hidden;
  transition: all 0.3s ease;
}

.thinking-trigger-wrapper {
  padding: 0.75rem 1rem;
  cursor: pointer;
  user-select: none;
  display: flex;
  align-items: center;
  border-radius: 0.5rem;
  transition: background-color 0.2s ease, color 0.2s ease;
  position: relative;
}
```

### 3. React Component Integration

We've updated the Bubble component in `loob-beta/components/Bubble.tsx` to:

- Import and use the React Collapsible package
- Process HTML content to identify and replace collapsible sections with React components
- Support custom triggers and animations for opening/closing
- Handle nested content appropriately

```typescript
// Process and replace collapsible content markers with actual Collapsible components
const processCollapsibleContent = (htmlContent: string): React.ReactNode => {
  // If there are no collapsible sections, return the original content
  if (!htmlContent.includes('react-collapsible-wrapper')) {
    return <div dangerouslySetInnerHTML={{ __html: htmlContent }} />;
  }
  
  // Split the content by the collapsible wrappers
  const parts = htmlContent.split(/<div class="react-collapsible-wrapper">/g);
  const result: React.ReactNode[] = [];
  
  // Add Collapsible components for each section
  // ...
  
  return <>{result}</>;
};
```

### 4. LLMResponseFormatter Update

We've also updated the `formatThinkingContent` function in `loob-beta/lib/LLMResponseFormatter.ts` to:

- Generate HTML structure compatible with React Collapsible
- Use appropriate class names for processing by the Bubble component
- Ensure consistent handling across the application

```typescript
const formatThinkingContent = (text: string): string => {
  if (!text.includes('<think>')) {
    return text;
  }
  
  return text.replace(
    /<think>([\s\S]*?)<\/think>/g, 
    (_, content) => {
      return `
<div class="react-collapsible-wrapper">
  <div class="react-collapsible-trigger">View reasoning process</div>
  <div class="react-collapsible-content">
${content.trim()}
  </div>
</div>
      `.trim();
    }
  );
};
```

### 5. Testing Tools

We've enhanced the testing tools to use React Collapsible:

1. `loob-beta/pages/test-deepseek-thinking.tsx`: A React component that displays various test cases for the UI rendering of thinking content, including a direct test of the React Collapsible component
2. `loob-beta/test-deepseek-stream-parser.js`: A Node.js script that simulates the stream parser's behavior with various test cases, updated to use the React Collapsible format

## Special Considerations for Streaming

A key challenge in implementing this feature was handling split tags across multiple chunks in the streaming API. Our solution now integrates with React Collapsible by:

- Generating HTML structure that can be processed by our `processCollapsibleContent` function
- Ensuring that streaming content correctly builds up the collapsible sections
- Handling partial tags at chunk boundaries

## Usage

When using DeepSeek models, they will:

1. Include their detailed reasoning within `<think>` tags
2. Provide concise answers outside these tags
3. The UI will automatically convert these tags into React Collapsible components
4. Users can expand/collapse these sections with smooth animations

## Advantages Over Previous Implementation

The React Collapsible approach offers several advantages:

1. Better customization of appearance and behavior
2. Smoother animations and transitions
3. More consistent cross-browser behavior
4. Proper integration with React's component model
5. Better mobile responsiveness

## Future Improvements

Potential future enhancements:

1. Add analytics to track how often users expand the thinking sections
2. Incorporate syntax highlighting for code within thinking sections
3. Add user preferences for default expand/collapse state
4. Create a global toggle for all thinking sections on a page
5. Implement keyboard shortcuts for faster navigation

## Troubleshooting

Common issues and solutions:

- If collapsible sections aren't rendering correctly, check the console for React warnings
- For streaming issues, verify that the HTML structure is being properly constructed
- Test with different browsers to ensure consistent behavior
- Use the test page to isolate and debug specific scenarios 