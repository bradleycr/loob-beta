import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import './CollapsibleThinking.css';

interface CollapsibleThinkingProps {
  content: string;
  showFullModal?: boolean;
  isStreaming?: boolean;
}

export const CollapsibleThinking: React.FC<CollapsibleThinkingProps> = ({ 
  content,
  showFullModal = false,
  isStreaming = false
}) => {
  const [isExpanded, setIsExpanded] = useState(isStreaming); // Auto-expand if streaming
  const [isModalOpen, setIsModalOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const [processedContent, setProcessedContent] = useState<string>(content);
  const [isAutoExpanded, setIsAutoExpanded] = useState(isStreaming);
  
  useEffect(() => {
    // Debug the content being received
    console.log('CollapsibleThinking received content:', 
      content?.length > 100 ? content.substring(0, 100) + '...' : content);
    
    // Auto-expand if this is streaming content
    if (isStreaming && !isAutoExpanded) {
      setIsExpanded(true);
      setIsAutoExpanded(true);
    }
    
    // Process the content to clean it up and make it more readable
    let cleanedContent = content;
    
    // Clean up any remaining HTML tags from the thinking content
    if (cleanedContent.includes('<') && cleanedContent.includes('>')) {
      console.log('Cleaning up HTML tags in thinking content');
      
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
      
      // Convert basic HTML to readable text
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
        .replace(/<\/?span[^>]*>/g, '');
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
    
    setProcessedContent(cleanedContent);
  }, [content, isStreaming]);
  
  // Update content when it changes during streaming
  useEffect(() => {
    if (isStreaming) {
      let updatedContent = content;
      
      // Process streaming content
      updatedContent = updatedContent.replace(/\n/g, '<br/>');
      
      // Add blinking cursor
      updatedContent += '<span class="thinking-cursor"></span>';
      
      setProcessedContent(updatedContent);
    }
  }, [content, isStreaming]);
  
  // Handle the toggle of the collapsible content
  const toggleCollapsible = () => {
    setIsExpanded(!isExpanded);
  };
  
  // Open the full modal view
  const openModal = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsModalOpen(true);
    document.body.style.overflow = 'hidden'; // Prevent scrolling when modal is open
  };
  
  // Close the modal
  const closeModal = () => {
    setIsModalOpen(false);
    document.body.style.overflow = ''; // Re-enable scrolling
  };
  
  // Handle escape key press to close modal
  useEffect(() => {
    const handleEscapeKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isModalOpen) {
        closeModal();
      }
    };
    
    document.addEventListener('keydown', handleEscapeKey);
    return () => {
      document.removeEventListener('keydown', handleEscapeKey);
      // Ensure scrolling is re-enabled when component unmounts
      document.body.style.overflow = '';
    };
  }, [isModalOpen]);
  
  return (
    <div className="collapsible-thinking-wrapper">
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
              
              <button 
                className="view-in-modal-button"
                onClick={openModal}
                aria-label="View full reasoning in modal"
              >
                View in full screen
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      
      {/* Modal for full-screen viewing */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            className="thinking-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
          >
            <motion.div
              className="thinking-modal"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="thinking-modal-header">
                <h3>Reasoning Process</h3>
                <button 
                  className="thinking-modal-close" 
                  onClick={closeModal}
                  aria-label="Close modal"
                >
                  ×
                </button>
              </div>
              
              <div className="thinking-modal-content">
                <div dangerouslySetInnerHTML={{ __html: processedContent }} />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}; 