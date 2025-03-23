"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Bubble } from './Bubble';
import { ResourceUploadTooltip } from './ResourceUploadTooltip';
import { useChat } from "ai/react";
import { PromptSuggestionsRow } from "./PromptSuggestions/PromptSuggestionsRow";
import { AudioRecorder } from "./AudioRecorder";
import { ImmersiveAudioRecorder } from "./ImmersiveAudioRecorder";
import CompanionManager, { Companion } from "./CompanionManager";
import "./ChatModal.css";
import { useGlobalState } from "./GlobalStateContext";
import useConfiguration from '../app/hooks/useConfiguration';
import { ResourceUploadModal } from './ResourceUploadModal';
import { parseResourceDescription, inferOfferingType } from '../lib/services/resourceParser';
import { EnhancedImmersiveRecorder } from './EnhancedImmersiveRecorder';
import { GenUICard, CardAction } from './GenUICard';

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

// Interface for custom UI elements in chat messages
interface MessageUIElements {
  type?: string;
  elements?: React.ReactNode[];
  memoryData?: MemoryData;
}

// Extended message interface to include UI elements
interface ExtendedChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  id?: string;
  ui?: MessageUIElements;
}

// Add this interface after the ExtendedChatMessage interface
interface MemoryData {
  id: string;
  type: 'want-to-know' | 'looking-for' | 'something-else';
  content: string;
  keywords: string[];
  createdAt: string;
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

const getIntroMessage = (activeCompanion: Companion | null, isAnonymous: boolean, pseudonym: string = '') => {
  // Check if this is a returning user with localStorage
  const isReturningUser = localStorage.getItem('loob_companion_selected') === 'true';
  // Use the pseudonym provided as prop rather than parsing from localStorage
  const username = pseudonym || '';
  
  // If no active companion, return empty string
  if (!activeCompanion) return '';
  
  // First-time user messages
  if (!isReturningUser) {
    switch (activeCompanion.id) {
      case 'logis':
        return "Greetings, I am Logis. I'm designed to be analytical and help you develop clear, structured thinking. How can I assist you today?";
      case 'harmoni':
        return "Hey there, I'm Harmoni! I'm here to help you explore emotions and relationships. What's on your mind today?";
      case 'nexus':
        return "Hello, I'm Nexus. I specialize in finding connections between ideas and concepts. What would you like to explore today?";
      case 'ash':
        return "Howdy, I'm Ash. I focus on practical problem-solving and getting things done. What challenge can I help you tackle today?";
      default:
        return "Hello, I'm your companion. How can I assist you today?";
    }
  } 
  // Returning user messages - construct the greeting first
  else {
    const greeting = username ? `Welcome back, ${username}! ` : 'Welcome back! ';
    
    switch (activeCompanion.id) {
      case 'logis':
        return `${greeting}It's good to see you again. I'm ready to continue our analytical discussions. What topic shall we explore today?`;
      case 'harmoni':
        return `${greeting}I've been looking forward to our next chat! What emotional landscape would you like to explore today?`;
      case 'nexus':
        return `${greeting}I'm excited to continue our journey of connecting ideas. What new connections shall we discover today?`;
      case 'ash':
        return `${greeting}Ready to get back to work? What practical challenge are we tackling today?`;
      default:
        return `${greeting}How can I assist you in our session today?`;
    }
  }
};

export const ChatModal = ({ onConfigureOpen, showModal }: ChatModalProps) => {
  const { 
    activeLoobricate, 
    userId, 
    activeCompanion, 
    setActiveCompanion, 
    isAnonymous, 
    pseudonym, 
    email, 
    phone, 
    connectedLoobricates 
  } = useGlobalState();
  const { llm } = useConfiguration();
  const [showCompanionManager, setShowCompanionManager] = useState(false);
  const [showResourceTooltip, setShowResourceTooltip] = useState(false);
  const [showResourceModal, setShowResourceModal] = useState(false);
  const [resourceData, setResourceData] = useState<ResourceData | null>(null);
  const [showImmersiveRecorder, setShowImmersiveRecorder] = useState(false);
  const audioButtonRef = useRef<HTMLDivElement>(null);
  
  // Add these new state variables
  const [showEnhancedRecorder, setShowEnhancedRecorder] = useState(false);
  const [memoryCreated, setMemoryCreated] = useState<MemoryData | null>(null);
  
  // Cast the useChat return value to handle our custom message type
  const { 
    append: originalAppend, 
    messages: originalMessages, 
    input, 
    handleInputChange, 
    handleSubmit, 
    isLoading, 
    setMessages 
  } = useChat({
    body: {
      userId: userId || undefined,
      connectedLoobricates: activeLoobricate ? [activeLoobricate.id] : [],
      companion: activeCompanion,
      contextPath: activeCompanion?.contextPath,
      llm: llm
    },
    id: activeCompanion?.id
  });
  
  // Create a typed wrapper for append function
  const append = useCallback((message: ExtendedChatMessage) => {
    originalAppend(message as any);
  }, [originalAppend]);
  
  // Cast messages to our extended type
  const messages = originalMessages as ExtendedChatMessage[];
  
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

  const [retryTranscription, setRetryTranscription] = useState<{
    messageId: string;
    retry: () => void;
  } | null>(null);

  // Add no-scroll class to body when component mounts
  useEffect(() => {
    // Add classes to prevent scrolling
    const bodyElement = document.body;
    bodyElement.classList.add('in-chat-view');
    
    // Find the app layout element and add the chat-active class
    const appLayout = document.querySelector('.app-layout');
    if (appLayout) {
      appLayout.classList.add('chat-active');
    }
    
    // Clean up when component unmounts
    return () => {
      bodyElement.classList.remove('in-chat-view');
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

  // Use a more efficient scrollToBottom implementation
  const scrollToBottom = useCallback(() => {
    if (messagesContainerRef.current) {
      const container = messagesContainerRef.current;
      // Use requestAnimationFrame for smoother scrolling
      requestAnimationFrame(() => {
        container.scrollTop = container.scrollHeight;
        setShowScrollButton(false);
      });
    }
  }, []);

  // Use a memoized version of handleScroll
  const handleScroll = useCallback(() => {
    if (messagesContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current;
      const isScrolledUp = scrollHeight - scrollTop - clientHeight > 100;
      setShowScrollButton(isScrolledUp);
    }
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(scrollToBottom, 100);
    }
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (isProcessing) {
      setTimeout(scrollToBottom, 100);
    }
  }, [isProcessing, scrollToBottom]);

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
      // Memoize the scroll handler to prevent unnecessary re-renders
      const handleScrollEvent = () => handleScroll();
      container.addEventListener('scroll', handleScrollEvent);
      return () => container.removeEventListener('scroll', handleScrollEvent);
    }
  }, [handleScroll]);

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

