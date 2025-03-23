import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import './Bubble.css';
import { SurveyModal } from './SurveyModal';
import { LoobricateProfile } from './LoobricateProfile';
import Link from "next/link";
import {forwardRef, JSXElementConstructor, useMemo, RefObject} from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { LoobricateData } from '../types/loobricate';
import type { Survey } from '../types/survey';
import { VenueProfile as OfferingProfile } from './VenueProfile';
import { CampCard } from './CampCard';
import LLMResponseFormatter from '../lib/LLMResponseFormatter';
import Collapsible from 'react-collapsible';
import { CollapsibleThinking } from './CollapsibleThinking';
import './CollapsibleThinking.css';
import useConfiguration from '../app/hooks/useConfiguration';

interface InteractiveElement {
  type: 'survey' | 'loobricate' | 'link' | 'action' | 'choice';
  text: string;
  action: {
    id?: string;
    title?: string;
    modalType?: string;
    url?: string;
    nextState?: string;
    feedback?: string;
  };
  style?: {
    variant: 'primary' | 'secondary' | 'subtle';
    icon?: string;
    animation?: 'fade' | 'slide' | 'expand';
  };
}

interface StructuredContent {
  text: string;
  interactiveElements?: InteractiveElement[];
  state?: string;
  followUp?: {
    text: string;
    condition: string;
  };
  visualState?: {
    mood: 'calm' | 'excited' | 'focused';
    intensity: number;
    animation?: string;
  };
}

interface BubbleProps {
  content: {
    role: string;
    content: string | React.ReactNode;
    url?: string;
    processing?: boolean;
  };
  icon?: string;
}

const InteractiveChoice: React.FC<{
  element: InteractiveElement;
  onClick: () => void;
  isSelected: boolean;
}> = ({ element, onClick, isSelected }) => {
  const variants = {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -20 },
    hover: { scale: 1.02, transition: { duration: 0.2 } },
    tap: { scale: 0.98 }
  };

  const getVariantStyle = () => {
    switch (element.style?.variant) {
      case 'primary':
        return 'bg-[#ff9494]/20 hover:bg-[#ff9494]/30 text-[#ff9494]';
      case 'secondary':
        return 'bg-[#2a2b36] hover:bg-[#32333e] text-gray-300';
      case 'subtle':
        return 'bg-transparent hover:bg-[#2a2b36] text-gray-400';
      default:
        return 'bg-[#2a2b36] hover:bg-[#32333e] text-gray-300';
    }
  };

  return (
    <motion.button
      className={`choice-button ${getVariantStyle()} rounded-lg px-4 py-2 mb-2 w-full text-left transition-colors ${isSelected ? 'selected' : ''}`}
      variants={variants}
      initial="initial"
      animate="animate"
      exit="exit"
      whileHover="hover"
      whileTap="tap"
      onClick={onClick}
    >
      {element.text}
    </motion.button>
  );
};

