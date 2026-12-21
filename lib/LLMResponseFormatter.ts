/**
 * LLMResponseFormatter — companion-agnostic formatting for chat replies.
 * Turns reasoning tags, numbered lists, callouts and casual emphasis into clean UI markup.
 *
 * @module LLMResponseFormatter
 */

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/**
 * Process raw LLM text to enhance formatting
 */
export const enhanceMarkdown = (text: string): string => {
  if (!text || text.trim() === '') return text;

  let enhancedText = text;

  // DeepSeek-style reasoning tags become a collapsible <details> block.
  enhancedText = formatThinkingContent(enhancedText);

  // Format general numbered lists (at least two adjacent items).
  enhancedText = formatNumberedLists(enhancedText);

  // Format callouts and special sections.
  enhancedText = formatCallouts(enhancedText);

  // Convert ascii stars/asterisks to proper emphasis markup.
  enhancedText = convertAsciiEmphasis(enhancedText);

  // Tidy spacing for readability.
  enhancedText = improveSpacing(enhancedText);

  return enhancedText;
};

/**
 * Format reasoning content in  thinking tags as a collapsible block.
 */
const formatThinkingContent = (text: string): string => {
  if (!text.includes(' thinking')) {
    return text;
  }

  const hasOpeningTag = text.includes(' thinking');
  const hasClosingTag = text.includes('</think>');
  const isStreamingThinking = hasOpeningTag && !hasClosingTag;

  if (isStreamingThinking) {
    const parts = text.split(' thinking');
    if (parts.length > 1) {
      const thinkingContent = parts[1].trim();
      if (thinkingContent) {
        return [
          '<div class="thinking-content" data-thinking="true">',
          '  <details>',
          '    <summary>View reasoning process</summary>',
          '    <div class="thinking-details">',
          ` thinking${escapeHtml(thinkingContent).replace(/\n/g, '<br/>')}`,
          '    </div>',
          '  </details>',
          '</div>',
        ]
          .join('\n')
          .trim();
      }
    }
    return text;
  }

  return text.replace(/ thinking([\s\S]*?)<\/think>/g, (_, content) => {
    const formattedContent = escapeHtml(content.trim())
      .replace(/\n/g, '<br/>')
      .replace(/```([^`]+)```/g, '<pre><code>$1</code></pre>');

    return [
      '<div class="thinking-content" data-thinking="true">',
      '  <details>',
      '    <summary>View reasoning process</summary>',
      '    <div class="thinking-details">',
      formattedContent,
      '    </div>',
      '  </details>',
      '</div>',
    ]
      .join('\n')
      .trim();
  });
};

/**
 * Format regular numbered lists with better spacing and styling.
 */
const formatNumberedLists = (text: string): string => {
  if (text.includes('<ol>')) return text;

  const listRegex = /^\s*(\d+)\.\s+(?!\*\*)(?!\*)([^:\n]+)$/gm;
  const listMatches = text.match(listRegex);
  if (!listMatches || listMatches.length < 2) return text;

  let inList = false;
  let listContent = '';
  const lines = text.split('\n');
  const processedLines: string[] = [];

  for (const line of lines) {
    const listMatch = line.match(/^\s*(\d+)\.\s+(?!\*\*)(?!\*)([^:\n]+)$/);
    if (listMatch) {
      if (!inList) {
        inList = true;
        listContent = `<ol start="${listMatch[1]}">\n`;
      }
      listContent += `  <li>${listMatch[2]}</li>\n`;
    } else if (inList) {
      inList = false;
      listContent += '</ol>';
      processedLines.push(listContent);
      processedLines.push(line);
    } else {
      processedLines.push(line);
    }
  }

  if (inList) {
    listContent += '</ol>';
    processedLines.push(listContent);
  }

  return processedLines.join('\n');
};

/**
 * Format blocks that look like tips, notes, warnings.
 */
const formatCallouts = (text: string): string => {
  const calloutRegex = /(?:^|\n)(?:\> |> \s*)((?:NOTE|TIP|WARNING|IMPORTANT|INFO):)\s*([^\n]+)/gi;
  return text.replace(calloutRegex, (_match, type, content) => {
    const calloutType = type.replace(':', '').toLowerCase();
    return `\n> <div class="callout ${calloutType}">\n> <strong>${type}</strong> ${content}\n> </div>\n`;
  });
};

/**
 * Convert ascii-style emphasis to HTML emphasis.
 */
const convertAsciiEmphasis = (text: string): string => {
  let processedText = text;

  const doubleAsteriskPattern = /\*\*([^*\n]+?)\*\*/g;
  processedText = processedText.replace(doubleAsteriskPattern, '<strong>$1</strong>');

  const singleAsteriskPattern = /(?<!\*)\*([^*\n]+?)\*(?!\*)/g;
  if (!processedText.includes('<em>')) {
    processedText = processedText.replace(singleAsteriskPattern, '<em>$1</em>');
  }

  const underscoreEmphasis = /_([^_\n]+)_/g;
  if (!processedText.includes('<em class="underscore">')) {
    processedText = processedText.replace(underscoreEmphasis, '<em class="underscore">$1</em>');
  }

  return processedText;
};

/**
 * Normalise spacing around block elements without touching existing HTML too much.
 */
const improveSpacing = (text: string): string => {
  return text
    .replace(/(<h[1-6]>.*?<\/h[1-6]>)(?!\n)/g, '$1\n\n')
    .replace(/(<p>.*?<\/p>)(?!\n)/g, '$1\n\n')
    .replace(/(<\/[ou]l>)(?!\n)/g, '$1\n\n')
    .replace(/(<\/blockquote>)(?!\n)/g, '$1\n\n')
    .replace(/(<hr\s*\/?>)(?!\n)/g, '$1\n\n')
    .replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n{3,}/g, '\n\n');
};

/**
 * Format retry buttons in the response.
 */
const formatRetryButtons = (text: string): string => {
  return text.replace(/<retry-button([^>]*)>(.*?)<\/retry-button>/g, (_match, attrs, content) => {
    const actionMatch = attrs.match(/action=["']([^"']*)["']/);
    const action = actionMatch ? actionMatch[1] : '';
    return `<button class="retry-button" data-action="${action || 'retry'}">${content || 'Try again'}</button>`;
  });
};

export default {
  enhanceMarkdown,
  formatRetryButtons,
  utils: {
    formatNumberedLists,
    formatCallouts,
    convertAsciiEmphasis,
    improveSpacing,
    formatThinkingContent,
  },
};
