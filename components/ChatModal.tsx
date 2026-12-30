"use client";

import React, { useEffect, useMemo, useReducer, useRef, useState, useCallback } from "react";
import { ArrowUp, Mic, Plus, Square } from 'lucide-react';
import { CompanionIcon } from './CompanionIcon';
import { ResourceUploadTooltip } from './ResourceUploadTooltip';
import { useChat } from "ai/react";
import type { Message } from "ai";
import { ImmersiveAudioRecorder } from "./ImmersiveAudioRecorder";
import ChatEventCard from "./ChatEventCard";
import type { EventDraft } from '@/lib/eventDraft';
import CompanionManager, { Companion } from "./CompanionManager";
import "./ChatModal.css";
import { useGlobalState } from "./GlobalStateContext";
import { getCompanionById, normalizeCompanionIds } from '@/lib/companions';
import { companionIdOf } from '@/lib/companions/access';
import {
  clearConversation,
  loadConversation,
  saveConversation,
} from '@/lib/companions/conversations';
import {
  composeThreadPayload,
  createMessageId,
  initialThreadSyncState,
  liveMatchesLoaded,
  planPendingAfterLoad,
  resolveThreadScope,
  threadDisplay,
  threadKey,
  threadSignature,
  threadSyncReducer,
  toThreadMessages,
  type SwitchContext,
  type ThreadMessage,
} from '@/lib/chat/threadSync';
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

const EVENT_DRAFTS_DISMISSED_KEY = 'loob:event-drafts-dismissed';