export const Bubble: JSXElementConstructor<BubbleProps> = forwardRef(function Bubble({ content, icon }, ref) {
  const { role } = content;
  const isUser = role === "user";
  const [activeModal, setActiveModal] = useState<InteractiveElement | null>(null);
  const [modalData, setModalData] = useState<{
    survey?: Survey;
    loobricate?: LoobricateData;
  }>({});
  const [currentState, setCurrentState] = useState<string>('initial');
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedOffering, setSelectedOffering] = useState<string | null>(null);
  const [offeringData, setOfferingData] = useState<any>(null);
  const [campCards, setCampCards] = useState<any[]>([]);
  
  // Get showThinking setting from useConfiguration hook
  const { showThinking } = useConfiguration();
  console.log('Bubble: Using showThinking value:', showThinking);

  useEffect(() => {
    const fetchModalData = async () => {
      if (!activeModal?.action.id) return;

      try {
        if (activeModal.type === 'survey') {
          const response = await fetch(`/api/surveys/${activeModal.action.id}`);
          if (response.ok) {
            const survey = await response.json();
            setModalData(prev => ({ ...prev, survey }));
          }
        } else if (activeModal.type === 'loobricate') {
          const response = await fetch(`/api/loobricates/${activeModal.action.id}`);
          if (response.ok) {
            const loobricate = await response.json();
            setModalData(prev => ({ ...prev, loobricate }));
          }
        }
      } catch (error) {
        console.error('Error fetching modal data:', error);
      }
    };

    if (activeModal) {
      fetchModalData();
    } else {
      setModalData({});
    }
  }, [activeModal]);

  const handleChoiceClick = (element: InteractiveElement) => {
    setSelectedChoice(element.text);
    
    if (element.action.feedback) {
      setFeedback(element.action.feedback);
    }

    if (element.action.nextState) {
      setCurrentState(element.action.nextState);
    }

    if (element.action.modalType) {
      setActiveModal(element);
    }
  };

  const handleResourceClick = async (resourceId: string) => {
    try {
      // Fetch the full resource data
      const response = await fetch(`/api/offerings/${resourceId}`);
      const data = await response.json();
      setOfferingData(data);
      setSelectedOffering(resourceId);
    } catch (error) {
      console.error('Error fetching offering details:', error);
    }
  };

  // Parse camp card data from message content
  const parseCampCards = (messageContent: string) => {
    try {
      // Check if the message uses our new simple formatting
      if (messageContent.includes("--- ✨") && messageContent.includes("📍") && messageContent.includes("🔥 OFFERINGS:")) {
        // Don't attempt to parse camp cards for the new format
        console.log('Using simplified camp formatting, skipping camp card parsing');
        return [];
      }
      
      // Enhanced regex to better match various camp card formats with both single and double quotes
      const campCardRegex = /<camp-card\s+data=['"]({.*?})['"]>([\s\S]*?)<\/camp-card>/g;
      const matches: any[] = [];
      let match;
      
      // Debug log to help troubleshoot
      console.log('Parsing message for camp cards:', messageContent.length, 'chars');
      
      while ((match = campCardRegex.exec(messageContent)) !== null) {
        try {
          console.log('Found camp card match:', match[1].substring(0, 100) + '...');
          // Try to handle the old format, but don't worry if it fails
          /* Rest of the old parsing logic */
        } catch (e) {
          console.error('Error parsing camp card data:', e);
        }
      }
      
      console.log(`Found ${matches.length} camp cards in message`);
      return matches;
    } catch (e) {
      console.error('Error in parseCampCards:', e);
      return [];
    }
  };

  // Clean message content by removing camp-card tags but preserving thinking content
  const cleanMessageContent = (messageContent: string) => {
    console.log('Cleaning message content, length before:', messageContent.length);
    
    // Aggressively remove all camp card data
    let cleaned = messageContent.replace(/<camp-card\s+data=['"].*?['"]>([\s\S]*?)<\/camp-card>/g, '');
    
    // Aggressively remove all thinking content if showThinking is enabled
    // We'll handle this separately in the render pipeline
    if (showThinking) {
      console.log('showThinking is enabled, completely removing thinking content from main display');
      cleaned = cleaned.replace(/<think>([\s\S]*?)<\/think>/g, '');
      
      // Also clean up any partially rendered thinking tags when streaming
      if (cleaned.includes('<think>') && !cleaned.includes('</think>')) {
        console.log('Removing incomplete thinking tag');
        const parts = cleaned.split('<think>');
        cleaned = parts[0]; // Only keep content before the tag
      }
    }
    
    console.log('Finished cleaning, length after:', cleaned.length);
    return cleaned;
  };

  // Helper function to extract and render thinking content
  const extractThinkingContent = (html: string): (string | JSX.Element)[] => {
    console.log('Extracting thinking content with showThinking:', showThinking);
    
    if (!showThinking) {
      console.log('showThinking is disabled, skipping extraction');
      return [html];
    }
    
    console.log('Extracting thinking content:', html.substring(0, 100) + '...');
    
    // Array to collect content parts (strings for regular HTML, JSX for ThinkingContent)
    const contentParts: (string | JSX.Element)[] = [];
    
    // Check if we're dealing with streaming content (incomplete tags)
    const hasOpeningTag = html.includes('<think>');
    const hasClosingTag = html.includes('</think>');
    const isStreamingThinking = hasOpeningTag && !hasClosingTag;
    
    console.log('Streaming thinking detection:', { 
      hasOpeningTag, 
      hasClosingTag, 
      isStreamingThinking 
    });
    
    // First priority: handle raw <think> tags from DeepSeek
    if (isStreamingThinking) {
      console.log('Detected streaming thinking - content has opening tag but no closing tag');
      
      // Split content at the opening <think> tag
      const parts = html.split('<think>');
      
      // The first part is regular content
      if (parts[0]) {
        contentParts.push(parts[0]);
      }
      
      // Everything after the <think> tag is thinking content
      if (parts.length > 1) {
        const thinkingContent = parts[1].trim();
        console.log('Streaming thinking content, length:', thinkingContent.length);
        
        contentParts.push(
          <CollapsibleThinking 
            key={`thinking-streaming`} 
            content={thinkingContent}
            isStreaming={true}
          />
        );
      }
      
      return contentParts;
    }
    
    // Handle completed <think> tags
    const rawThinkPattern = /<think>([\s\S]*?)<\/think>/g;

    // Debug log to see if we're finding raw think tags
    console.log('Looking for raw <think> tags in content');
    const hasThinkTags = hasOpeningTag && hasClosingTag;
    if (hasThinkTags) {
      console.log('Raw think tags found via string includes check');
    }

    if (rawThinkPattern.test(html)) {
      console.log('Raw think tags found via regex test');
      
      // Reset regex state after test
      rawThinkPattern.lastIndex = 0;
      
      let lastIndex = 0;
      let match;
      
      while ((match = rawThinkPattern.exec(html)) !== null) {
        // Add content before this match
        if (match.index > lastIndex) {
          contentParts.push(html.substring(lastIndex, match.index));
        }
        
        // Add the thinking content as a CollapsibleThinking component
        if (match[1]) {
          const thinkingContent = match[1].trim();
          console.log('Found raw thinking content, length:', thinkingContent.length);
          console.log('First 50 chars of thinking content:', thinkingContent.substring(0, 50));
          
          contentParts.push(
            <CollapsibleThinking 
              key={`thinking-${contentParts.length}`} 
              content={thinkingContent} 
            />
          );
        }
        
        lastIndex = match.index + match[0].length;
      }
      
      // Add any remaining content after the last match
      if (lastIndex < html.length) {
        contentParts.push(html.substring(lastIndex));
      }
      
      return contentParts;
    }
    
    // Second priority: try multiple patterns for detecting thinking content in transformed HTML
    const patterns = [
      /\<div class="thinking-content"[^>]*>([\s\S]*?)<\/div>/g,
      /\<div class='thinking-content'[^>]*>([\s\S]*?)<\/div>/g,
      /\<div data-thinking="true"[^>]*>([\s\S]*?)<\/div>/g,
      /\<details>([\s\S]*?)<\/details>/g
    ];
    
    let foundMatches = false;
    for (const pattern of patterns) {
      let matches = Array.from(html.matchAll(pattern));
      if (matches.length > 0) {
        foundMatches = true;
        let lastIndex = 0;
        
        matches.forEach((match, i) => {
          // Add content before this match
          if (match.index && match.index > lastIndex) {
            contentParts.push(html.substring(lastIndex, match.index));
          }
          
          // Add the thinking content as a CollapsibleThinking component
          contentParts.push(
            <CollapsibleThinking 
              key={`thinking-${i}`} 
              content={match[1]} 
            />
          );
          
          lastIndex = match.index! + match[0].length;
        });
        
        // Add any remaining content
        if (lastIndex < html.length) {
          contentParts.push(html.substring(lastIndex));
        }
        
        console.log(`Found ${matches.length} thinking sections with pattern: ${pattern}`);
        break; // Exit the loop after finding matches
      }
    }
    
    // If no matches were found with any pattern, return the original HTML
    if (!foundMatches) {
      console.warn('No thinking sections found with any pattern:', html.substring(0, 100) + '...');
      
      // Last resort: check for thinking-content anywhere in the string
      if (html.includes('thinking-content') || html.includes('data-thinking="true"') || html.includes('<think>')) {
        console.log('Found thinking-content text or think tags, but regex failed to match properly');
        // Just to be safe, add the original HTML
        contentParts.push(html);
      } else {
        // No thinking content detected at all
        contentParts.push(html);
      }
    }
    
    return contentParts;
  };

  const renderContent = (contentData: any) => {
    if (!contentData) return null;

    if (React.isValidElement(contentData)) {
      return contentData;
    }

    // Handle structured JSON content
    if (typeof contentData === 'object' && !Array.isArray(contentData)) {
      // Special case for content with role and content properties (message object)
      if (contentData.role && contentData.content) {
        return renderContent(contentData.content);
      }
      
      // Handle thinking content extraction
      if (contentData.thinking) {
        const thinkingContent = contentData.thinking;
        const mainContent = contentData.content || '';
        
        // If it's structured but not JSON, return as is
        if (typeof mainContent !== 'string') {
          return mainContent;
        }
        
        return (
          <>
            <div className="message-text" dangerouslySetInnerHTML={{ __html: LLMResponseFormatter.enhanceMarkdown(mainContent) }} />
            <CollapsibleThinking thinking={thinkingContent} />
          </>
        );
      }
      
      // Handle camp card extraction
      if (contentData.campCard) {
        const campContent = contentData.content || '';
        const campData = contentData.campCard;
        
        return (
          <>
            <div className="message-text" dangerouslySetInnerHTML={{ __html: LLMResponseFormatter.enhanceMarkdown(campContent) }} />
            <CampCard campData={campData} />
          </>
        );
      }

      // If it's structured but not JSON, return as is
      return contentData;
    }

    // Handle regular text content
    if (typeof contentData === 'string') {
      return <div className="message-text" dangerouslySetInnerHTML={{ __html: LLMResponseFormatter.enhanceMarkdown(contentData) }} />;
    }

    // Fallback for other content types
    return contentData;
  };

  return (
    <div 
      ref={ref as RefObject<HTMLDivElement>} 
      className="block mt-4 md:mt-6 pb-[7px] w-full"
    >
      <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
        {!isUser && (
          <div className="flex-shrink-0 w-6 h-6 flex items-center justify-center self-end mb-1 mr-2">
            {icon === '/favicon.ico' ? (
              <img src="/favicon.ico" alt="Loob" className="w-full h-full object-contain" />
            ) : (
              <span className="text-2xl">{icon || '🤖'}</span>
            )}
          </div>
        )}
        <motion.div 
          className={`talk-bubble${isUser ? ' user' : ' agent'} p-2 md:p-4`}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          {content.processing ? (
            <div className="w-6 h-6 flex items-center justify-center">
              <div className="dot-flashing" />
            </div>
          ) : (
            renderContent(content.content)
          )}
          <svg width="12" height="7" viewBox="0 0 12 7" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0.730278 0.921112C-3.49587 0.921112 12 0.921112 12 0.921112V5.67376C12 6.8181 9.9396 7.23093 9.31641 6.27116C6.83775 2.45382 3.72507 0.921112 0.730278 0.921112Z" />
          </svg>
        </motion.div>
      </div>
      {content.url ? (
        <div className="flex justify-end mt-3">
          <div className="flex items-center gap-2">
            <span className="text-sm">Source:</span>
            <Link href={content?.url} target="_blank">
              <div className="chatbot-faq-link flex items-center px-2 py-0.5">
                <svg width="14" height="7" viewBox="0 0 14 7" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M10.3333 0.127197H7.66665V1.46053H10.3333C11.4333 1.46053 12.3333 2.36053 12.3333 3.46053C12.3333 4.56053 11.4333 5.46053 10.3333 5.46053H7.66665V6.79386H10.3333C12.1733 6.79386 13.6666 5.30053 13.6666 3.46053C13.6666 1.62053 12.1733 0.127197 10.3333 0.127197ZM6.33331 5.46053H3.66665C2.56665 5.46053 1.66665 4.56053 1.66665 3.46053C1.66665 2.36053 2.56665 1.46053 3.66665 1.46053H6.33331V0.127197H3.66665C1.82665 0.127197 0.333313 1.62053 0.333313 3.46053C0.333313 5.30053 1.82665 6.79386 3.66665 6.79386H6.33331V5.46053ZM4.33331 2.79386H9.66665V4.1272H4.33331V2.79386Z" />
                </svg>
                <span className="text-xs font-semibold pl-1.5">Astra DB FAQs</span>
              </div>
            </Link>
          </div>
        </div>
      ) :
        null
      }
      {selectedOffering && offeringData && (
        <OfferingProfile
          offering={offeringData}
          onClose={() => {
            setSelectedOffering(null);
            setOfferingData(null);
          }}
        />
      )}
    </div>
  )
})

