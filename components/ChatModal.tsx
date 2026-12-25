"use client";

import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { ArrowUp, Mic, Plus, Square } from 'lucide-react';
import { CompanionIcon } from './CompanionIcon';
import { ResourceUploadTooltip } from './ResourceUploadTooltip';
import { useChat } from "ai/react";
import type { Message } from "ai";
import { ImmersiveAudioRecorder } from "./ImmersiveAudioRecorder";
import CompanionManager, { Companion } from "./CompanionManager";
import "./ChatModal.css";
import { useGlobalState } from "./GlobalStateContext";
import { getCompanionById, normalizeCompanionIds } from '@/lib/companions';
import { companionIdOf } from '@/lib/companions/access';
import {
  clearConversation,
  describeCompanionSwitch,
  loadConversation,
  saveConversation,
} from '@/lib/companions/conversations';
import useConfiguration from '../app/hooks/useConfiguration';
import { ResourceUploadModal } from './ResourceUploadModal';
import { parseResourceDescription, inferOfferingType } from '../lib/services/resourceParser';
import { EnhancedImmersiveRecorder } from './EnhancedImmersiveRecorder';
import {
  ChatAnswer,
  ChatTyping,
  ChatUserBubble,
  ChatWelcome,
  type ChatCompanionLite,
} from './ChatAnswer';
import { useKnowledgeGraph } from '../hooks/useKnowledgeGraph';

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

const FALLBACK_STARTER_PROMPTS = [
  "Plan an event",
  "Find something in the Loobrary",
  "Add something to the Loobrary",
];

const getIntroMessage = (
  activeCompanion: Companion | null,
  isAnonymous: boolean,
  pseudonym: string = '',
  isReturningUser: boolean = false
) => {
  // Use the pseudonym provided as prop, with empty string fallback
  const username = pseudonym || '';
  const userGreeting = username ? `Hey ${username}! ` : 'Hey! ';
  
  // If no active companion, return empty string
  if (!activeCompanion) {
    console.log("No active companion found, returning empty intro");
    return '';
  }
  
  // First-time user messages
  if (!isReturningUser) {
    switch (activeCompanion.id) {
      case 'logis':
        return `${userGreeting}Logis here. Give me a goal and I'll draft the plan.`;
      case 'harmoni':
        return `${userGreeting}Harmoni here. Let's take the temperature of the room, starting with you.`;
      case 'ash':
        return `${userGreeting}Ash here. Tell me what kind of people you want to meet, and I'll help you find them.`;
      case 'scout':
        return `${userGreeting}Scout here. Give me something to find and I'll bring back a shortlist.`;
      case 'nexus':
        return `${userGreeting}Nexus here. Tell me what you're working on and who you'd love to meet.`;
      case 'civis':
        return `${userGreeting}Civis here. What's the decision in front of your group? Let's weigh it fairly.`;
      default:
        return `${userGreeting}I'm Loob, the guide at the heart of the app. What would you like to do first?`;
    }
  }
  // Returning user messages - construct the greeting first
  else {
    switch (activeCompanion.id) {
      case 'logis':
        return `${userGreeting}Logis here. What should we plan or build today?`;
      case 'harmoni':
        return `${userGreeting}Harmoni here. How are you landing, and what needs a little calm?`;
      case 'ash':
        return `${userGreeting}Ash here. Who are your people today, and where are you looking?`;
      case 'scout':
        return `${userGreeting}Scout here. What should I research for you?`;
      case 'nexus':
        return `${userGreeting}Nexus here. Who or what are we trying to connect?`;
      case 'civis':
        return `${userGreeting}Civis here. What decision are we helping with?`;
      default:
        return `${userGreeting}Welcome back. What would you like to do today?`;
    }
  }
};

// Signature of a thread, used to avoid posting the same conversation twice.
function threadSignature(list: Array<{ id?: string; role?: string; content?: string }>): string {
  const parts: string[] = [];
  for (const m of list) {
    if (!m || typeof m.content !== 'string' || m.content.trim().length === 0) continue;
    parts.push(`${m.role}:${m.id}:${m.content.length}`);
  }
  return parts.join('|');
}