const FALLBACK_STARTER_PROMPTS = [
  "I want to host something",
  "I need to borrow something",
  "I have something to lend",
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
  // A finished reply can offer to set up an event the person talked about.
  const [eventDraft, setEventDraft] = useState<{ key: string; draft: EventDraft } | null>(null);
  const eventDraftCheckedRef = useRef<Set<string>>(new Set());
  // A draft card the person closed or took to the form stays closed, even
  // after a reload of the same thread.
  const rememberDraftKey = (key: string) => {
    try {
      const raw = window.localStorage.getItem(EVENT_DRAFTS_DISMISSED_KEY);
      const list: string[] = raw ? JSON.parse(raw) : [];
      const next = Array.isArray(list) ? [...list.filter((item) => item !== key), key].slice(-50) : [key];
      window.localStorage.setItem(EVENT_DRAFTS_DISMISSED_KEY, JSON.stringify(next));
    } catch {}
  };
  const dismissEventDraft = (key: string) => {
    rememberDraftKey(key);
    setEventDraft((current) => (current && current.key === key ? null : current));
  };
  const audioButtonRef = useRef<HTMLDivElement>(null);
  
  // Add these new state variables
  const [showEnhancedRecorder, setShowEnhancedRecorder] = useState(false);
  const [memoryCreated, setMemoryCreated] = useState<MemoryData | null>(null);

  // A failed send keeps the message on screen with a visible error and a retry.
  const [chatError, setChatError] = useState<{ text: string | null } | null>(null);
  const lastSentRef = useRef<string>('');
  // The id the failed question was saved under, so a retry never saves it twice.
  const lastSentIdRef = useRef<string>('');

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
    isLoading, 
    setMessages,
    reload: reloadReply,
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
      // The chat library drops the message that failed. Put it back - with the id
      // it was sent under - so the person sees what they said and can try again
      // without the question being saved twice.
      const failedText = lastSentRef.current;
      setChatError({ text: failedText || null });
      setShowIntroMessage(false);
      if (failedText) {
        const failedId = lastSentIdRef.current || `failed-${Date.now()}`;
        lastSentIdRef.current = failedId;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === 'user' && last.content === failedText) return prev;
          return [...prev, { id: failedId, role: 'user', content: failedText }];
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
  const append = useCallback(
    (message: ExtendedChatMessage) => originalAppend(message as unknown as Message),
    [originalAppend]
  );
  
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

  // The shell owns the visible height (useAppHeight); the chat only marks that it
  // is the open screen, so the bottom navigation can step aside for the keyboard.
  useEffect(() => {
    document.body.classList.add('in-chat-view');
    const appLayout = document.querySelector('.app-layout');
    if (appLayout) appLayout.classList.add('chat-active');

    return () => {
      document.body.classList.remove('in-chat-view');
      if (appLayout) appLayout.classList.remove('chat-active');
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

  // Each companion keeps its own thread. Signed-in people's thread lives on the
  // server and is never stored in or read from browser storage; guests keep theirs
  // in localStorage under the guest scope only. The sync rules live in
  // lib/chat/threadSync.ts (tested in __tests__/lib/threadSync.test.ts).
  const storage = typeof window !== 'undefined' ? window.localStorage : null;
  const messagesRef = useRef<ExtendedChatMessage[]>([]);
  messagesRef.current = messages;
  const threadScope = useMemo(
    () => resolveThreadScope(!isAnonymous && !!userId, userId),
    [isAnonymous, userId]
  );
  const threadCompanionId = resolvedCompanion?.id ?? null;
  const threadCompanionName = resolvedCompanion?.name ?? null;
  const currentThreadKey = threadCompanionId
    ? threadKey(threadScope.scope, String(threadCompanionId))
    : null;
  const [threadState, dispatchThread] = useReducer(threadSyncReducer, initialThreadSyncState);
  const threadStateRef = useRef(threadState);
  threadStateRef.current = threadState;
  const [threadReloadToken, setThreadReloadToken] = useState(0);
  const [pendingFollowUps, setPendingFollowUps] = useState<{
    key: string;
    reload: boolean;
    messages: ThreadMessage[];
  } | null>(null);
  const previousThreadRef = useRef<{
    key: string | null;
    companionId: string | null;
    companionName: string | null;
    scope: string | null;
  }>({ key: null, companionId: null, companionName: null, scope: null });
  const serverSyncedRef = useRef<{ key: string; signature: string }>({ key: '', signature: '' });
  const appendRef = useRef(append);
  appendRef.current = append;
  const reloadRef = useRef(reloadReply);
  reloadRef.current = reloadReply;

  // What the thread area shows: a loading state until this companion's thread is
  // in, then the thread itself. Never the previous companion's or account's rows.
  const thread = threadDisplay(threadState, currentThreadKey, messages, {
    isLoading: Boolean(isLoading),
    hasError: chatError !== null,
  });
  const threadMessagesRef = useRef(thread.messages);
  threadMessagesRef.current = thread.messages;
  const lastThreadMessage = thread.messages[thread.messages.length - 1];
  const lastReplyKey =
    currentThreadKey && lastThreadMessage && lastThreadMessage.role === 'assistant'
      ? `${currentThreadKey}:${lastThreadMessage.id || thread.messages.length}`
      : null;

  // Talk about putting something on ("birthday party, a speaker stack, a cake")
  // becomes an offer to set it up. Each finished reply is read once; a reply
  // already looked at is never sent again.
  useEffect(() => {
    if (!currentThreadKey || !lastReplyKey) return;
    if (isLoading || isProcessing) return;
    if (thread.status !== 'ready') return;
    const last = threadMessagesRef.current[threadMessagesRef.current.length - 1];
    if (!last || last.role !== 'assistant' || !last.content) return;
    if (eventDraftCheckedRef.current.has(lastReplyKey)) return;
    try {
      const raw = window.localStorage.getItem(EVENT_DRAFTS_DISMISSED_KEY);
      const dismissed: string[] = raw ? JSON.parse(raw) : [];
      if (Array.isArray(dismissed) && dismissed.includes(lastReplyKey)) return;
    } catch {}
    eventDraftCheckedRef.current.add(lastReplyKey);
    const recent = threadMessagesRef.current.slice(-10).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: typeof m.content === 'string' ? m.content : '',
    }));
    const controller = new AbortController();
    fetch('/api/companion/event-draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: recent }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data && data.draft && data.draft.name) {
          setEventDraft({ key: lastReplyKey, draft: data.draft as EventDraft });
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [currentThreadKey, lastReplyKey, isLoading, isProcessing, thread.status]);

  // Put a loaded thread into the chat library. Anything the person sent while it
  // was loading is sent right after; a question the server already holds at the
  // end is not sent again - only its reply is requested.
  const applyLoadedThread = useCallback(
    (key: string, loadedMessages: ThreadMessage[]) => {
      const pending =
        threadStateRef.current.key === key ? threadStateRef.current.pending : [];
      const plan = planPendingAfterLoad(loadedMessages, pending);
      const mapped = loadedMessages.map((m) => ({
        id: m.id,
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })) as Message[];
      serverSyncedRef.current = { key, signature: threadSignature(mapped) };
      setMessages(mapped);
      setShowIntroMessage(true);
      dispatchThread({ type: 'loaded', key, messages: loadedMessages });
      if (plan.reload || plan.toAppend.length > 0) {
        setPendingFollowUps({
          key,
          reload: plan.reload,
          messages: plan.reload
            ? [loadedMessages[loadedMessages.length - 1]]
            : plan.toAppend,
        });
      } else {
        dispatchThread({ type: 'releasePending', key });
      }
    },
    [setMessages]
  );

  // This runs on every companion and account change - there is no one-time
  // "already loaded" flag, so a switch, a sign-out and sign-in, or a new browser
  // all fetch the account's saved thread again. Guests read localStorage (guest
  // scope) and never the server.
  useEffect(() => {
    if (!currentThreadKey || !threadCompanionId || !threadCompanionName) return;
    const key = currentThreadKey;
    const companionId = String(threadCompanionId);
    const scope = threadScope.scope;
    const signedIn = threadScope.signedIn;
    const previous = previousThreadRef.current;
    const sameKey = previous.key === key;
    const isSwitch =
      !!previous.key && !sameKey && previous.scope === scope && previous.companionId !== companionId;
    const switchContext: SwitchContext | null = sameKey
      ? threadStateRef.current.switchContext
      : isSwitch
        ? {
            fromName: previous.companionName,
            toName: threadCompanionName,
            isSwitch: true,
            returningGreeting: resolvedCompanion
              ? getIntroMessage(resolvedCompanion, !!isAnonymous, pseudonym || '', true)
              : null,
          }
        : null;
    previousThreadRef.current = {
      key,
      companionId,
      companionName: threadCompanionName,
      scope,
    };
    dispatchThread({
      type: 'load',
      key,
      scope,
      companionId,
      switchContext,
      reload: threadReloadToken > 0,
    });
    let cancelled = false;
    (async () => {
      try {
        let loaded: ThreadMessage[] = [];
        if (signedIn) {
          const res = await fetch(`/api/chat/history?companion=${encodeURIComponent(companionId)}`, {
            credentials: 'include',
            cache: 'no-store',
          });
          if (!res.ok) throw new Error(`History load failed (${res.status})`);
          const data = await res.json().catch(() => null);
          if (!data) throw new Error('History load failed');
          // Signed out (or the session just ended): this is a guest view, not a
          // load failure. Show the guest thread for this companion.
          loaded =
            data.signedIn === false
              ? toThreadMessages(loadConversation(storage, 'guest', companionId))
              : toThreadMessages(data.messages);
        } else {
          loaded = toThreadMessages(loadConversation(storage, 'guest', companionId));
        }
        if (cancelled) return;
        await applyLoadedThread(key, loaded);
      } catch (error) {
        if (cancelled) return;
        console.warn('Chat history load failed', error);
        setPendingFollowUps(null);
        dispatchThread({
          type: 'failed',
          key,
          error: `Could not load your chat with ${threadCompanionName}. Check your connection and try again.`,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Only the thread key and an explicit reload should re-run the load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentThreadKey, threadReloadToken, applyLoadedThread]);

  // Guests: keep the active companion's thread in this browser as it grows.
  useEffect(() => {
    if (threadScope.signedIn || !threadCompanionId || !currentThreadKey) return;
    if (thread.status !== 'ready') return;
    saveConversation(storage, 'guest', String(threadCompanionId), composeThreadPayload(messages));
  }, [messages, thread.status, threadScope.signedIn, threadCompanionId, currentThreadKey, storage]);

  // Signed-in accounts: push the thread to the server as it grows (debounced).
  // Browser storage is never written for a signed-in thread.
  useEffect(() => {
    if (!threadScope.signedIn || !threadCompanionId || !currentThreadKey) return;
    if (thread.status !== 'ready' || isLoading) return;
    const outgoing = composeThreadPayload(messages);
    if (outgoing.length === 0) return;
    const signature = threadSignature(outgoing);
    if (
      serverSyncedRef.current.key === currentThreadKey &&
      serverSyncedRef.current.signature === signature
    ) {
      return;
    }
    const key = currentThreadKey;
    const companionId = String(threadCompanionId);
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
  }, [
    messages,
    thread.status,
    isLoading,
    threadScope.signedIn,
    threadCompanionId,
    currentThreadKey,
  ]);

  // Anything sent while the thread was loading is released here, once the loaded
  // thread is the live thread (so the request carries the full history and the
  // library's message ref is current).
  useEffect(() => {
    if (!pendingFollowUps) return;
    if (pendingFollowUps.key !== currentThreadKey) return;
    if (!liveMatchesLoaded(messages, threadState.loaded)) return;
    const job = pendingFollowUps;
    setPendingFollowUps(null);
    (async () => {
      for (const next of job.messages) {
        lastSentRef.current = next.content;
        lastSentIdRef.current = next.id;
        try {
          if (job.reload) {
            await reloadRef.current?.();
          } else {
            await appendRef.current({
              role: 'user',
              content: next.content,
              id: next.id,
            } as ExtendedChatMessage);
          }
        } catch (error) {
          console.warn('Chat: could not send a message queued while loading', error);
        }
      }
      dispatchThread({ type: 'releasePending', key: job.key });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, pendingFollowUps, currentThreadKey, threadState.loaded]);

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

  // Keep the newest message in view when the visible height changes (keyboard
  // opening, rotation): the scroll area shrinks, and without this the last
  // message ends up hidden below the fold. Only re-pin if the reader was at
  // the bottom already, so a scrolled-up reader is not dragged down.
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    let pinned = true;
    // Only a scroll by the reader may unpin the thread. The scroll event also
    // fires for scrolls the app itself makes (re-pinning after a resize) and
    // for the browser adjusting scrollTop while the keyboard opens, and those
    // can measure more than 150 px from the bottom for a frame — which used to
    // switch pinning off mid-resize and leave the last message below the fold.
    let readerScrollingUntil = 0;
    const markReader = () => {
      readerScrollingUntil = Date.now() + 600;
    };
    const trackPin = () => {
      if (Date.now() > readerScrollingUntil) return;
      pinned = container.scrollHeight - container.scrollTop - container.clientHeight <= 150;
    };
    const ro = new ResizeObserver(() => {
      if (!pinned) return;
      requestAnimationFrame(() => {
        // 'instant' also cancels any smooth scroll still animating (e.g. the one
        // started while the thread was loading): WebKit otherwise finishes that
        // animation at its stale target and stops a few px short of the end.
        container.scrollTo({ top: container.scrollHeight, behavior: 'instant' as ScrollBehavior });
        setShowScrollButton(false);
      });
    });
    ro.observe(container);
    // Watch the thread itself as well as the box around it: the newest message
    // can arrive (or finish laying out) after the smooth scroll to the bottom
    // has already started, which leaves the thread a little short of its end.
    const thread = container.querySelector('.chat-thread');
    if (thread) ro.observe(thread);
    container.addEventListener('scroll', trackPin, { passive: true });
    container.addEventListener('wheel', markReader, { passive: true });
    container.addEventListener('touchstart', markReader, { passive: true });
    container.addEventListener('touchmove', markReader, { passive: true });
    container.addEventListener('pointerdown', markReader, { passive: true });
    container.addEventListener('keydown', markReader);
    return () => {
      ro.disconnect();
      container.removeEventListener('scroll', trackPin);
      container.removeEventListener('wheel', markReader);
      container.removeEventListener('touchstart', markReader);
      container.removeEventListener('touchmove', markReader);
      container.removeEventListener('pointerdown', markReader);
      container.removeEventListener('keydown', markReader);
    };
  }, []);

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

  const inputDisabled =
    isProcessing || isRecording || !resolvedCompanion || thread.status === 'error';

  const resetComposer = useCallback(() => {
    handleInputChange({ target: { value: "" } } as React.ChangeEvent<HTMLTextAreaElement>);
  }, [handleInputChange]);

  // While the thread is loading, a signed-in question is saved to the account at
  // once (same id the chat library will use) so a reload cannot lose it and a
  // retry can never save it twice.
  const persistUserMessage = useCallback(
    (companion: string, message: ThreadMessage) => {
      if (!threadScope.signedIn) return;
      fetch('/api/chat/history', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ companion, messages: [message] }),
      }).catch((error) => {
        console.warn('Chat question could not be saved yet', error);
      });
    },
    [threadScope.signedIn]
  );

  // The one way a question is sent: from the composer, a starter prompt or voice.
  // Sent while the thread is loading, it is shown at once and sent for real the
  // moment the loaded thread is in - never dropped, never saved twice.
  const sendUserMessage = useCallback(
    (raw: string): boolean => {
      const text = raw.trim();
      if (!text || !resolvedCompanion || !currentThreadKey) return false;
      if (isProcessing || isRecording || thread.status === 'error') return false;
      const companionId = String(resolvedCompanion.id);
      const message: ThreadMessage = { id: createMessageId('user'), role: 'user', content: text };
      lastSentRef.current = text;
      lastSentIdRef.current = message.id;
      setShowIntroMessage(false);
      setChatError(null);
      if (thread.notice) dispatchThread({ type: 'dismissNotice' });
      if (thread.status !== 'ready') {
        dispatchThread({ type: 'queue', key: currentThreadKey, message });
        if (threadScope.signedIn) {
          persistUserMessage(companionId, message);
        } else {
          const stored = loadConversation(storage, 'guest', companionId);
          saveConversation(storage, 'guest', companionId, [...stored, message]);
        }
        return true;
      }
      persistUserMessage(companionId, message);
      void append({ role: 'user', content: text, id: message.id });
      return true;
    },
    [
      resolvedCompanion,
      currentThreadKey,
      isProcessing,
      isRecording,
      thread.status,
      thread.notice,
      threadScope.signedIn,
      persistUserMessage,
      append,
      storage,
    ]
  );

  const handleSend = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim() || inputDisabled) return;
    if (!sendUserMessage(input)) return;
    resetComposer();
    setTimeout(scrollToBottom, 100);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!input.trim() || inputDisabled) return;
      if (!sendUserMessage(input)) return;
      resetComposer();
      setTimeout(scrollToBottom, 100);
    }
  };

  // Try the failed message again: drop the error note and resend the same words
  // under the same id, so the account never holds the question twice.
  const retryLastSend = () => {
    const text = chatError?.text?.trim();
    setChatError(null);
    if (!text || isProcessing || isRecording || !resolvedCompanion) return;
    const failedId = lastSentIdRef.current || createMessageId('user');
    lastSentIdRef.current = failedId;
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === 'user' && last.content === text) return prev.slice(0, -1);
      return prev;
    });
    window.setTimeout(() => {
      lastSentRef.current = text;
      void append({ role: 'user', content: text, id: failedId });
      setShowIntroMessage(false);
      setTimeout(scrollToBottom, 100);
    }, 0);
  };

  // After a reload mid-reply: ask for the answer to the question that is already
  // on screen. The question is not sent or saved again - only its reply.
  const retryInterruptedReply = () => {
    if (isLoading || !resolvedCompanion) return;
    const interrupted = thread.interrupted;
    if (!interrupted) return;
    setChatError(null);
    lastSentRef.current = interrupted.content;
    lastSentIdRef.current = interrupted.id || '';
    void reloadReply();
    setTimeout(scrollToBottom, 100);
  };

  const retryThreadLoad = () => {
    setThreadReloadToken((token) => token + 1);
  };

  // Talking to your companion goes through the wisp recorder: it breathes
  // while you speak, then your words land in the chat as a message and the
  // companion answers. The old inline dictation path stays for the resource
  // tooltip flow only.
  const handleMicClick = () => {
    if (inputDisabled || showImmersiveRecorder) return;
    setDictationError(null);
    setShowResourceTooltip(false);
    setIsRecording(false);
    setShowImmersiveRecorder(true);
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

  // "New chat" used to erase the whole conversation on one tap. It now asks
  // first whenever there is something to lose; with an empty thread the tap
  // still starts fresh immediately.
  const [confirmNewChat, setConfirmNewChat] = useState(false);

  const handleNewChat = () => {
    const hasConversation =
      messages.length > 0 ||
      (thread.messages ? thread.messages.length > 0 : false) ||
      (thread.pending ? thread.pending.length > 0 : false);
    if (hasConversation && !confirmNewChat) {
      setConfirmNewChat(true);
      return;
    }
    setConfirmNewChat(false);
    // Starting a new chat only clears the conversation with the companion you are
    // walking with; other companions keep their threads.
    if (resolvedCompanion && currentThreadKey) {
      const companionId = String(resolvedCompanion.id);
      clearConversation(storage, 'guest', companionId);
      if (threadScope.signedIn) {
        serverSyncedRef.current = { key: currentThreadKey, signature: '' };
        fetch(`/api/chat/history?companion=${encodeURIComponent(companionId)}`, {
          method: 'DELETE',
          credentials: 'include',
        }).catch(() => {
          // The screen is already cleared; the next exchange rewrites the thread.
        });
      }
      setPendingFollowUps(null);
      dispatchThread({ type: 'newChat', key: currentThreadKey });
    }
    setMessages([]);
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
  
  // A starter prompt, a suggestion inside a reply, or a prompt handed over by
  // another surface (loob:chat-prompt). It goes through the same send path as the
  // composer, so it also survives the thread still loading.
  const handlePrompt = async (text: string) => {
    if (!resolvedCompanion) return;
    if (!sendUserMessage(text)) return;
    setTimeout(scrollToBottom, 100);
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

  // Switching to another unlocked companion: the thread effect above fetches the
  // new companion's saved thread (or the guest copy), the notice is set from what
  // actually loaded, and the person is told exactly what happened.
  const handleCompanionSelect = useCallback(
    async (companion: Companion) => {
      const previous = resolvedCompanion;
      if (previous?.id === companion.id) {
        setShowCompanionManager(false);
        return;
      }
      try {
        await setActiveCompanion(companion);
        setShowCompanionManager(false);
      } catch (error) {
        console.error('ChatModal: Error setting active companion:', error);
      }
    },
    [resolvedCompanion, setActiveCompanion]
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
  const greeting = getIntroMessage(
    resolvedCompanion,
    !!isAnonymous,
    pseudonym || '',
    thread.messages.length > 0
  );
  const threadEmpty =
    thread.status === 'ready' && thread.messages.length === 0 && thread.pending.length === 0;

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

        {confirmNewChat && (
          <div className="chat-new-confirm" role="alertdialog" aria-label="Start a new chat?">
            <span className="chat-new-confirm__text">
              Start a new chat? This clears your conversation with {companionName}.
            </span>
            <span className="chat-new-confirm__actions">
              <button
                type="button"
                className="chat-new-confirm__cancel"
                onClick={() => setConfirmNewChat(false)}
              >
                Keep it
              </button>
              <button
                type="button"
                className="chat-new-confirm__go"
                onClick={handleNewChat}
              >
                Start new chat
              </button>
            </span>
          </div>
        )}

        <div className="chat-scroll-wrap">
          <div
            ref={messagesContainerRef}
            className="native-scroll-container chat-scroll-area flex-1"
          onScroll={debouncedScroll}
          onTouchMove={preventScrollPropagation}
          tabIndex={-1}
          data-testid="chat-messages-container"
        >
          <div className={`chat-thread ${threadEmpty && !isLoading ? 'is-empty' : ''}`}>
            {thread.notice && (
              <div
                className="chat-companion-notice"
                role="status"
                data-testid="companion-switch-notice"
              >
                <strong className="chat-companion-notice-headline">{thread.notice.headline}</strong>
                <span className="chat-companion-notice-detail">{thread.notice.detail}</span>
                {thread.notice.greeting ? (
                  <span className="chat-companion-notice-greeting">{thread.notice.greeting}</span>
                ) : null}
              </div>
            )}
            {thread.status === 'loading' && (
              <div
                className="chat-thread-status"
                role="status"
                aria-live="polite"
                data-testid="chat-thread-loading"
              >
                <span className="chat-thread-status-dots" aria-hidden>
                  <span />
                  <span />
                  <span />
                </span>
                <span>Loading your chat…</span>
              </div>
            )}
            {thread.status === 'error' && (
              <div className="chat-thread-status is-error" role="alert" data-testid="chat-thread-error">
                <span>{thread.error}</span>
                <button
                  type="button"
                  className="chat-thread-retry"
                  onClick={retryThreadLoad}
                  data-testid="chat-thread-retry"
                >
                  Try again
                </button>
              </div>
            )}
            {threadEmpty && !isLoading && showIntroMessage && resolvedCompanion && (
              <ChatWelcome
                companion={companionLite}
                greeting={greeting}
                prompts={starterPrompts}
                onPrompt={handlePrompt}
              />
            )}
            {thread.messages.map((message, index) => {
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
                  isLast={index === thread.messages.length - 1 && !isLoading}
                  showReasoning={showThinking}
                  onPrompt={handlePrompt}
                />
              );
            })}
            {thread.pending.map((message) => (
              <ChatUserBubble
                key={message.id}
                message={{ ...message, role: 'user' }}
                userName={pseudonym || (isAnonymous ? 'Guest' : 'You')}
              />
            ))}
            {eventDraft && lastReplyKey === eventDraft.key && resolvedCompanion && (
              <ChatEventCard
                draft={eventDraft.draft}
                companionName={resolvedCompanion.name}
                ownerId={userId}
                displayName={pseudonym}
                companionId={threadCompanionId}
                onEdit={(draft) => {
                  window.dispatchEvent(new CustomEvent('loob:host-event-prefill', { detail: draft }));
                  dismissEventDraft(eventDraft.key);
                }}
                onDismiss={() => dismissEventDraft(eventDraft.key)}
                onHandled={() => rememberDraftKey(eventDraft.key)}
              />
            )}
            {thread.interrupted && (
              <div className="chat-interrupted" role="status" data-testid="chat-interrupted">
                <span className="chat-interrupted-text">
                  This reply was interrupted before {companionName} finished.
                </span>
                <button
                  type="button"
                  className="chat-interrupted-retry"
                  onClick={retryInterruptedReply}
                  aria-label="Retry this reply"
                  data-testid="chat-interrupted-retry"
                >
                  Retry
                </button>
              </div>
            )}
            {isProcessing && isRecording && (
              <div className="chat-voice-status" role="status">
                Processing your voice message…
              </div>
            )}
            {isLoading && <ChatTyping companion={companionLite} />}
          </div>
          </div>
          {/* Inside the scroll wrapper, so it floats above the composer instead
              of on top of the Send button. */}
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
                disabled={inputDisabled || dictationState === 'transcribing' || showImmersiveRecorder}
                className={`chat-mic-btn ${dictationState === 'recording' ? 'is-recording' : ''}`}
                aria-label={`Talk to ${companionName}`}
                aria-pressed={dictationState === 'recording'}
                title={`Talk to ${companionName}`}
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

    </div>
  );
}