  // Helper to get a user-friendly error message
  const getTranscriptionErrorMessage = (errorMessage: string, retryCount: number): string => {
    if (errorMessage.includes('404')) {
      return `I couldn't reach the transcription service at the moment${retryCount > 0 ? ` (attempt ${retryCount + 1})` : ''}.`;
    } else if (errorMessage.includes('413')) {
      return 'The recording was too long for me to process.';
    } else if (errorMessage.includes('format')) {
      return 'I couldn\'t process this audio format.';
    } else if (errorMessage.includes('timeout') || errorMessage.includes('time out')) {
      return 'The transcription timed out. Please try recording a shorter message.';
    } else if (errorMessage.includes('No transcription')) {
      return 'I wasn\'t able to transcribe any speech from the recording.';
    }
    
    return 'Sorry, I couldn\'t process your recording.';
  };

  // Function to handle the retry action when clicked
  const handleTranscriptionRetry = (messageId: string) => {
    if (retryTranscription && retryTranscription.messageId === messageId) {
      retryTranscription.retry();
      setRetryTranscription(null);
    }
  };

  // Handle audio upload with retry logic
  const handleAudioUpload = async (audioBlob: Blob, retryCount = 0) => {
    setIsProcessing(true);
    
    // Create a filename with date for better tracking
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `audio_${timestamp}.${audioBlob.type.split('/')[1] || 'webm'}`;
    
    const formData = new FormData();
    
    // Ensure the blob has the correct type
    const processedBlob = new Blob([audioBlob], { type: audioBlob.type || 'audio/webm' });
    formData.append("audio", processedBlob, filename);

    // Store the original audio blob in case we need to retry
    const originalBlob = audioBlob;
    
    try {
      const MAX_RETRIES = 2;
      
      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        
        // If we get a 404 and haven't maxed out retries, try again
        if (response.status === 404 && retryCount < MAX_RETRIES) {
          console.log(`Transcription failed with 404, retrying (${retryCount + 1}/${MAX_RETRIES})...`);
          
          // Wait a short delay before retrying
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          // Clear processing state before retry
          setIsProcessing(false);
          
          // Retry with incremented retry count
          return handleAudioUpload(originalBlob, retryCount + 1);
        }
        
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
      
      // Get a user-friendly error message based on the error
      const errorMessage = getTranscriptionErrorMessage(error.message, retryCount);
      
      // Show error to user
      append({
        role: "assistant",
        content: errorMessage
      });
      
      // If this was our last retry attempt, offer a manual retry button
      if (retryCount >= 2 && originalBlob) {
        // Add a small delay so the error message appears first
        setTimeout(() => {
          // Create a unique message id for this retry message
          const retryMessageId = `retry-${Date.now()}`;
          
          // Store the retry function with the message ID
          setRetryTranscription({
            messageId: retryMessageId,
            retry: () => handleAudioUpload(originalBlob, 0)
          });
          
          // Append the message with the retry button text
          append({
            role: "assistant",
            content: `Would you like to try transcribing your message again? If so, click the retry button below.\n\n<retry-button id="${retryMessageId}">Retry Transcription</retry-button>`
          });
        }, 500);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // Add this function after handleAudioUpload
  const handleMemoryCreated = (memory: MemoryData) => {
    setMemoryCreated(memory);
    
    // Close the recorder
    setShowEnhancedRecorder(false);
    
    // Determine what type of message to add based on memory type
    let assistantMessage = '';
    
    switch (memory.type) {
      case 'want-to-know':
        assistantMessage = `Thanks for letting me know. I've saved this to your memory archive: "${memory.content}"`;
        // Add a GenUI card for the memory later in the renderMessageContent function
        break;
      case 'looking-for':
        assistantMessage = `I'll help you find: "${memory.content}"`;
        // The search functionality would happen asynchronously and appear in the next message
        break;
      case 'something-else':
        assistantMessage = `I've noted: "${memory.content}"`;
        break;
      default:
        assistantMessage = `I've saved your memory: "${memory.content}"`;
    }
    
    // Add the user's memory to the chat
    append({
      role: 'user',
      content: `${memory.type === 'want-to-know' ? 'I want you to know: ' : 
               memory.type === 'looking-for' ? 'I\'m looking for: ' : 
               'Something else: '}${memory.content}`
    });
    
    // Add the assistant's response
    append({
      role: 'assistant',
      content: assistantMessage,
      // Add custom UI data for this message
      ui: {
        type: 'memory-created',
        memoryData: memory
      }
    });
  };
  
  // Add this to open the enhanced recorder
  const handleOpenEnhancedRecorder = () => {
    setShowEnhancedRecorder(true);
  };
  
  // Modify the existing renderMessageContent function to handle memory cards
  const renderMessageContent = (message: any) => {
    // Existing rendering logic
    if (message.role === 'assistant') {
      try {
        // Check if this message is a memory creation confirmation
        if (message.ui?.type === 'memory-created' && message.ui.memoryData) {
          const memory = message.ui.memoryData;
          
          // Create actions based on memory type
          const actions: CardAction[] = [];
          
          // For memory type "want-to-know" - usually just an acknowledgment
          if (memory.type === 'want-to-know') {
            actions.push({
              label: 'Got it',
              action: () => {},
              type: 'secondary'
            });
          }
          
          // For memory type "looking-for" - option to search or remind later
          if (memory.type === 'looking-for') {
            actions.push({
              label: 'Search Now',
              action: () => {
                // Trigger a search with the content
                handlePrompt(`Find: ${memory.content}`);
              },
              type: 'primary'
            });
            
            actions.push({
              label: 'Remind Later',
              action: () => {
                // This would set up a reminder in a real implementation
                append({
                  role: 'assistant',
                  content: `I'll remind you about "${memory.content}" later.`
                });
              },
              type: 'secondary'
            });
          }
          
          // Return text content with the card below it
          return (
            <>
              <div className="message-text">{message.content}</div>
              <GenUICard
                title={memory.type === 'want-to-know' ? 'Memory Saved' : 
                       memory.type === 'looking-for' ? 'Search Request' : 
                       'Note Saved'}
                type="memory"
                data={{
                  content: memory.content,
                  keywords: memory.keywords,
                  createdAt: memory.createdAt
                }}
                actions={actions}
              />
            </>
          );
        }
      } catch (error) {
        console.error('Error rendering enhanced message content:', error);
      }
    }
    
    // Default rendering for normal messages
    return <div className="message-text">{message.content}</div>;
  };

  return (
    <section className="chatbot-section flex flex-col w-full max-w-md md:max-w-3xl mx-auto h-full md:h-[90vh] rounded-lg shadow-lg p-2 overflow-hidden">
      {/* Chat Header with Companion Button */}
      <div className="flex items-center justify-between mb-4 px-1">
        <button
          onClick={() => setShowCompanionManager(true)}
          className="flex items-center rounded-lg bg-[#2a2b36] hover:bg-[#32333e] transition-all duration-300 group relative p-2 sm:p-3"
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
              <span className="text-xs text-gray-400">
                Active Companion
              </span>
              <span className="text-sm text-gray-200 font-medium truncate max-w-[120px] sm:max-w-[150px]">
                {(!activeCompanion || isAnonymous) ? 'Loob' : activeCompanion.name}
              </span>
            </div>
          </div>
          <span className="ml-2 text-pink-300/70 text-xs group-hover:text-pink-300 transition-colors duration-300">
            {!isAnonymous && <span className="hidden sm:inline">Change</span>} →
          </span>
        </button>
        
        {/* Additional header actions can go here */}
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
                  content: getIntroMessage(activeCompanion as any, isAnonymous, pseudonym),
                }}
                icon={(!activeCompanion || activeCompanion?.isBaseCompanion || isAnonymous) ? '/favicon.ico' : activeCompanion?.icon || '🤖'}
              />
            </div>
          )}
          {messages.map((message, index) => (
            <div ref={index === messages.length - 1 ? latestMessageRef : null} key={`message-${index}`}>
              <Bubble
                content={{
                  role: message.role,
                  content: renderMessageContent(message)
                }}
                icon={message.role === 'user' ? undefined : (
                  (!activeCompanion || activeCompanion?.isBaseCompanion || isAnonymous) ? 
                    '/favicon.ico' : activeCompanion?.icon || '🤖'
                )}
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

      {/* Audio Recorder - Updated to use Enhanced Immersive Recorder */}
      <div className="flex justify-center mb-2 audio-recorder-wrapper">
        <div ref={audioButtonRef}>
          <button 
            className="audio-recorder-button relative group"
            onClick={() => {
              setShowIntroMessage(false);
              
              // Check if resource tooltip is visible
              if (showResourceTooltip) {
                // Use the regular ImmersiveAudioRecorder for resources
                setShowImmersiveRecorder(true);
              } else {
                // Use our enhanced recorder for normal recording
                setShowEnhancedRecorder(true);
              }
            }}
            aria-label="Record audio message"
          >
            <svg 
              xmlns="http://www.w3.org/2000/svg" 
              viewBox="0 0 24 24" 
              fill="currentColor" 
              className="w-6 h-6"
            >
              <path d="M12 15c1.93 0 3.5-1.57 3.5-3.5V5c0-1.93-1.57-3.5-3.5-3.5S8.5 3.07 8.5 5v6.5c0 1.93 1.57 3.5 3.5 3.5z"/>
              <path d="M12 16.5c-2.76 0-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-2.58c3.39-.49 6-3.39 6-6.92h-2c0 2.76-2.24 5-5 5z"/>
            </svg>
            
            {/* Tooltip to show enhanced recording is available */}
            <div className="absolute opacity-0 group-hover:opacity-100 transition-opacity duration-300 bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 bg-gray-800 text-white text-xs rounded pointer-events-none whitespace-nowrap">
              Enhanced Recording Available
            </div>
          </button>
        </div>
      </div>

      {/* Keep the original ImmersiveAudioRecorder for resource recording */}
      <ImmersiveAudioRecorder
        isOpen={showImmersiveRecorder}
        onClose={() => {
          setShowImmersiveRecorder(false);
          setIsRecording(false);
          setIsProcessing(false);
          setShowResourceTooltip(false);
        }}
        onRecordingComplete={(audioBlob) => {
          setShowImmersiveRecorder(false);
          setIsProcessing(true);
          if (showResourceTooltip) {
            handleResourceAudioUpload(audioBlob);
          } else {
            handleAudioUpload(audioBlob);
          }
        }}
      />

      {/* CompanionManager Modal */}
      <CompanionManager
        isOpen={showCompanionManager}
        onClose={() => setShowCompanionManager(false)}
        onSelect={(companion) => {
          setActiveCompanion(companion as any);
          setMessages([]);
          setShowCompanionManager(false);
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

      {/* Render the enhanced recorder when needed */}
      {showEnhancedRecorder && (
        <EnhancedImmersiveRecorder
          isOpen={showEnhancedRecorder}
          onClose={() => setShowEnhancedRecorder(false)}
          onMemoryCreated={handleMemoryCreated}
        />
      )}
    </section>
  );
}