// Helper function to find a companion by ID
export const ChatModal = ({ onConfigureOpen, showModal }: ChatModalProps) => {
  const { 
    activeLoobricate, 
    userId, 
    activeCompanion: activeCompanionValue, 
    discoveredCompanions,
    hasChosenCompanion,
    isHydrated,
    setActiveCompanion, 
    isAnonymous, 
    pseudonym, 
    email, 
    phone, 
    connectedLoobricates,
    user
  } = useGlobalState();
  
  // Add logging to debug auth state
  useEffect(() => {
    console.log("Auth state in ChatModal:", {
      userId,
      pseudonym,
      isAnonymous,
      activeCompanionId: companionIdOf(activeCompanionValue)
    });
  }, [userId, pseudonym, isAnonymous, activeCompanionValue]);

  // Everyone in your circle, plus whoever is walking with you.
  const unlockedIds = useMemo(() => {
    const ids = new Set(normalizeCompanionIds(discoveredCompanions));
    const activeId = companionIdOf(activeCompanionValue);
    if (activeId) ids.add(activeId);
    return ids;
  }, [discoveredCompanions, activeCompanionValue]);

  // The one companion this chat talks to: the chosen companion, and only if they are
  // unlocked. While state loads this is null and the UI shows a loading state — it
  // never falls back to base Loob or to whoever else is on the roster.
  const resolvedCompanion = useMemo<Companion | null>(() => {
    if (!isHydrated) return null;
    const activeId = companionIdOf(activeCompanionValue);
    if (!activeId) return null;
    const canonical = getCompanionById(activeId);
    if (!canonical || canonical.isBaseCompanion) return null;
    if (!unlockedIds.has(canonical.id)) return null;
    return canonical as unknown as Companion;
  }, [isHydrated, activeCompanionValue, unlockedIds]);
  
  const { llm, showThinking } = useConfiguration();
  const [showCompanionManager, setShowCompanionManager] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const promptHandlerRef = useRef<((text: string) => Promise<void> | void) | null>(null);
  const [showResourceTooltip, setShowResourceTooltip] = useState(false);
  const [showResourceModal, setShowResourceModal] = useState(false);
  const [resourceData, setResourceData] = useState<ResourceData | null>(null);
  const [showImmersiveRecorder, setShowImmersiveRecorder] = useState(false);
  const audioButtonRef = useRef<HTMLDivElement>(null);
  
  // Add these new state variables
  const [showEnhancedRecorder, setShowEnhancedRecorder] = useState(false);
  const [memoryCreated, setMemoryCreated] = useState<MemoryData | null>(null);

  // A failed send keeps the message on screen with a visible error and a retry.
  const [chatError, setChatError] = useState<{ text: string | null } | null>(null);
  const lastSentRef = useRef<string>('');

  // Composer dictation: record, transcribe, drop the words in the box to check.
  const [dictationState, setDictationState] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [dictationError, setDictationError] = useState<string | null>(null);
  const dictationRecorderRef = useRef<MediaRecorder | null>(null);
  const dictationChunksRef = useRef<Blob[]>([]);
  const dictationStreamRef = useRef<MediaStream | null>(null);

  // Update the useChat implementation with proper types and configuration
  const { 
    append: originalAppend, 
    messages: originalMessages, 
    input, 
    handleInputChange, 
    handleSubmit, 
    isLoading, 
    setMessages,
    error
  } = useChat({
    api: '/api/chat',
    body: {
      userId: userId || 'anonymous',
      connectedLoobricates: activeLoobricate ? [activeLoobricate.id] : [],
      companion: resolvedCompanion,
      contextPath: resolvedCompanion?.contextPath,
      llm: llm
    },
    id: resolvedCompanion?.id ?? 'awaiting-companion',
    onError: (error) => {
      console.error('Chat error:', error);
      // The chat library drops the message that failed. Put it back so the
      // person sees what they said and can try again, and keep a visible note
      // instead of silently returning to the greeting.
      const failedText = lastSentRef.current;
      setChatError({ text: failedText || null });
      setShowIntroMessage(false);
      if (failedText) {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === 'user' && last.content === failedText) return prev;
          return [...prev, { id: `failed-${Date.now()}`, role: 'user', content: failedText }];
        });
      }
    },
    onFinish: (message) => {
      console.log('Chat finished:', message);
    },
    onResponse: (response) => {
      console.log('Chat response:', response);
    }
  });
  
  // Create a typed wrapper for append function
  const append = useCallback((message: ExtendedChatMessage) => {
    originalAppend(message);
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

  const { isReady: isKgReady, addMemory, queryMemories, getInsights } = useKnowledgeGraph(userId || '');
  
  // Use a more efficient scrollToBottom implementation
  const scrollToBottom = useCallback(() => {
    if (messagesContainerRef.current) {
      const container = messagesContainerRef.current;
      // Use requestAnimationFrame for smoother scrolling
      requestAnimationFrame(() => {
        // Use a smoother scroll with behavior: smooth for a better UX
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth'
        });
        setShowScrollButton(false);
      });
    }
  }, []);

  // Track the visual viewport so the mobile composer always sits above the
  // keyboard and the app's bottom navigation. Modern browsers expose the real
  // visible height on visualViewport; fall back to innerHeight.
  useEffect(() => {
    const root = document.documentElement;

    const updateViewportHeight = () => {
      const vv = window.visualViewport;
      const visibleHeight = Math.max(1, Math.round(vv?.height || window.innerHeight));
      const visibleTop = Math.max(0, Math.round(vv?.offsetTop || 0));
      const keyboardOpen = window.innerHeight - visibleHeight > 120;
      root.style.setProperty('--visible-height', `${visibleHeight}px`);
      root.style.setProperty('--visible-top', `${visibleTop}px`);
      root.style.setProperty('--vh', `${visibleHeight * 0.01}px`);
      document.body.classList.toggle('chat-keyboard-open', keyboardOpen);
    };

    updateViewportHeight();
    window.addEventListener('resize', updateViewportHeight);
    window.addEventListener('orientationchange', updateViewportHeight);
    window.visualViewport?.addEventListener('resize', updateViewportHeight);
    window.visualViewport?.addEventListener('scroll', updateViewportHeight);

    document.body.classList.add('in-chat-view');
    const appLayout = document.querySelector('.app-layout');
    if (appLayout) appLayout.classList.add('chat-active');

    return () => {
      document.body.classList.remove('in-chat-view');
      document.body.classList.remove('chat-keyboard-open');
      if (appLayout) appLayout.classList.remove('chat-active');
      window.removeEventListener('resize', updateViewportHeight);
      window.removeEventListener('orientationchange', updateViewportHeight);
      window.visualViewport?.removeEventListener('resize', updateViewportHeight);
      window.visualViewport?.removeEventListener('scroll', updateViewportHeight);
    };
  }, []);

  // Additional effect to ensure proper focus management for screen readers
  useEffect(() => {
    // When new messages arrive, ensure the latest message is announced for screen readers
    if (messages.length > 0 && latestMessageRef.current) {
      // Optional: add aria-live attributes dynamically for screen reader announcements
      latestMessageRef.current.setAttribute('aria-live', 'polite');
    }
  }, [messages]);

  // Each companion keeps its own conversation. On a switch the thread we are leaving is
  // saved under that companion, and the new companion's thread (or a clean greeting)
  // loads — so nothing is silently lost and no history bleeds across companions.
  const storage = typeof window !== 'undefined' ? window.localStorage : null;
  const conversationScope = isAnonymous || !userId ? 'guest' : String(userId);
  const messagesRef = useRef<ExtendedChatMessage[]>([]);
  messagesRef.current = messages;
  const lastConversationRef = useRef<{ scope: string; companionId: string } | null>(null);
  const pendingLoadedThreadRef = useRef<unknown[] | null>(null);
  const hasHistoryForCompanionRef = useRef(false);
  const [conversationNotice, setConversationNotice] = useState<{
    headline: string;
    detail: string;
    greeting?: string | null;
  } | null>(null);

  useEffect(() => {
    const companionId = resolvedCompanion?.id ?? null;
    const previous = lastConversationRef.current;

    if (previous && (previous.companionId !== companionId || previous.scope !== conversationScope)) {
      saveConversation(storage, previous.scope, previous.companionId, messagesRef.current);
    }
    if (!companionId) return;
    if (
      previous &&
      previous.companionId === companionId &&
      previous.scope === conversationScope
    ) {
      return;
    }

    lastConversationRef.current = { scope: conversationScope, companionId };
    const saved = loadConversation(storage, conversationScope, companionId);
    hasHistoryForCompanionRef.current = saved.length > 0;
    const loaded: Message[] = saved.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
    }));
    pendingLoadedThreadRef.current = loaded;
    setMessages(loaded);
    setShowIntroMessage(true);
  }, [resolvedCompanion?.id, conversationScope, storage, setMessages]);

  // Keep the active companion's thread saved as it grows.
  useEffect(() => {
    if (!resolvedCompanion) return;
    if (pendingLoadedThreadRef.current !== null) return;
    const current = lastConversationRef.current;
    if (!current) return;
    if (current.companionId !== resolvedCompanion.id || current.scope !== conversationScope) return;
    saveConversation(storage, current.scope, current.companionId, messages);
  }, [messages, resolvedCompanion, conversationScope, storage]);

  // Once the loaded thread is in place, normal persistence resumes.
  useEffect(() => {
    if (pendingLoadedThreadRef.current !== null && messages === pendingLoadedThreadRef.current) {
      pendingLoadedThreadRef.current = null;
    }
  }, [messages]);

  // Signed-in accounts keep one thread per companion on the server, keyed to the
  // server session: it survives a reload, a new browser and a new sign-in. Guests
  // stay local only. A different account on this browser never sees this thread
  // because the server only answers the session that owns it.
  const serverScope = !isAnonymous && userId ? String(userId) : null;
  const serverLoadedRef = useRef<string | null>(null);
  const serverSyncedRef = useRef<{ key: string; signature: string }>({ key: '', signature: '' });

  useEffect(() => {
    if (!resolvedCompanion || !serverScope) return;
    const companionId = resolvedCompanion.id;
    const key = `${serverScope}::${companionId}`;
    if (serverLoadedRef.current === key) return;
    serverLoadedRef.current = key;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/chat/history?companion=${encodeURIComponent(companionId)}`, {
          credentials: 'include',
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data = await res.json().catch(() => null);
        if (cancelled || !data || data.signedIn === false) return;
        const serverMessages: Array<{ id: string; role: 'user' | 'assistant'; content: string }> =
          Array.isArray(data.messages) ? data.messages : [];
        if (serverMessages.length > 0) {
          const loaded: Message[] = serverMessages.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
          }));
          pendingLoadedThreadRef.current = loaded;
          hasHistoryForCompanionRef.current = true;
          serverSyncedRef.current = { key, signature: threadSignature(loaded) };
          setMessages(loaded);
          setShowIntroMessage(true);
          return;
        }
        // Server has nothing yet: carry this browser's thread up on first sign-in.
        const local = loadConversation(storage, conversationScope, companionId);
        if (local.length > 0) {
          const posted = await fetch('/api/chat/history', {
            method: 'POST',
            credentials: 'include',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ companion: companionId, messages: local }),
          });
          if (posted.ok) {
            serverSyncedRef.current = { key, signature: threadSignature(local) };
          }
        }
      } catch (error) {
        // Offline or a server hiccup: the browser thread stays on screen.
        console.warn('Chat history load failed, keeping the local thread', error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resolvedCompanion?.id, serverScope, conversationScope, storage, setMessages]);

  // Push the signed-in thread to the server as it grows (debounced).
  useEffect(() => {
    if (!resolvedCompanion || !serverScope) return;
    if (pendingLoadedThreadRef.current !== null || isLoading) return;
    const current = lastConversationRef.current;
    if (!current) return;
    if (current.companionId !== resolvedCompanion.id || current.scope !== conversationScope) return;
    const outgoing = messages
      .filter(
        (m) =>
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim().length > 0
      )
      .map((m, index) => ({
        id: typeof m.id === 'string' && m.id ? m.id : `${m.role}-${index}`,
        role: m.role,
        content: m.content,
      }));
    if (outgoing.length === 0) return;
    const key = `${serverScope}::${resolvedCompanion.id}`;
    const signature = threadSignature(outgoing);
    if (serverSyncedRef.current.key === key && serverSyncedRef.current.signature === signature) return;
    const companionId = resolvedCompanion.id;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/chat/history', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ companion: companionId, messages: outgoing }),
        });
        if (res.ok) serverSyncedRef.current = { key, signature };
      } catch (error) {
        console.warn('Chat history save failed', error);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [messages, resolvedCompanion, serverScope, conversationScope, isLoading]);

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

  // Use a memoized version of handleScroll
  const handleScroll = useCallback(() => {
    if (messagesContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current;
      // Show scroll button only when user has scrolled up significantly
      const isScrolledUp = scrollHeight - scrollTop - clientHeight > 150;
      setShowScrollButton(isScrolledUp);
    }
  }, []);

  // Add a more efficient debounced scroll handler
  const debouncedScroll = useCallback(
    (() => {
      let timeout: NodeJS.Timeout;
      return () => {
        clearTimeout(timeout);
        timeout = setTimeout(handleScroll, 100);
      };
    })(),
    [handleScroll]
  );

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
      // Use the debounced scroll handler for better performance
      container.addEventListener('scroll', debouncedScroll);
      return () => container.removeEventListener('scroll', debouncedScroll);
    }
  }, [debouncedScroll]);

  // Add a function to prevent scroll propagation
  const preventScrollPropagation = useCallback((e: React.TouchEvent) => {
    // Check if we're at the top or bottom boundary
    const container = messagesContainerRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const isAtTop = scrollTop <= 0;
    const isAtBottom = scrollTop + clientHeight >= scrollHeight;

    // If we're at a boundary and trying to scroll further in that direction, prevent it
    if ((isAtTop && e.touches[0].clientY > 0) || 
        (isAtBottom && e.touches[0].clientY < 0)) {
      e.stopPropagation();
    }
  }, []);

  // Monitor chat messages for resource upload trigger
  useEffect(() => {
    if (messages.length > 0) {
      const lastMessage = messages[messages.length - 1];
      const isBaseLoob = !resolvedCompanion || resolvedCompanion.isBaseCompanion;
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
  }, [messages, resolvedCompanion]);

  const inputDisabled = isProcessing || isRecording || !resolvedCompanion;

  const resetComposer = useCallback(() => {
    handleInputChange({ target: { value: "" } } as React.ChangeEvent<HTMLTextAreaElement>);
  }, [handleInputChange]);

  const handleSend = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim() || inputDisabled) return;

    setConversationNotice(null);
    setChatError(null);
    lastSentRef.current = input.trim();
    handleSubmit(e);
    resetComposer();
    setShowIntroMessage(false);
    setTimeout(scrollToBottom, 100);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!input.trim() || inputDisabled) return;
      setConversationNotice(null);
      setChatError(null);
      lastSentRef.current = input.trim();
      handleSubmit({ preventDefault: () => {} } as React.FormEvent<HTMLFormElement>);
      resetComposer();
      setShowIntroMessage(false);
      setTimeout(scrollToBottom, 100);
    }
  };

  // Try the failed message again: drop the error note and resend the same words.
  const retryLastSend = () => {
    const text = chatError?.text?.trim();
    setChatError(null);
    if (!text || inputDisabled || !resolvedCompanion) return;
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === 'user' && last.content === text) return prev.slice(0, -1);
      return prev;
    });
    window.setTimeout(() => {
      lastSentRef.current = text;
      append({ role: 'user', content: text });
      setShowIntroMessage(false);
      setTimeout(scrollToBottom, 100);
    }, 0);
  };

  const handleMicClick = () => {
    if (dictationState === 'recording') stopDictation();
    else if (dictationState === 'idle') void startDictation();
  };

  const stopDictationStream = () => {
    dictationStreamRef.current?.getTracks().forEach((track) => track.stop());
    dictationStreamRef.current = null;
  };

  const startDictation = async () => {
    setDictationError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setDictationError('This browser cannot record audio. Type your message instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      dictationStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      dictationChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) dictationChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stopDictationStream();
        const blob = new Blob(dictationChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        dictationChunksRef.current = [];
        void transcribeDictation(blob);
      };
      dictationRecorderRef.current = recorder;
      recorder.start();
      setDictationState('recording');
    } catch (error: any) {
      stopDictationStream();
      setDictationState('idle');
      const name = error?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
        setDictationError(
          'Microphone access is off. Allow the microphone for this site in your browser, then try again.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setDictationError('No microphone found. Plug one in, or type your message instead.');
      } else {
        setDictationError('Could not start recording. Try again, or type your message instead.');
      }
    }
  };

  const stopDictation = () => {
    const recorder = dictationRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      setDictationState('transcribing');
      recorder.stop();
    }
  };

  const transcribeDictation = async (blob: Blob) => {
    try {
      setDictationState('transcribing');
      const form = new FormData();
      form.append('audio', blob, 'dictation.webm');
      const res = await fetch('/api/transcribe', { method: 'POST', body: form });
      if (!res.ok) throw new Error(`Transcription failed with ${res.status}`);
      const data = await res.json().catch(() => null);
      const text = typeof data?.transcription === 'string' ? data.transcription.trim() : '';
      if (!text) {
        setDictationError('I could not hear any words. Try again, or type your message.');
        return;
      }
      const next = input.trim() ? `${input.trim()} ${text}` : text;
      handleInputChange({ target: { value: next } } as React.ChangeEvent<HTMLTextAreaElement>);
      window.setTimeout(() => composerRef.current?.focus(), 0);
    } catch (error) {
      console.error('Dictation failed', error);
      setDictationError('Could not turn that into text. Try again, or type your message.');
    } finally {
      setDictationState('idle');
    }
  };

  const handleNewChat = () => {
    // Starting a new chat only clears the conversation with the companion you are
    // walking with; other companions keep their threads.
    if (resolvedCompanion) {
      clearConversation(storage, conversationScope, resolvedCompanion.id);
      if (serverScope) {
        const companionId = resolvedCompanion.id;
        serverSyncedRef.current = { key: `${serverScope}::${companionId}`, signature: '' };
        fetch(`/api/chat/history?companion=${encodeURIComponent(companionId)}`, {
          method: 'DELETE',
          credentials: 'include',
        }).catch(() => {
          // The local thread is already cleared; the server copy is retried on the next exchange.
        });
      }
    }
    pendingLoadedThreadRef.current = null;
    setMessages([]);
    setConversationNotice(null);
    setShowIntroMessage(true);
    resetComposer();
    setShowScrollButton(false);
    window.setTimeout(() => composerRef.current?.focus(), 0);
  };

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [input]);

  // Enhanced function to get contextual memories for the AI
  const getContextualMemories = async (query: string): Promise<string> => {
    try {
      if (!isKgReady || !user?.userId) {
        // Fallback to existing memory retrieval logic
        return '';
      }
      
      // Query the knowledge graph for relevant memories
      const relevantMemories = await queryMemories(query, 5);
      
      if (!relevantMemories || relevantMemories.length === 0) {
        return '';
      }
      
      // Format memories for the AI context
      const formattedMemories = relevantMemories
        .map((memory: any) => {
          const date = new Date(memory.timestamp).toLocaleString();
          return `[Memory from ${date}]: ${memory.content}`;
        })
        .join('\n\n');
      
      return `
Here are some relevant memories that might help with your response:

${formattedMemories}
`;
    } catch (error) {
      console.error('Error retrieving contextual memories:', error);
      return '';
    }
  };
  
  // Enhanced function to generate insights from the knowledge graph
  const generateMemoryInsights = async (context: string): Promise<string> => {
    try {
      if (!isKgReady || !user?.userId) {
        return '';
      }
      
      const insights = await getInsights(context);
      
      if (!insights || insights.length === 0) {
        return '';
      }
      
      return `
Based on the user's memory graph, here are some insights that might be relevant:

${insights.join('\n')}
`;
    } catch (error) {
      console.error('Error generating memory insights:', error);
      return '';
    }
  };
  
  // Update the handlePrompt function to include knowledge graph context
  const handlePrompt = async (text: string) => {
    // Never send a prompt while state is loading or no owned companion is chosen.
    if (!resolvedCompanion) return;
    setConversationNotice(null);
    setChatError(null);
    lastSentRef.current = text;
    setShowIntroMessage(false);
      
    // Copy current messages including the new user message
    const updatedMessages = [...messages, { role: 'user', content: text, id: Date.now().toString() }];

    // Add the user's message
    append({
      role: 'user',
      content: text,
    });

    setTimeout(scrollToBottom, 100);

    try {
      // Get contextual memories from knowledge graph
      let memoryContext = '';
      let insightsContext = '';
      
      if (isKgReady) {
        memoryContext = await getContextualMemories(text);
        insightsContext = await generateMemoryInsights(text);
      }
      
      // Add contextual information to the prompt if available
      let messagesWithContext = [...updatedMessages];
      
      if (memoryContext) {
        // Add memory context to the system message instead of the user prompt
        // This keeps the original user message clean
        const systemMessageWithContext = {
          role: 'system' as const,
          content: `${memoryContext}\n\n${insightsContext}\n\nPlease use this contextual information when relevant to your response.`,
          id: `system-context-${Date.now()}`
        };
        
        // Add the system message with context before the user message
        messagesWithContext.splice(-1, 0, systemMessageWithContext);
      }
      
      // Continue with the original API call logic using messagesWithContext
      // You may need to modify your existing API call to use messagesWithContext
    } catch (error) {
      console.error("Error in chat:", error);
      if (error instanceof Error) {
        // Handle error appropriately based on your existing error handling
        console.error("Chat error:", error.message);
      }
      setIsProcessing(false);
    }
  };

  // Other surfaces can hand a companion prompt to chat through loob:chat-prompt.
  // The prompt always goes to the companion currently walking with this person —
  // handlePrompt drops it unless that companion is loaded and owned.
  promptHandlerRef.current = handlePrompt;

  useEffect(() => {
    const onChatPrompt = (event: Event) => {
      const text = (event as CustomEvent<string>).detail;
      if (typeof text !== 'string' || !text.trim()) return;
      setShowIntroMessage(false);
      void promptHandlerRef.current?.(text.trim());
    };
    window.addEventListener('loob:chat-prompt', onChatPrompt);
    return () => window.removeEventListener('loob:chat-prompt', onChatPrompt);
  }, []);

  const handleResourceUploadFlow = async (message: string) => {
    // Only allow resource upload flow for base Loob and logged-in users
    const isBaseLoob = !resolvedCompanion || resolvedCompanion.isBaseCompanion;
    if (!isBaseLoob || isAnonymous) {
      return false;
    }

    if (!resourceUpload.isInProgress) {
      // Only start flow if we're already in a resource context
      if (message.toLowerCase().includes('venue') || 
          message.toLowerCase().includes('space') ||
          message.toLowerCase().includes('gear') || 
          message.toLowerCase().includes('skill') ||
          message.toLowerCase().includes('talent')) {
        setResourceUpload({
          isInProgress: true,
          currentStep: 'type',
          collectedData: {}
        });
        append({
          role: 'assistant',
          content: "I'll help you add to the Loobrary. Is it a space, gear or a skill?\n\n" +
                  "**Space** (a venue or room)\n" +
                  "**Gear** (things you can lend)\n" +
                  "**Skill** (like a DJ or a dancer)"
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
        } else if (
          lowerMessage.includes('skill') ||
          lowerMessage.includes('talent') ||
          lowerMessage.includes('service') ||
          lowerMessage.includes('dj') ||
          lowerMessage.includes('dancer')
        ) {
          offeringType = 'talent';
        }

        if (offeringType) {
          setResourceUpload(prev => ({
            ...prev,
            currentStep: 'title',
            collectedData: { ...prev.collectedData, offeringType }
          }));
          const typeLabel = offeringType === 'venue' ? 'space' : offeringType === 'talent' ? 'skill' : 'gear';
          append({
            role: 'assistant',
            content: `Great! What would you like to title this ${typeLabel}?`
          });
        } else {
          append({
            role: 'assistant',
            content: "Please choose one of the following:\n\n" +
                    "**Space** (a venue or room)\n" +
                    "**Gear** (things you can lend)\n" +
                    "**Skill** (like a DJ or a dancer)"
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

  // Add the MAX_RETRIES constant at the top of the file
  const MAX_RETRIES = 2;
  // Add MAX_CHUNK_SIZE constant
  const MAX_CHUNK_SIZE = 20 * 1024 * 1024; // 20MB chunks (leaving buffer for Whisper API's 25MB limit)

  // Handle audio upload with retry logic
  const handleAudioUpload = async (audioBlob: Blob, retryCount = 0) => {
    setIsProcessing(true);
    
    try {
      const sessionId = `session-${Date.now()}`; // Unique ID for this recording session
      
      // Check if we need to split the audio (for large recordings)
      if (audioBlob.size > MAX_CHUNK_SIZE) {
        console.log(`Large audio detected (${audioBlob.size} bytes), processing in chunks`);
        return await handleLargeAudioUpload(audioBlob, sessionId, retryCount);
      }
      
      // For smaller recordings, process as a single file
      // Create a filename with date and device info
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      
      // Get appropriate extension based on mime type
      const extension = audioBlob.type === 'audio/webm' ? 'webm' :
                       audioBlob.type === 'audio/mp4' || audioBlob.type === 'video/mp4' ? 'm4a' :
                       audioBlob.type === 'audio/wav' ? 'wav' :
                       audioBlob.type === 'audio/ogg' ? 'ogg' :
                       isIOS ? 'm4a' : 'webm';
      
      const filename = `audio_${timestamp}.${extension}`;
      
      // Log upload details
      console.log('Uploading audio:', {
        size: audioBlob.size,
        type: audioBlob.type || (isIOS ? 'audio/mp4' : 'audio/webm'),
        filename,
        sessionId
      });
      
      // We won't add a temporary message that needs to be removed to avoid typing issues
      // Just set the processing state and let the UI show progress
      
      const formData = new FormData();
      
      // Ensure the blob has the correct type - create a new blob to enforce this
      const processedBlob = new Blob([audioBlob], { 
        type: audioBlob.type || (isIOS ? 'audio/mp4' : 'audio/webm') 
      });
      
      // Add file and metadata to the form
      formData.append("audio", processedBlob, filename);
      formData.append("sessionId", sessionId);
      formData.append("chunkIndex", "0");
      formData.append("totalChunks", "1");
      formData.append("deviceInfo", isIOS ? 'iOS' : 'desktop');
      formData.append("mimeType", processedBlob.type);
      formData.append("fileSize", processedBlob.size.toString());
      
      // Store the original blob in case we need to retry
      const originalBlob = audioBlob;
      
      // Setup timeout for the fetch operation - client-side timeout
      const fetchTimeoutMs = 45000; // 45 seconds client-side timeout
      
      // Create a controller to abort the fetch if needed
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), fetchTimeoutMs);
      
      try {
        // Make the API request with abort controller
        const response = await fetch("/api/transcribe", {
          method: "POST",
          body: formData,
          signal: controller.signal
        });
      
        // Clear the timeout since we got a response
        clearTimeout(timeoutId);

        // Handle API errors
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
                  
          // Retry logic for server errors
          if ((response.status === 404 || response.status === 500 || response.status === 408) && retryCount < MAX_RETRIES) {
            console.log(`Transcription failed with status ${response.status}, retrying (${retryCount + 1}/${MAX_RETRIES})...`);
            
            // Wait before retrying (longer for each retry)
            await new Promise(resolve => setTimeout(resolve, 1000 * (retryCount + 1)));
            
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

        // Parse the response
        let data;
        try {
          data = await response.json();
        } catch (e) {
          console.error('Failed to parse response:', e);
          throw new Error('Failed to parse server response');
        }
        
        // Validate the response
        if (!data.transcription) {
          throw new Error('No transcription received from server');
        }
        
        console.log('Transcription successful:', {
          model: data.meta?.model || 'unknown',
          transcriptionLength: data.transcription.length,
          processingTime: data.meta?.processingTimeMs || 'unknown'
        });
        
        // First, add the transcribed text as a user message
        append({
          role: "user",
          content: data.transcription
        });
        
        // Then, let the AI respond to it (this will trigger the chat processing)
        handlePrompt(data.transcription);
      } catch (fetchError: unknown) {
        // Handle AbortController timeout specifically
        if (fetchError && typeof fetchError === 'object' && 'name' in fetchError && fetchError.name === 'AbortError') {
          console.error('Fetch request timed out after', fetchTimeoutMs/1000, 'seconds');
          throw new Error('Transcription request timed out. The server is taking too long to respond.');
        }
        throw fetchError; // Re-throw other fetch errors to be handled by the outer catch
      }
    } catch (error: any) {
      console.error("Error uploading audio:", error);
      
      // Explicitly check for timeout errors
      const isTimeoutError = error.message.includes('timed out') || 
                           error.name === 'AbortError' ||
                           error.message.includes('408');
      
      // Get a user-friendly error message
      const errorMessage = isTimeoutError ? 
        "The transcription is taking longer than expected. Please try a shorter recording or try again later." :
        getTranscriptionErrorMessage(error.message, retryCount);
      
      // Show error to user - use append to add as an assistant message
      append({
        role: "assistant",
        content: errorMessage
      });
      
      // Offer a manual retry after max retries
      if (retryCount >= MAX_RETRIES && audioBlob) {
        // Add a small delay so the error message appears first
        setTimeout(() => {
          const retryMessageId = `retry-${Date.now()}`;
          
          setRetryTranscription({
            messageId: retryMessageId,
            retry: () => handleAudioUpload(audioBlob, 0)
          });
          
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
  
  // Add a new function to handle resource audio uploads
  const handleResourceAudioUpload = async (audioBlob: Blob, retryCount = 0) => {
    setIsProcessing(true);
    
    try {
      const sessionId = `resource-${Date.now()}`;
      
      // Create a filename with date for resource audio
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      
      // Determine the appropriate extension
      const extension = audioBlob.type === 'audio/webm' ? 'webm' :
                        audioBlob.type === 'audio/mp4' || audioBlob.type === 'video/mp4' ? 'm4a' :
                        audioBlob.type === 'audio/wav' ? 'wav' :
                        audioBlob.type === 'audio/ogg' ? 'ogg' :
                        isIOS ? 'm4a' : 'webm';
                        
      const filename = `resource_audio_${timestamp}.${extension}`;
      
      // We won't add a temporary message that needs to be removed to avoid typing issues
      // Just set the processing state and let the UI show progress
      
      // Create FormData for the upload
      const formData = new FormData();
      const processedBlob = new Blob([audioBlob], { 
        type: audioBlob.type || (isIOS ? 'audio/mp4' : 'audio/webm') 
      });
      
      // Log upload details
      console.log('Uploading resource audio:', {
        size: processedBlob.size,
        type: processedBlob.type,
        filename,
        sessionId
      });
      
      formData.append("audio", processedBlob, filename);
      formData.append("sessionId", sessionId);
      formData.append("isResource", "true"); // Flag that this is for resource description
      formData.append("deviceInfo", isIOS ? 'iOS' : 'desktop');
      formData.append("mimeType", processedBlob.type);
      formData.append("fileSize", processedBlob.size.toString());
      formData.append("chunkIndex", "0");
      formData.append("totalChunks", "1");
      
      // Store the original blob in case we need to retry
      const originalBlob = audioBlob;
      
      // Setup timeout for the fetch operation
      const fetchTimeoutMs = 45000; // 45 seconds client-side timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), fetchTimeoutMs);
      
      try {
        // Upload the audio for transcription with abort signal
        const response = await fetch("/api/transcribe", {
          method: "POST",
          body: formData,
          signal: controller.signal
        });
        
        // Clear timeout since we got a response
        clearTimeout(timeoutId);
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          
          // Handle retries for resource audio
          if ((response.status === 404 || response.status === 500 || response.status === 408) && retryCount < MAX_RETRIES) {
            console.log(`Resource transcription failed with status ${response.status}, retrying (${retryCount + 1}/${MAX_RETRIES})...`);
            
            // Wait before retry
            await new Promise(resolve => setTimeout(resolve, 1000 * (retryCount + 1)));
            setIsProcessing(false);
            
            // Retry with incremented count
            return handleResourceAudioUpload(originalBlob, retryCount + 1);
          }
          
          throw new Error(errorData.error || errorData.details || `Server responded with ${response.status}`);
        }
        
        // Parse the transcription
        const data = await response.json();
        
        if (!data.transcription) {
          throw new Error('No transcription received from server for resource description');
        }
        
        console.log('Resource transcription successful:', {
          model: data.meta?.model || 'unknown',
          transcriptionLength: data.transcription.length,
          processingTime: data.meta?.processingTimeMs || 'unknown'
        });
        
        // Start the resource upload flow with the transcribed content
        await handleResourceUploadFlow(data.transcription);
      } catch (fetchError: unknown) {
        // Handle AbortController timeout specifically
        if (fetchError && typeof fetchError === 'object' && 'name' in fetchError && fetchError.name === 'AbortError') {
          console.error('Fetch request timed out after', fetchTimeoutMs/1000, 'seconds');
          throw new Error('Resource transcription request timed out. Please try a shorter recording.');
        }
        throw fetchError; // Re-throw other fetch errors
      }
    } catch (error: any) {
      console.error("Error processing resource audio:", error);
      
      // Check for timeout errors
      const isTimeoutError = error.message.includes('timed out') || 
                           error.name === 'AbortError' ||
                           error.message.includes('408');
      
      // Get a user-friendly error message
      const errorMessage = isTimeoutError ? 
        "The resource transcription is taking longer than expected. Please try a shorter recording or try again later." :
        getTranscriptionErrorMessage(error.message, retryCount);
      
      // Show error to user
      append({
        role: "assistant",
        content: errorMessage
      });
      
      // Offer a manual retry after max retries
      if (retryCount >= MAX_RETRIES && audioBlob) {
        setTimeout(() => {
          const retryMessageId = `retry-resource-${Date.now()}`;
          
          setRetryTranscription({
            messageId: retryMessageId,
            retry: () => handleResourceAudioUpload(audioBlob, 0)
          });
          
          append({
            role: "assistant",
            content: `Would you like to try transcribing your resource description again? If so, click the retry button below.\n\n<retry-button id="${retryMessageId}">Retry Resource Transcription</retry-button>`
          });
        }, 500);
      }
    } finally {
      setIsProcessing(false);
    }
  };
  
  // Helper function to handle large audio uploads by splitting into chunks
  const handleLargeAudioUpload = async (audioBlob: Blob, sessionId: string, retryCount = 0) => {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    
    try {
      // Calculate how many chunks we need
      const totalChunks = Math.ceil(audioBlob.size / MAX_CHUNK_SIZE);
      console.log(`Splitting large audio (${audioBlob.size} bytes) into ${totalChunks} chunks`);
      
      // Process each chunk sequentially
      let fullTranscription = '';
      
      for (let i = 0; i < totalChunks; i++) {
        // Extract the chunk from the original blob
        const start = i * MAX_CHUNK_SIZE;
        const end = Math.min(start + MAX_CHUNK_SIZE, audioBlob.size);
        const chunkBlob = audioBlob.slice(start, end, audioBlob.type || (isIOS ? 'audio/mp4' : 'audio/webm'));
        
        console.log(`Processing chunk ${i+1}/${totalChunks} (${chunkBlob.size} bytes)`);
        
        // Create form data for this chunk
        const formData = new FormData();
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const extension = audioBlob.type === 'audio/webm' ? 'webm' :
                         audioBlob.type === 'audio/mp4' || audioBlob.type === 'video/mp4' ? 'm4a' :
                         audioBlob.type === 'audio/wav' ? 'wav' :
                         audioBlob.type === 'audio/ogg' ? 'ogg' :
                         isIOS ? 'm4a' : 'webm';
        
        const filename = `audio_${timestamp}_chunk${i+1}.${extension}`;
        
        formData.append("audio", chunkBlob, filename);
        formData.append("sessionId", sessionId);
        formData.append("chunkIndex", i.toString());
        formData.append("totalChunks", totalChunks.toString());
        
        // Send this chunk for transcription
        const response = await fetch("/api/transcribe", {
          method: "POST",
          body: formData,
        });
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(
            `Chunk ${i+1}/${totalChunks} failed: ${errorData.error || response.status}`
          );
        }
        
        const data = await response.json();
        
        if (!data.transcription) {
          throw new Error(`No transcription received for chunk ${i+1}/${totalChunks}`);
        }
        
        // Append this chunk's transcription to the full result
        // Add a space between chunks to prevent words from running together
        fullTranscription += (fullTranscription ? ' ' : '') + data.transcription;
        
        console.log(`Chunk ${i+1}/${totalChunks} processed successfully`);
        
        // For the first chunk, show a progress indicator to the user
        if (i === 0 && totalChunks > 1) {
          append({
            role: "assistant",
            content: `Processing your audio (${i+1}/${totalChunks})...`
          });
        }
      }
      
      console.log('Full transcription complete', {
        totalChunks,
        transcriptionLength: fullTranscription.length
      });
      
      // Process the complete transcription
      handlePrompt(fullTranscription);
      
    } catch (error: any) {
      console.error("Error processing large audio:", error);
      
      // Show error and retry option
      const errorMessage = getTranscriptionErrorMessage(
        `Error with large audio: ${error.message}`, 
        retryCount
      );
      
      append({
        role: "assistant",
        content: errorMessage
      });
      
      // Offer manual retry
      if (retryCount < 2) {
        setTimeout(() => {
          const retryMessageId = `retry-${Date.now()}`;
          
          setRetryTranscription({
            messageId: retryMessageId,
            retry: () => handleAudioUpload(audioBlob, retryCount + 1)
          });
          
          append({
            role: "assistant",
            content: `Would you like to try transcribing your message again? This is a large audio file (${Math.round(audioBlob.size/1024/1024)}MB) which may take longer to process.\n\n<retry-button id="${retryMessageId}">Retry Transcription</retry-button>`
          });
        }, 500);
      }
    }
  };

  // Helper to get a user-friendly error message
  const getTranscriptionErrorMessage = (errorMessage: string, retryCount: number): string => {
    // Check for specific error messages and provide user-friendly responses
    
    // Check for quota errors first
    if (errorMessage.includes('quota') || 
        errorMessage.includes('usage limit') || 
        errorMessage.includes('429')) {
      return "The voice transcription service is currently unavailable due to usage limits. Please type your message instead.";
    }
    
    // Audio file issues
    if (errorMessage.includes('No audio file received') || errorMessage.includes('empty file')) {
      return "I couldn't receive your audio recording. Please try again.";
    } 
    
    // Format issues
    else if (errorMessage.includes('format') || errorMessage.includes('codec') || errorMessage.includes('unsupported')) {
      return "There was an issue with the audio format. Please try again with a different recording setting.";
    } 
    
    // Size issues
    else if (errorMessage.includes('too large') || errorMessage.includes('25MB')) {
      return "Your recording is too large for me to process. Please try a shorter message (under 5 minutes).";
    } 
    
    // API errors
    else if (errorMessage.includes('exceeded your quota') || errorMessage.includes('API quota')) {
      return "I've reached my transcription limit for now. Please try typing your message instead.";
    } 
    
    // Auth errors
    else if (errorMessage.includes('API key') || errorMessage.includes('403') || errorMessage.includes('401')) {
      return "I don't have permission to access the transcription service right now. Please try typing your message.";
    } 
    
    // Processing errors
    else if (errorMessage.includes('failed to parse') || errorMessage.includes('processing')) {
      return "There was a problem processing your recording. Please try again with a clearer recording.";
    } 
    
    // Server errors
    else if (errorMessage.includes('500') || errorMessage.includes('502') || errorMessage.includes('503')) {
      return "The transcription service is having issues right now. Please try again in a few moments.";
    }
    
    // iOS-specific errors
    else if (errorMessage.includes('iOS') || errorMessage.includes('Safari')) {
      return "There might be an issue with recording on your iOS device. Please try again using the microphone button.";
    }
    
    // Multiple retry failures
    else if (retryCount >= 2) {
      return "I've tried multiple times but am still having trouble understanding your recording. Would you mind typing your message instead?";
    } 
    
    // Generic fallback
    else {
      return "I'm having trouble processing your voice message. You can try again with a clearer recording or type your message instead.";
    }
  };

  // Function to handle the retry action when clicked
  const handleTranscriptionRetry = (messageId: string) => {
    if (retryTranscription && retryTranscription.messageId === messageId) {
      retryTranscription.retry();
      setRetryTranscription(null);
    }
  };

  // Add this function after handleAudioUpload
  const handleMemoryCreated = async (memory: MemoryData) => {
    try {
      // Store the memory in the regular memory bank
      append({
        role: 'user',
        content: `${memory.type === 'want-to-know' ? 'I want you to know: ' : 
                 memory.type === 'looking-for' ? 'I\'m looking for: ' : 
                 'Something else: '}${memory.content}`
      });
      
      // Also store the memory in the knowledge graph if available
      if (isKgReady) {
        await addMemory(
          memory.content,
          memory.type,
          {
            id: memory.id,
            keywords: memory.keywords,
            createdAt: memory.createdAt,
          }
        );
        console.log('Memory added to knowledge graph:', memory.id);
      }
      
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
    } catch (error) {
      console.error('Error handling memory creation:', error);
    }
  };
  
  // Add this to open the enhanced recorder
  const handleOpenEnhancedRecorder = () => {
    setShowEnhancedRecorder(true);
  };
  
  // Add this effect to ensure ChatModal visibility right after login
  useEffect(() => {
    // Force a reflow to ensure proper component rendering
    const forceReflow = () => {
      const container = document.querySelector('.chat-modal-container');
      if (container) {
        // Add initialized class to trigger reflow
        container.classList.add('initialized');
        // Set a timeout to trigger a second reflow for problematic devices
        setTimeout(() => {
          container.classList.add('fully-initialized');
        }, 300);
      }
    };
    
    // Initial call
    forceReflow();
    
    // Setup a mutation observer to detect when the component is actually mounted
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
          forceReflow();
        }
      }
    });
    
    // Start observing the document body for any added nodes
    observer.observe(document.body, { childList: true, subtree: true });
    
    return () => {
      observer.disconnect();
    };
  }, []);

  // Log when a companion chat is ready. No result is written to shared localStorage:
  // the "returning" wording is derived from this companion's own saved thread.
  useEffect(() => {
    if (resolvedCompanion) {
      console.log("Chat initialized with companion:", {
        companionId: resolvedCompanion.id,
        companionName: resolvedCompanion.name,
        userId,
        isAnonymous: !!isAnonymous,
      });
    }
  }, [userId, resolvedCompanion, isAnonymous]);

  // Switching to another unlocked companion: the current thread is saved (see the
  // conversation effect), the new companion's thread loads, and the person is told
  // exactly what happened.
  const handleCompanionSelect = useCallback(
    async (companion: Companion) => {
      const previous = resolvedCompanion;
      if (previous?.id === companion.id) {
        setShowCompanionManager(false);
        return;
      }
      try {
        await setActiveCompanion(companion);
        const savedHistory = loadConversation(storage, conversationScope, companion.id);
        setConversationNotice({
          ...describeCompanionSwitch({
            fromName: previous?.name ?? null,
            toName: companion.name,
            restoredHistory: savedHistory.length > 0,
          }),
          greeting: savedHistory.length > 0
            ? getIntroMessage(companion, !!isAnonymous, pseudonym || '', true)
            : null,
        });
        setShowCompanionManager(false);
      } catch (error) {
        console.error('ChatModal: Error setting active companion:', error);
      }
    },
    [resolvedCompanion, setActiveCompanion, storage, conversationScope, isAnonymous, pseudonym]
  );

  if (!isHydrated) {
    return (
      <div
        className="chat-modal-container chat-redesign w-full h-full flex flex-col items-center justify-center"
        data-testid="chat-loading"
        role="status"
        aria-live="polite"
      >
        <p className="chat-loading-text">Loading your companion…</p>
      </div>
    );
  }

  if (!resolvedCompanion) {
    return (
      <div
        className="chat-modal-container chat-redesign w-full h-full flex flex-col items-center justify-center chat-empty-companion"
        data-testid="chat-no-companion"
      >
        <p className="chat-loading-text">
          {hasChosenCompanion
            ? 'Your chosen companion is not unlocked yet. Pick one you own to chat.'
            : 'Choose your first companion to start chatting.'}
        </p>
        <button
          type="button"
          className="chat-new-btn"
          onClick={() => setShowCompanionManager(true)}
        >
          Choose a companion
        </button>
        <CompanionManager
          isOpen={showCompanionManager}
          onClose={() => setShowCompanionManager(false)}
          onSelect={handleCompanionSelect}
        />
      </div>
    );
  }

  const companionName = resolvedCompanion.name;
  const companionRole = resolvedCompanion.role || 'Companion';
  const companionAccent = resolvedCompanion.accent || '#ff93a4';
  const companionLite: ChatCompanionLite = {
    id: resolvedCompanion.id,
    name: companionName,
    icon: isAnonymous ? '/LoobLogo.png' : resolvedCompanion.icon,
    accent: companionAccent,
    role: companionRole,
    description: resolvedCompanion.description,
    traits: resolvedCompanion.traits,
    isBaseCompanion: !!resolvedCompanion.isBaseCompanion,
  };
  const companionPromptSource = resolvedCompanion as Companion & { prompts?: string[]; greeting?: string };
  const starterPrompts = companionPromptSource.prompts?.length ? companionPromptSource.prompts : FALLBACK_STARTER_PROMPTS;
  const greeting = getIntroMessage(resolvedCompanion, !!isAnonymous, pseudonym || '', hasHistoryForCompanionRef.current);

  return (
    <div
      className="chat-modal-container chat-redesign w-full h-full flex flex-col"
      style={{ '--companion-accent': companionAccent } as React.CSSProperties}
    >
      <div className="chatbot-section chat-shell">
        <header className="chat-shell-header">
          <button
            onClick={() => setShowCompanionManager(true)}
            className="chat-identity-trigger"
            aria-label={`Change companion (${companionName})`}
          >
            <span className="chat-identity-avatar">
              <CompanionIcon
                icon={companionLite.icon}
                name={companionName}
                className="chat-identity-avatar-img"
              />
            </span>
            <span className="chat-identity-copy">
              <span className="chat-identity-eyebrow">Your companion</span>
              <span className="chat-identity-name">{companionName}</span>
            </span>
            <span className="chat-identity-change">
              Change <span aria-hidden>→</span>
            </span>
          </button>
          <button
            type="button"
            className="chat-new-btn"
            onClick={handleNewChat}
            aria-label="Start a new chat"
          >
            <Plus aria-hidden className="chat-inline-icon" />
            <span className="chat-new-btn-label">New chat</span>
          </button>
        </header>

        <div
          ref={messagesContainerRef}
          className="native-scroll-container chat-scroll-area flex-1"
          onScroll={debouncedScroll}
          onTouchMove={preventScrollPropagation}
          tabIndex={-1}
          data-testid="chat-messages-container"
        >
          <div className={`chat-thread ${messages.length === 0 && !isLoading ? 'is-empty' : ''}`}>
            {conversationNotice && (
              <div
                className="chat-companion-notice"
                role="status"
                data-testid="companion-switch-notice"
              >
                <strong className="chat-companion-notice-headline">{conversationNotice.headline}</strong>
                <span className="chat-companion-notice-detail">{conversationNotice.detail}</span>
                {conversationNotice.greeting ? (
                  <span className="chat-companion-notice-greeting">{conversationNotice.greeting}</span>
                ) : null}
              </div>
            )}
            {messages.length === 0 && !isLoading && showIntroMessage && resolvedCompanion && (
              <ChatWelcome
                companion={companionLite}
                greeting={greeting}
                prompts={starterPrompts}
                onPrompt={handlePrompt}
              />
            )}
            {messages.map((message, index) => {
              const key = message.id || `${message.role}-${index}`;
              if (message.role === 'user') {
                return (
                  <ChatUserBubble
                    key={key}
                    message={message}
                    userName={pseudonym || (isAnonymous ? 'Guest' : 'You')}
                  />
                );
              }
              return (
                <ChatAnswer
                  key={key}
                  message={message}
                  companion={companionLite}
                  isLast={index === messages.length - 1 && !isLoading}
                  showReasoning={showThinking}
                  onPrompt={handlePrompt}
                />
              );
            })}
            {isProcessing && isRecording && (
              <div className="chat-voice-status" role="status">
                Processing your voice message…
              </div>
            )}
            {isLoading && <ChatTyping companion={companionLite} />}
          </div>
        </div>

        <div className="mobile-controls-wrapper chat-composer-wrap">
          <div className="chatbot-input-container chat-composer-dock">
            {chatError && (
              <div className="chat-error-banner" role="alert" data-testid="chat-error">
                <span className="chat-error-text">
                  {chatError.text
                    ? `${companionName} did not get that message. Check your connection and try again.`
                    : `${companionName} did not reply. Check your connection and try again.`}
                </span>
                {chatError.text && (
                  <button type="button" className="chat-error-retry" onClick={retryLastSend}>
                    Try again
                  </button>
                )}
              </div>
            )}
            {dictationError && (
              <div className="chat-error-banner" role="alert" data-testid="dictation-error">
                <span className="chat-error-text">{dictationError}</span>
                <button
                  type="button"
                  className="chat-error-dismiss"
                  aria-label="Dismiss microphone message"
                  onClick={() => setDictationError(null)}
                >
                  ×
                </button>
              </div>
            )}
            {dictationState === 'transcribing' && (
              <div className="chat-dictation-status" role="status" data-testid="dictation-status">
                Turning your voice into words…
              </div>
            )}
            <form className="chat-composer chat-composer-shell" onSubmit={handleSend}>
              <textarea
                ref={composerRef}
                rows={1}
                onChange={(e) =>
                  handleInputChange(e as unknown as React.ChangeEvent<HTMLInputElement>)
                }
                onKeyDown={handleComposerKeyDown}
                value={input}
                disabled={inputDisabled}
                className={`chat-composer-input ${inputDisabled ? 'is-disabled' : ''}`}
                placeholder={
                  isProcessing
                    ? 'Processing…'
                    : isRecording
                      ? 'Recording…'
                      : dictationState === 'recording'
                        ? 'Listening…'
                        : `Message ${companionName}…`
                }
                aria-label={`Message ${companionName}`}
                autoComplete="off"
                autoCorrect="off"
                spellCheck="false"
              />
              <button
                type="button"
                onClick={handleMicClick}
                disabled={inputDisabled || dictationState === 'transcribing'}
                className={`chat-mic-btn ${dictationState === 'recording' ? 'is-recording' : ''}`}
                aria-label={dictationState === 'recording' ? 'Stop recording' : 'Record a voice message'}
                aria-pressed={dictationState === 'recording'}
                data-testid="chat-mic-btn"
              >
                {dictationState === 'recording' ? (
                  <Square className="chat-mic-icon" aria-hidden />
                ) : (
                  <Mic className="chat-mic-icon" aria-hidden />
                )}
              </button>
              <button
                type="submit"
                disabled={!input.trim() || inputDisabled}
                className="chat-send-btn"
                aria-label="Send message"
              >
                <span className="chat-send-icon-wrap" aria-hidden>
                  {isLoading ? (
                    <span className="chat-send-spinner" />
                  ) : (
                    <ArrowUp className="chat-send-icon" />
                  )}
                </span>
                <span className="chat-send-label">{isLoading ? 'Sending' : 'Send'}</span>
              </button>
            </form>
            <p className="chat-composer-hint">
              <kbd>Enter</kbd> to send <span aria-hidden>·</span> <kbd>Shift</kbd> +{' '}
              <kbd>Enter</kbd> for a new line
            </p>
          </div>
        </div>
      </div>

      {/* Resource Upload Components */}
      <ResourceUploadTooltip
        isVisible={showResourceTooltip}
        onClose={() => setShowResourceTooltip(false)}
        audioButtonRef={audioButtonRef as React.RefObject<HTMLDivElement>}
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
        onSelect={handleCompanionSelect}
      />

      {/* Render the enhanced recorder when needed */}
      {showEnhancedRecorder && (
        <EnhancedImmersiveRecorder
          isOpen={showEnhancedRecorder}
          onClose={() => setShowEnhancedRecorder(false)}
          onMemoryCreated={handleMemoryCreated}
        />
      )}

      {/* Scroll to bottom button - improved position for mobile */}
      {showScrollButton && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="chat-scroll-btn"
          aria-label="Scroll to bottom"
        >
          <svg
            className="chat-scroll-icon"
            fill="none"
            strokeWidth="2"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden
          >
            <path d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
        </button>
      )}
    </div>
  );
}