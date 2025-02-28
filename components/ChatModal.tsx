"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bubble } from './Bubble';
import { ResourceUploadTooltip } from './ResourceUploadTooltip';
import { useChat } from "ai/react";
import { PromptSuggestionsRow } from "./PromptSuggestions/PromptSuggestionsRow";
import { AudioRecorder } from "./AudioRecorder";
import CompanionManager, { Companion } from "./CompanionManager";
import "./ChatModal.css";
import { useGlobalState } from "./GlobalStateContext";
import useConfiguration from '../app/hooks/useConfiguration';
import { ResourceUploadModal } from './ResourceUploadModal';
import { parseResourceDescription, inferOfferingType } from '../lib/services/resourceParser';

interface ChatModalProps {
  onConfigureOpen?: () => void;
  showModal?: () => void;
}

interface ResourceData {
  title: string;
  description: string;
  offeringType: 'venue' | 'gear' | 'talent';
  tags: string[];
  loobricateId?: string;
}

interface ResourceUploadState {
  isInProgress: boolean;
  currentStep: 'type' | 'title' | 'description' | 'tags' | 'loobricates' | 'confirm';
  collectedData: {
    offeringType?: 'venue' | 'gear' | 'talent';
    title?: string;
    description?: string;
    tags?: string[];
    loobricateId?: string;
  };
}

const TypingIndicator = () => (
  <div className="flex items-center space-x-2 p-4 bg-gray-100/5 backdrop-blur-sm rounded-lg mx-4 mb-2">
    <div className="flex space-x-2">
      <div className="w-2.5 h-2.5 bg-pink-300/70 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
      <div className="w-2.5 h-2.5 bg-pink-300/70 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
      <div className="w-2.5 h-2.5 bg-pink-300/70 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
    </div>
  </div>
);

const getIntroMessage = (activeCompanion: Companion | null, isAnonymous: boolean) => {
  if (activeCompanion?.isBaseCompanion) {
    return "Hey there! I'm loob, your base companion. I specialize in two things:\n\n" +
           "1. Teaching you how to use LOOB's core features\n" +
           "2. Helping you add resources to the LOOBRARY\n\n" +
           "Need guidance? Just ask about features or say 'Add to LOOBRARY' to start contributing!";
  }

  if (isAnonymous) {
    return "Hi there! I'm Loob. I can help you explore the **LOOBRARY** and learn about our features. Sign in to unlock full resource management capabilities!";
  }

  if (!activeCompanion) {
    return "Welcome back! Select a companion to get started.";
  }

  return `Hi! I'm ${activeCompanion.name}, ${activeCompanion.description}. I'm excited to assist you!`;
};

