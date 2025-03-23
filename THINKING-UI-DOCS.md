# Thinking UI Enhancements

This document outlines the improvements made to the UI for handling DeepSeek's `<think>` tags and fixing chat bubble layout issues.

## Overview of Changes

### 1. Handling `<think>` Tags

DeepSeek's model outputs include `<think>...</think>` tags that contain the model's thinking process. These were previously displayed as plain text, creating a "wall of text" that was difficult to read. The changes implement a collapsible UI for this content.

### 2. Chat Bubble Layout Fixes

The chat bubbles had layout issues, with excessive left padding for agent bubbles and squished user bubbles. These have been fixed by adjusting the CSS properties.

## Implementation Details

### LLM Response Formatter

The `LLMResponseFormatter.ts` file has been updated with a new function `formatThinkingContent` that processes `<think>` tags and converts them into collapsible UI elements.

```typescript
const formatThinkingContent = (markdown: string): string => {
  // Check if <think> tags exist in the content
  if (!markdown.includes('<think>')) {
    return markdown;
  }
  
  // Replace <think>...</think> with collapsible UI
  return markdown.replace(
    /<think>([\s\S]*?)<\/think>/g, 
    (_, content) => {
      return `
<div class="thinking-content collapsed">
  <div class="thinking-content-summary" onclick="this.parentElement.classList.toggle('collapsed')">
    DeepSeek's Thinking Process
  </div>
  <div class="thinking-content-detail">
${content.trim()}
  </div>
</div>
      `.trim();
    }
  );
};
```

The `enhanceMarkdown` function now calls `formatThinkingContent` first, ensuring that `<think>` tags are processed before other formatting enhancements.

### CSS Styles for Thinking Content

New CSS classes have been added to `Bubble.css` to style the collapsible thinking content:

- `.thinking-content`: The container for the thinking content
- `.thinking-content-summary`: The clickable header that toggles the visibility of the thinking content
- `.thinking-content-detail`: The container for the actual thinking content
- `.thinking-content.collapsed`: Used to hide/show the thinking content

### Chat Bubble Layout Fixes

The CSS for chat bubbles has been improved:

- Adjusted maximum widths for better responsiveness on different screen sizes
- Fixed padding and margins to ensure consistent layout
- Added proper alignment for user and assistant messages
- Fixed overflow issues for long messages

## How to Test the Changes

1. Run the test-thinking-ui.sh script to open the test page:
   ```
   ./test-thinking-ui.sh
   ```

2. The test page includes several examples of the thinking content UI:
   - Simple thinking content (collapsed by default)
   - Complex thinking content with code (collapsed by default)
   - Thinking content expanded by default
   - A user message (no thinking content)

3. Click on the "DeepSeek's Thinking Process" header to toggle the visibility of the thinking content.

## Future Improvements

Potential future enhancements could include:

1. Adding animation for the collapse/expand transition
2. Persisting user preference for showing/hiding thinking content
3. Adding a global toggle to show/hide all thinking content at once
4. Adding syntax highlighting for code within thinking content 