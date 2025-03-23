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

  const renderContent = () => {
    // If content is already a ReactNode, just return it
    if (typeof content.content !== 'string') {
      return (
        <div className="message-content">
          {content.content}
        </div>
      );
    }
    
    if (role === 'assistant') {
      try {
        const structuredContent: StructuredContent = JSON.parse(content.content as string);
        
        if (structuredContent.text) {
          const parts = structuredContent.text.split(/<resource-card.*?<\/resource-card>/g);
          const resources = structuredContent.text.match(/<resource-card.*?<\/resource-card>/g) || [];
          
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
                {parts.map((part, index) => {
                  const resource = resources[index];
                  if (!resource) return part;

                  // Extract resource ID and content
                  const id = resource.match(/id="(.*?)"/)?.[1];
                  const resourceContent = resource.replace(/<\/?resource-card.*?>/g, '');

                  return (
                    <>
                      {part}
                      <div className="resource-card">
                        {resourceContent}
                        <button 
                          className="more-details-btn"
                          onClick={() => handleResourceClick(id!)}
                        >
                          More Details
                        </button>
                      </div>
                    </>
                  );
                })}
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
                  className="choices-container"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ duration: 0.3, staggerChildren: 0.1 }}
                >
                  {structuredContent.interactiveElements?.map((element, index) => (
                    <InteractiveChoice
                      key={`${element.text}-${index}`}
                      element={element}
                      onClick={() => handleChoiceClick(element)}
                      isSelected={selectedChoice === element.text}
                    />
                  ))}
                </motion.div>
              </AnimatePresence>

              {/* Render modals only when we have the full data */}
              {activeModal?.type === 'survey' && modalData.survey && (
                <SurveyModal
                  isOpen={true}
                  onClose={() => setActiveModal(null)}
                  onSelectSurvey={() => {}}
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
            </motion.div>
          );
        }
      } catch (error) {
        // This is a regular text message, render with markdown
        return (
          <div className="message-content">
            <div className="markdown-content">
              <Markdown remarkPlugins={[remarkGfm]}>
                {content.content as string}
              </Markdown>
            </div>
          </div>
        );
      }
    }
    
    // For user messages or fallback
    return (
      <div className="message-content">
        <div className="markdown-content">
          <Markdown remarkPlugins={[remarkGfm]}>
            {content.content as string}
          </Markdown>
        </div>
      </div>
    );
  };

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