export const ChatModal = ({ onConfigureOpen, showModal }: ChatModalProps) => {
  const { activeLoobricate, userId, activeCompanion, setActiveCompanion, isAnonymous, pseudonym, email, phone, loobricates } = useGlobalState();
  const { llm } = useConfiguration();
  const [showServitorManager, setShowServitorManager] = useState(false);
  const [showResourceTooltip, setShowResourceTooltip] = useState(false);
  const [showResourceModal, setShowResourceModal] = useState(false);
  const [resourceData, setResourceData] = useState<ResourceData | null>(null);
  const audioButtonRef = useRef<HTMLDivElement>(null);
  
  const { append, messages, input, handleInputChange, handleSubmit, isLoading, setMessages } = useChat({
    body: {
      userId: userId || undefined,
      connectedLoobricates: activeLoobricate ? [activeLoobricate.id] : [],
      companion: activeCompanion,
      contextPath: activeCompanion?.contextPath,
      llm: llm
    },
    id: activeCompanion?.id
  });
  
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const latestMessageRef = useRef<HTMLDivElement>(null);
  const [showIntroMessage, setShowIntroMessage] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [resourceUpload, setResourceUpload] = useState<ResourceUploadState>({
    isInProgress: false,
    currentStep: 'type',
    collectedData: {}
  });

  // Add no-scroll class to body when component mounts
  useEffect(() => {
    // Add classes to prevent scrolling
    document.body.classList.add('in-chat-view');
    
    // Find the app layout element and add the chat-active class
    const appLayout = document.querySelector('.app-layout');
    if (appLayout) {
      appLayout.classList.add('chat-active');
    }
    
    // Clean up when component unmounts
    return () => {
      document.body.classList.remove('in-chat-view');
      if (appLayout) {
        appLayout.classList.remove('chat-active');
      }
    };
  }, []);

  // Clear messages when companion changes
  useEffect(() => {
    setMessages([]);
    setShowIntroMessage(true);
  }, [activeCompanion?.id]);

  // Update vibe entity when messages change and we have a selected loobricate
  useEffect(() => {
    // Temporarily disabled vibe entity updates
    // if (!activeLoobricate || messages.length === 0) return;
    // 
    // const lastMessage = messages[messages.length - 1];
    // if (lastMessage.role === 'assistant') {
    //   updateVibeEntity(activeLoobricate.id, lastMessage.content);
    // }
  }, [messages, activeLoobricate]);

  const updateVibeEntity = async (loobricate_id: string, message: string) => {
    // Temporarily disabled
    return;
    // try {
    //   const response = await fetch('/api/vibe_entities', {
    //     method: 'POST',
    //     headers: {
    //       'Content-Type': 'application/json',
    //     },
    //     body: JSON.stringify({
    //       id: loobricate_id,
    //       state: {
    //         message,
    //         timestamp: new Date().toISOString(),
    //         mood: 'neutral',
    //         sentiment: 0,
    //         intensity: 0.5
    //       }
    //     }),
    //   });
    //   
    //   if (!response.ok) throw new Error('Failed to update vibe entity');
    // } catch (error) {
    //   console.error('Error updating vibe entity:', error);
    // }
  };

  const scrollToBottom = () => {
    if (messagesContainerRef.current) {
      const container = messagesContainerRef.current;
      container.scrollTop = container.scrollHeight;
      setShowScrollButton(false);
    }
  };

  const handleScroll = () => {
    if (messagesContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current;
      const isScrolledUp = scrollHeight - scrollTop - clientHeight > 100;
      setShowScrollButton(isScrolledUp);
    }
  };

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(scrollToBottom, 100);
    }
  }, [messages]);

  useEffect(() => {
    if (isProcessing) {
      setTimeout(scrollToBottom, 100);
    }
  }, [isProcessing]);

  useEffect(() => {
    if (isProcessing) {
      document.body.style.cursor = 'wait';
    } else {
      document.body.style.cursor = 'default';
    }
    return () => {
      document.body.style.cursor = 'default';
    };
  }, [isProcessing]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (container) {
      container.addEventListener('scroll', handleScroll);
      return () => container.removeEventListener('scroll', handleScroll);
    }
  }, []);

  // Monitor chat messages for resource upload trigger
  useEffect(() => {
    if (messages.length > 0) {
      const lastMessage = messages[messages.length - 1];
      const isBaseLoob = !activeCompanion || activeCompanion.isBaseCompanion;
      if (
        isBaseLoob &&
        lastMessage.role === 'user' &&
        (lastMessage.content.toLowerCase().includes('upload resource') ||
         lastMessage.content.toLowerCase().includes('add resource') ||
         lastMessage.content.toLowerCase().includes('share resource'))
      ) {
        setShowResourceTooltip(true);
      }
    }
  }, [messages, activeCompanion]);

  const inputDisabled = isProcessing || isRecording;

  const handleSend = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim()) return;
    
    handleSubmit(e);
    handleInputChange({ target: { value: "" } } as React.ChangeEvent<HTMLInputElement>);
    setShowIntroMessage(false);
    setTimeout(scrollToBottom, 100);
  };

  const handlePrompt = async (text: string) => {
    setShowIntroMessage(false);
    
    // Send the message to chat first
    await append({
      id: crypto.randomUUID(),
      content: text,
      role: "user"
    });

    // Check for exact trigger phrase for resource upload
    if (
      text === "Add to LOOBRARY" && 
      !isAnonymous && 
      (!activeCompanion || activeCompanion.isBaseCompanion)
    ) {
      setShowResourceTooltip(true);
      // Let the base context handle the response
      return;
    }
    
    // For all other messages, try to handle resource flow if appropriate
    const wasHandled = await handleResourceUploadFlow(text);
    if (!wasHandled) {
      setTimeout(scrollToBottom, 100);
    }
  };

  const handleResourceUploadFlow = async (message: string) => {
    // Only allow resource upload flow for base Loob and logged-in users
    const isBaseLoob = !activeCompanion || activeCompanion.isBaseCompanion;
    if (!isBaseLoob || isAnonymous) {
      return false;
    }

    if (!resourceUpload.isInProgress) {
      // Only start flow if we're already in a resource context
      if (message.toLowerCase().includes('venue') || 
          message.toLowerCase().includes('gear') || 
          message.toLowerCase().includes('talent')) {
        setResourceUpload({
          isInProgress: true,
          currentStep: 'type',
          collectedData: {}
        });
        append({
          role: 'assistant',
          content: "I'll help you add a resource to LOOBRARY. What type of resource is it?\n\n" +
                  "**A venue or space**\n" +
                  "**Some gear or equipment**\n" +
                  "**A talent or service**"
        });
        return true;
      }
      return false;
    }

    // Handle each step of the flow
    switch (resourceUpload.currentStep) {
      case 'type': {
        let offeringType: 'venue' | 'gear' | 'talent' | undefined;
        const lowerMessage = message.toLowerCase();
        
        if (lowerMessage.includes('venue') || lowerMessage.includes('space')) {
          offeringType = 'venue';
        } else if (lowerMessage.includes('gear') || lowerMessage.includes('equipment')) {
          offeringType = 'gear';
        } else if (lowerMessage.includes('talent') || lowerMessage.includes('service')) {
          offeringType = 'talent';
        }

        if (offeringType) {
          setResourceUpload(prev => ({
            ...prev,
            currentStep: 'title',
            collectedData: { ...prev.collectedData, offeringType }
          }));
          append({
            role: 'assistant',
            content: `Great! What would you like to title this ${offeringType}?`
          });
        } else {
          append({
            role: 'assistant',
            content: "Please choose one of the following:\n\n" +
                    "**A venue or space**\n" +
                    "**Some gear or equipment**\n" +
                    "**A talent or service**"
          });
        }
        return true;
      }

      case 'title': {
        setResourceUpload(prev => ({
          ...prev,
          currentStep: 'description',
          collectedData: { ...prev.collectedData, title: message }
        }));
        append({
          role: 'assistant',
          content: "Great title! Now, please provide a description of your resource. Include any relevant details like capacity, specifications, or special features."
        });
        return true;
      }

      case 'description': {
        // Once we have title and description, show the modal
        const updatedData = {
          ...resourceUpload.collectedData,
          description: message,
          loobricateId: activeLoobricate?.id
        };
        
        // Set the resource data and show modal
        setResourceData({
          title: updatedData.title || '',
          description: updatedData.description || '',
          offeringType: updatedData.offeringType || 'venue',
          tags: [],
          loobricateId: updatedData.loobricateId
        });
        
        setShowResourceModal(true);
        setResourceUpload({
          isInProgress: false,
          currentStep: 'type',
          collectedData: {}
        });
        
        append({
          role: 'assistant',
          content: "Perfect! I've opened the resource form with the information you provided. You can review and edit the details there, add tags, and submit when ready!"
        });
        return true;
      }
    }
    return false;
  };

  const handleResourceSubmit = async (data: ResourceUploadState['collectedData']) => {
    if (!data.loobricateId || !data.title || !data.description || !data.offeringType) {
      throw new Error('Missing required fields');
    }

    const submissionData = {
      dataType: 'userEntry',
      loobricateId: data.loobricateId,
      loobricates: [data.loobricateId],
      title: data.title,
      description: data.description,
      offeringType: data.offeringType,
      tags: data.tags || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'active',
      photos: [],
      photoUrls: [],
      createdBy: userId,
      creatorPseudonym: pseudonym,
      pseudonym,
      email,
      phone,
      ...(activeLoobricate?.location && {
        location: activeLoobricate.location,
        latitude: activeLoobricate.location.lat,
        longitude: activeLoobricate.location.lng,
      })
    };

    const response = await fetch('/api/loobrary-signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submissionData),
    });

    if (!response.ok) {
      throw new Error('Failed to submit resource');
    }

    setShowResourceModal(false);
    setResourceData(null);
    setResourceUpload({
      isInProgress: false,
      currentStep: 'type',
      collectedData: {}
    });

    // Add success message
    append({
      role: 'assistant',
      content: "✅ Resource successfully added to LOOBRARY! You can view and manage your resources in the **Map** view."
    });
  };

  // Handle audio upload for resource
  const handleResourceAudioUpload = async (audioBlob: Blob) => {
    setIsProcessing(true);
    const formData = new FormData();

    try {
      // Create a proper filename with timestamp and extension
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const extension = audioBlob.type === 'audio/webm' ? 'webm' :
                       audioBlob.type === 'audio/mp4' ? 'm4a' :
                       audioBlob.type === 'audio/wav' ? 'wav' :
                       audioBlob.type === 'audio/ogg' ? 'ogg' : 'webm';
      
      const filename = `audio-${timestamp}.${extension}`;

      // Log the audio details for debugging
      console.log('Uploading audio:', {
        size: audioBlob.size,
        type: audioBlob.type,
        filename
      });

      // Ensure the blob has the correct type
      const processedBlob = new Blob([audioBlob], { type: audioBlob.type || 'audio/webm' });
      formData.append("audio", processedBlob, filename);

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      let data;
      try {
        data = await response.json();
      } catch (e) {
        console.error('Failed to parse response:', e);
        throw new Error('Failed to parse server response');
      }

      if (!response.ok || !data) {
        console.error('Transcription failed:', {
          status: response.status,
          statusText: response.statusText,
          data
        });
        
        throw new Error(
          data?.error || 
          data?.details || 
          'Failed to transcribe audio. Please try again.'
        );
      }

      if (!data.transcription) {
        throw new Error('No transcription received from server');
      }

      console.log('Transcription successful:', {
        transcriptionLength: data.transcription.length,
        fileDetails: data.fileDetails
      });

      // Parse the transcription with the LLM
      const parsedResource = await parseResourceDescription(data.transcription);
      
      if (!parsedResource.offeringType) {
        parsedResource.offeringType = inferOfferingType(data.transcription);
      }

      // Validate user's loobricate access
      if (!activeLoobricate) {
        throw new Error('Please select a LOOBRICATE to add this resource to');
      }

      if (!userId) {
        throw new Error('You must be logged in to add resources');
      }

      const isUserMember = activeLoobricate.members?.includes(userId) || 
                          activeLoobricate.admins?.includes(userId);

      if (!isUserMember) {
        throw new Error('You must be a member of this LOOBRICATE to add resources');
      }

      // Show modal with parsed data
      setResourceData({
        ...parsedResource,
        loobricateId: activeLoobricate?.id
      });
      setShowResourceModal(true);
      setShowResourceTooltip(false);

      // Add transcription to chat
      append({
        role: 'user',
        content: data.transcription
      });

      // Add confirmation message
      append({
        role: 'assistant',
        content: "I've transcribed your audio and parsed the resource details. Please review them in the form that just opened."
      });

    } catch (error) {
      console.error("Error processing resource audio:", error);
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      const userMessage = errorMessage.includes('413') ? 'The recording was too long.' :
                         errorMessage.includes('format') ? 'The audio format is not supported.' :
                         errorMessage.includes('Failed to parse') ? 'There was an issue processing the audio.' :
                         'Please try again or type the details manually.';
      
      append({
        role: "assistant",
        content: `I had trouble processing your resource description: ${userMessage}`
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAudioUpload = async (audioBlob: Blob) => {
    setIsProcessing(true);
    const formData = new FormData();
    
    // Create a proper filename with timestamp and extension based on mime type
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const extension = audioBlob.type === 'audio/webm' ? 'webm' : 
                     audioBlob.type === 'audio/mp4' ? 'm4a' :
                     audioBlob.type === 'audio/wav' ? 'wav' :
                     audioBlob.type === 'audio/ogg' ? 'ogg' : 'webm';
                     
    const filename = `audio-${timestamp}.${extension}`;
    
    // Log the audio details for debugging
    console.log('Uploading audio:', {
      size: audioBlob.size,
      type: audioBlob.type,
      filename
    });

    // Ensure the blob has the correct type
    const processedBlob = new Blob([audioBlob], { type: audioBlob.type || 'audio/webm' });
    formData.append("audio", processedBlob, filename);

    try {
      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.error || 
          errorData.details || 
          `Server responded with ${response.status}`
        );
      }

      const data = await response.json();
      
      if (!data.transcription) {
        throw new Error('No transcription received from server');
      }
      
      handlePrompt(data.transcription);
    } catch (error: any) {
      console.error("Error uploading audio:", error);
      // Show error to user using append instead of setMessages
      append({
        role: "assistant",
        content: `Sorry, I couldn't process the audio. ${
          error.message.includes('413') ? 'The recording was too long.' :
          error.message.includes('format') ? 'The audio format is not supported.' :
          'Please try again.'
        }`
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <section className="chatbot-section flex flex-col w-full max-w-md md:max-w-3xl mx-auto h-full md:h-[90vh] rounded-lg shadow-lg p-2 overflow-hidden">
      {/* Chat Header with Servitor Button */}
      <div className="flex items-center gap-2 mb-4">
        <button
          onClick={() => isAnonymous ? setShowServitorManager(true) : setShowServitorManager(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 transition-all duration-300 group relative"
        >
          <div className="flex items-center gap-2">
            {(!activeCompanion || activeCompanion?.isBaseCompanion || isAnonymous) ? (
              <div className="w-8 h-8 relative flex items-center justify-center">
                <img 
                  src="/favicon.ico" 
                  alt="Loob" 
                  className="w-full h-full object-contain transform group-hover:scale-110 transition-transform duration-300"
                />
              </div>
            ) : (
              <span className="text-2xl transform group-hover:scale-110 transition-transform duration-300">
                {activeCompanion?.icon || '🤖'}
              </span>
            )}
            <div className="flex flex-col items-start">
              <span className="text-sm text-gray-400">
                Active Companion
              </span>
              <span className="text-base text-gray-200 font-medium">
                {(!activeCompanion || isAnonymous) ? 'Loob' : activeCompanion.name}
              </span>
            </div>
          </div>
          {!isAnonymous && (
            <span className="ml-3 text-pink-300/70 text-sm group-hover:text-pink-300 transition-colors duration-300">
              Change →
            </span>
          )}
        </button>
      </div>

      {/* Chat Messages Section */}
      <div 
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto mb-4 relative"
        onScroll={handleScroll}
      >
        <div className="w-full flex flex-col">
          {showIntroMessage && (
            <div ref={latestMessageRef}>
              <Bubble
                key="intro-message"
                content={{
                  role: "system",
                  content: getIntroMessage(activeCompanion, isAnonymous),
                }}
                icon={(!activeCompanion || activeCompanion?.isBaseCompanion || isAnonymous) ? '/favicon.ico' : activeCompanion?.icon || '🤖'}
              />
            </div>
          )}
          {messages.map((message, index) => (
            <div 
              key={`message-${index}`}
              ref={index === messages.length - 1 ? latestMessageRef : undefined}
            >
              <Bubble 
                content={message} 
                icon={(!activeCompanion || activeCompanion?.isBaseCompanion || isAnonymous) ? '/favicon.ico' : activeCompanion?.icon || '🤖'}
              />
            </div>
          ))}
          {isProcessing && (
            <div ref={latestMessageRef}>
              <Bubble
                content={{
                  role: "user",
                  content: "Processing your voice message...",
                }}
              />
            </div>
          )}
          {isLoading && (
            <div className="self-start" ref={latestMessageRef}>
              <TypingIndicator />
            </div>
          )}
        </div>

        {/* Scroll to bottom button */}
        {showScrollButton && (
          <button
            onClick={scrollToBottom}
            className="absolute bottom-4 right-4 bg-white dark:bg-gray-800 shadow-lg rounded-full p-2 
              hover:bg-gray-100 dark:hover:bg-gray-700 transition-all duration-200 
              flex items-center justify-center"
            aria-label="Scroll to bottom"
          >
            <svg 
              className="w-5 h-5 text-gray-600 dark:text-gray-300" 
              fill="none" 
              strokeWidth="2" 
              viewBox="0 0 24 24" 
              stroke="currentColor"
            >
              <path d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
          </button>
        )}
      </div>

      {/* Prompt Suggestions */}
      <PromptSuggestionsRow 
        onPromptClick={handlePrompt} 
        hasMessages={messages.length > 0}
      />

      {/* Resource Upload Components */}
      <ResourceUploadTooltip
        isVisible={showResourceTooltip}
        onClose={() => setShowResourceTooltip(false)}
        audioButtonRef={audioButtonRef}
      />

      <ResourceUploadModal
        isOpen={showResourceModal}
        onClose={() => setShowResourceModal(false)}
        initialData={resourceData || {
          title: '',
          description: '',
          offeringType: 'venue',
          tags: []
        }}
        onSubmit={handleResourceSubmit}
      />

      {/* Audio Recorder - Updated with ref and resource handling */}
      <div className="flex justify-center mb-2 audio-recorder-wrapper">
        <div ref={audioButtonRef}>
          <AudioRecorder
            onRecordingComplete={showResourceTooltip ? handleResourceAudioUpload : handleAudioUpload}
            startRecording={() => {
              setShowIntroMessage(false);
              setIsRecording(true);
              scrollToBottom();
            }}
            stopRecording={() => {
              setIsRecording(false);
              setIsProcessing(true);
            }}
            onCancel={() => {
              setIsRecording(false);
              setIsProcessing(false);
              setShowResourceTooltip(false);
            }}
            className="audio-recorder-mobile"
            autoStart={false}
          />
        </div>
      </div>

      {/* ServitorManager Modal */}
      <CompanionManager
        isOpen={showServitorManager}
        onClose={() => setShowServitorManager(false)}
        onSelect={(companion) => {
          setActiveCompanion(companion);
          // Clear messages when switching Companions
          setMessages([]);
          setShowServitorManager(false);
        }}
      />

      {/* Input, Send Button, and Loobricate Selector */}
      <div className="flex flex-col gap-2 mt-auto pb-2">
        <form className="flex w-full gap-2" onSubmit={handleSend}>
          <input
            onChange={handleInputChange}
            value={input}
            disabled={inputDisabled}
            className={`chatbot-input flex-1 text-base md:text-base outline-none bg-gray-100 rounded-md p-3 
              ${inputDisabled ? 'opacity-50 cursor-not-allowed' : ''} 
              no-zoom-fix`}
            placeholder={isProcessing ? 'Processing...' : isRecording ? 'Recording...' : 'Send a message...'}
            autoComplete="off"
            autoCorrect="off"
            spellCheck="false"
          />
          <button 
            type="submit" 
            disabled={!input.trim() || inputDisabled}
            className={`px-4 py-2 bg-gradient-to-r from-orange-300 to-pink-300 text-gray-800 rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50`}
          >
            {isLoading ? 'Sending...' : 'Send'}
          </button>
        </form>
      </div>
    </section>
  );
}