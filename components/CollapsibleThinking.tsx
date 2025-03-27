'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import './CollapsibleThinking.css';

interface CollapsibleThinkingProps {
  content: string;
  isStreaming?: boolean;
  className?: string;
  defaultExpanded?: boolean;
}

export const CollapsibleThinking: React.FC<CollapsibleThinkingProps> = ({ 
  content,
  isStreaming = false,
  className = '',
  defaultExpanded = false
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const contentRef = useRef<HTMLDivElement>(null);
  
  // Memoize content processing to avoid unnecessary re-renders
  const processedContent = useMemo(() => {
    let cleanedContent = content;
    
    // Clean up any remaining HTML tags from the thinking content
    if (cleanedContent.includes('<') && cleanedContent.includes('>')) {
      // First try to extract content from specific containers
      const detailsMatch = cleanedContent.match(/<div class="thinking-details">([\s\S]*?)<\/div>/);
      if (detailsMatch && detailsMatch[1]) {
        cleanedContent = detailsMatch[1].trim();
      } else {
        // Handle details/summary tags
        cleanedContent = cleanedContent
          .replace(/<summary>[\s\S]*?<\/summary>/g, '')
          .replace(/<\/?details>/g, '')
          .trim();
      }
      
      // Convert basic HTML to readable text with modern sanitization
      cleanedContent = cleanedContent
        .replace(/<p>/g, '')
        .replace(/<\/p>/g, '\n\n')
        .replace(/<br\s*\/?>/g, '\n')
        .replace(/<li>/g, '• ')
        .replace(/<\/li>/g, '\n')
        .replace(/<\/?ul>/g, '')
        .replace(/<\/?ol>/g, '')
        .replace(/<h[1-6]>/g, '**')
        .replace(/<\/h[1-6]>/g, '**\n\n')
        .replace(/<strong>|<b>/g, '**')
        .replace(/<\/strong>|<\/b>/g, '**')
        .replace(/<em>|<i>/g, '*')
        .replace(/<\/em>|<\/i>/g, '*')
        .replace(/<\/?div[^>]*>/g, '')
        .replace(/<\/?span[^>]*>/g, '')
        .replace(/<think>/g, '')
        .replace(/<\/think>/g, '');
    }
    
    // Ensure double newlines for paragraph breaks
    cleanedContent = cleanedContent.replace(/\n\s*\n/g, '\n\n');
    
    // Convert newlines to <br/> tags for HTML display
    cleanedContent = cleanedContent.replace(/\n/g, '<br/>');
    
    // Handle code blocks properly
    cleanedContent = cleanedContent.replace(
      /```([a-z]*)\n([\s\S]*?)```/g, 
      (_, lang, code) => `<pre><code class="language-${lang || 'text'}">${code}</code></pre>`
    );
    
    // Handle inline code
    cleanedContent = cleanedContent.replace(
      /`([^`]+)`/g, 
      (_, code) => `<code>${code}</code>`
    );
    
    // Add streaming cursor indicator for streaming content
    if (isStreaming) {
      cleanedContent += '<span class="thinking-cursor"></span>';
    }
    
    return cleanedContent;
  }, [content, isStreaming]);
  
  // Auto-expand when streaming starts
  useEffect(() => {
    if (isStreaming && !isExpanded) {
      setIsExpanded(true);
    }
  }, [isStreaming, isExpanded]);
  
  // Handle the toggle of the collapsible content
  const toggleCollapsible = () => {
    setIsExpanded(!isExpanded);
  };
  
  return (
    <div className={`collapsible-thinking-wrapper ${className}`}>
      <div className="collapsible-thinking-container">
        <button 
          className={`collapsible-thinking-trigger ${isStreaming ? 'streaming' : ''}`}
          onClick={toggleCollapsible}
          aria-expanded={isExpanded}
        >
          <span className="thinking-icon">🧠</span>
          {isStreaming ? 'Thinking in progress...' : 'View reasoning process'}
          <span className="thinking-expand-icon">{isExpanded ? '−' : '+'}</span>
        </button>
        
        <AnimatePresence>
          {isExpanded && (
            <motion.div
              className="collapsible-thinking-content"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3 }}
              ref={contentRef}
            >
              <div 
                className={`thinking-content-inner ${isStreaming ? 'streaming' : ''}`}
                dangerouslySetInnerHTML={{ __html: processedContent }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}; 