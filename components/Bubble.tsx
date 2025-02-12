import React, { useState, useEffect, forwardRef, RefObject } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import './Bubble.css';
import SurveyModal from './SurveyModal';
import LoobricateProfile from './LoobricateProfile';
import Link from "next/link";
import { JSXElementConstructor, useMemo } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { LoobricateData } from '../types/loobricate';
import type { Survey } from '../types/survey';
import { ComponentRegistry } from '../lib/components/ComponentRegistry';
import useUIStore, { UIElement } from '../lib/store/uiStore';
import { v4 as uuidv4 } from 'uuid';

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
    content: string;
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

const Bubble = forwardRef<HTMLDivElement, BubbleProps>(function Bubble({ content, icon }, ref) {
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

  // Get UI store methods
  const { addElement, removeElement, elements } = useUIStore();

  useEffect(() => {
    // Clean up UI elements when component unmounts
    return () => {
      Object.keys(elements).forEach(id => removeElement(id));
    };
  }, []);

  const handleInteractiveElement = (element: InteractiveElement) => {
    const elementId = uuidv4();
    
    // Map interactive element types to UI element types
    const getUIElementType = (type: InteractiveElement['type']): UIElement['type'] => {
      switch (type) {
        case 'survey':
        case 'loobricate':
          return 'modal';
        case 'link':
          return 'link';
        case 'choice':
          return 'button';
        default:
          return 'button';
      }
    };

    const uiElement: UIElement = {
      id: elementId,
      type: getUIElementType(element.type),
      props: {
        label: element.text,
        variant: element.style?.variant || 'primary',
        icon: element.style?.icon,
        animation: element.style?.animation,
        action: () => handleElementAction(element, elementId),
        modalType: element.action.modalType,
        url: element.action.url
      },
      state: {
        isVisible: true,
        isActive: false
      }
    };

    addElement(uiElement);
  };

  const handleElementAction = async (element: InteractiveElement, elementId: string) => {
    if (element.action.modalType) {
      setActiveModal(element);
      
      try {
        if (element.type === 'survey' && element.action.id) {
          const response = await fetch(`/api/surveys/${element.action.id}`);
          if (response.ok) {
            const survey = await response.json();
            setModalData(prev => ({ ...prev, survey }));
          }
        } else if (element.type === 'loobricate' && element.action.id) {
          const response = await fetch(`/api/loobricates/${element.action.id}`);
          if (response.ok) {
            const loobricate = await response.json();
            setModalData(prev => ({ ...prev, loobricate }));
          }
        }
      } catch (error) {
        console.error('Error fetching modal data:', error);
      }
    }

    if (element.action.url) {
      window.open(element.action.url, '_blank');
    }

    if (element.action.nextState) {
      setCurrentState(element.action.nextState);
    }

    if (element.action.feedback) {
      setFeedback(element.action.feedback);
    }
  };

  const renderContent = () => {
    if (role === 'assistant') {
      try {
        // Check if the content is a valid JSON string
        if (content.content.startsWith('{') && content.content.endsWith('}')) {
          const structuredContent: StructuredContent = JSON.parse(content.content);
          
          if (structuredContent.text) {
            return (
              <motion.div
                className={`bubble-content ${structuredContent.visualState?.mood || ''}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3 }}
              >
                <motion.div
                  className="message-text"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.1 }}
                >
                  <Markdown remarkPlugins={[remarkGfm]}>
                    {structuredContent.text}
                  </Markdown>
                </motion.div>

                {feedback && (
                  <motion.div
                    className="feedback-text"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.3 }}
                  >
                    {feedback}
                  </motion.div>
                )}

                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentState}
                    className="interactive-elements-container"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.3, staggerChildren: 0.1 }}
                  >
                    {structuredContent.interactiveElements?.map((element) => (
                      <motion.div
                        key={element.text}
                        className="interactive-element"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3 }}
                      >
                        {element.type === 'link' ? (
                          <Link 
                            href={element.action.url || '#'} 
                            target="_blank"
                            className="interactive-link"
                          >
                            {element.text}
                          </Link>
                        ) : (
                          <button
                            onClick={() => handleElementAction(element, uuidv4())}
                            className={`interactive-button ${element.style?.variant || 'primary'}`}
                          >
                            {element.style?.icon && <span className="icon">{element.style.icon}</span>}
                            {element.text}
                          </button>
                        )}
                      </motion.div>
                    ))}
                  </motion.div>
                </AnimatePresence>

                {/* Handle modals */}
                <AnimatePresence>
                  {activeModal?.type === 'survey' && modalData.survey && (
                    <SurveyModal
                      isOpen={true}
                      onClose={() => setActiveModal(null)}
                      onSelectSurvey={(survey) => {
                        setActiveModal(null);
                      }}
                      {...modalData.survey}
                    />
                  )}
                  
                  {activeModal?.type === 'loobricate' && modalData.loobricate && (
                    <LoobricateProfile
                      loobricate={modalData.loobricate}
                      onClose={() => setActiveModal(null)}
                      onUpdate={() => {}}
                    />
                  )}
                </AnimatePresence>
              </motion.div>
            );
          }
        }
        
        // If not JSON or no text field, render as plain text
        return (
          <motion.div 
            className="bubble-content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            <div className="message-text">
              <Markdown remarkPlugins={[remarkGfm]}>
                {content.content}
              </Markdown>
            </div>
          </motion.div>
        );
      } catch (e) {
        // If JSON parsing fails, render as plain text
        return (
          <motion.div 
            className="bubble-content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            <div className="message-text">
              <Markdown remarkPlugins={[remarkGfm]}>
                {content.content}
              </Markdown>
            </div>
          </motion.div>
        );
      }
    }
    
    // For user messages
    return (
      <motion.div 
        className="bubble-content"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
      >
        <div className="message-text">
          {content.content}
        </div>
      </motion.div>
    );
  };

  // Update the useEffect for processing interactive elements
  useEffect(() => {
    if (role === 'assistant') {
      try {
        if (content.content.startsWith('{') && content.content.endsWith('}')) {
          const structuredContent: StructuredContent = JSON.parse(content.content);
          if (structuredContent.interactiveElements) {
            structuredContent.interactiveElements.forEach(handleInteractiveElement);
          }
        }
      } catch (e) {
        console.debug('Content is not structured JSON:', e);
      }
    }
  }, [content]);

  return (
    <div ref={ref as RefObject<HTMLDivElement>} className={`block mt-4 md:mt-6 pb-[7px] clear-both ${isUser ? 'float-right' : 'float-left'}`}>
      <div className="flex justify-end">
        {!isUser && (
          <div className="flex-shrink-0 w-6 h-6 flex items-center justify-center self-end mb-1">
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
            renderContent()
          )}
          <svg width="12" height="7" viewBox="0 0 12 7" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0.730278 0.921112C-3.49587 0.921112 12 0.921112 12 0.921112V5.67376C12 6.8181 9.9396 7.23093 9.31641 6.27116C6.83775 2.45382 3.72507 0.921112 0.730278 0.921112Z" />
          </svg>
        </motion.div>
      </div>
      {content.url && (
        <div className="flex justify-end mt-3">
          <div className="flex items-center gap-2">
            <span className="text-sm">Source:</span>
            <Link href={content.url} target="_blank">
              <div className="chatbot-faq-link flex items-center px-2 py-0.5">
                <svg width="14" height="7" viewBox="0 0 14 7" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M10.3333 0.127197H7.66665V1.46053H10.3333C11.4333 1.46053 12.3333 2.36053 12.3333 3.46053C12.3333 4.56053 11.4333 5.46053 10.3333 5.46053H7.66665V6.79386H10.3333C12.1733 6.79386 13.6666 5.30053 13.6666 3.46053C13.6666 1.62053 12.1733 0.127197 10.3333 0.127197ZM6.33331 5.46053H3.66665C2.56665 5.46053 1.66665 4.56053 1.66665 3.46053C1.66665 2.36053 2.56665 1.46053 3.66665 1.46053H6.33331V0.127197H3.66665C1.82665 0.127197 0.333313 1.62053 0.333313 3.46053C0.333313 5.30053 1.82665 6.79386 3.66665 6.79386H6.33331V5.46053ZM4.33331 2.79386H9.66665V4.1272H4.33331V2.79386Z" />
                </svg>
                <span className="text-xs font-semibold pl-1.5">Astra DB FAQs</span>
              </div>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
});

export default Bubble;