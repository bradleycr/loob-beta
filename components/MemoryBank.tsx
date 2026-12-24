"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { format, isToday, isYesterday, isValid, parseISO } from 'date-fns';
import { useGlobalState } from './GlobalStateContext';
import { MemoryGraph } from './MemoryGraph';
import { AgentTokensModal } from './AgentTokensModal';
import { FEATURES } from '@/lib/featureFlags';
import './MemoryBank.css';

// Opened only on demand from inside the memory bank, so it stays out of the
// archive's initial bundle.
const CreateMemory = dynamic(
  () => import('./CreateMemory').then((mod) => mod.CreateMemory),
  { ssr: false },
);

interface MemoryBankProps {
  onClose: () => void;
  setView?: (view: string) => void;
}

interface MemoryEntry {
  id: string;
  content: string;
  createdAt: string;
  pseudonym?: string;
  analysis?: {
    mood?: string | null;
    topics?: string[];
    actionItems?: string[];
    sentiment?: string | null;
    title?: string;
    emoji?: string | null;
    overview?: string;
  };
  metadata?: {
    source?: string;
    version?: string;
    hasEmbedding?: boolean;
    formatVersion?: string;
    hasSpeakers?: boolean;
    originalData?: {
      structured?: {
        title?: string;
        overview?: string;
        emoji?: string;
        category?: string;
        action_items?: Array<{
          description: string;
          completed?: boolean;
        }>;
      };
    };
  };
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.2-3.2" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 11a8 8 0 1 0-2.34 5.66" />
      <path d="M20 4v7h-7" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 6h12M8 12h12M8 18h12" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" strokeWidth="2.6" />
    </svg>
  );
}

function GraphIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="7" r="2.2" />
      <circle cx="18" cy="5.5" r="2.2" />
      <circle cx="16" cy="18" r="2.2" />
      <circle cx="8" cy="16.5" r="2.1" />
      <path d="M8.2 7.3l7.6-1.5M7.5 9l.5 5.5M9.8 16.3l4.2.9M16.6 8l-.5 7.8M14 17.2l-4-7" opacity=".65" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
      <path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" />
    </svg>
  );
}

function KeyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l8-8M16 7l2 2M14 9l2 2" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6.5 7l.8 12a1 1 0 0 0 1 .9h7.4a1 1 0 0 0 1-.9L18.5 7" />
      <path d="M10 11v5M14 11v5" />
    </svg>
  );
}

function ChevronIcon({ up }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: up ? 'rotate(180deg)' : undefined }}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function CheckCircleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.2l2.4 2.4 4.6-4.8" />
    </svg>
  );
}

function EmptyArt() {
  return (
    <svg className="mb-empty-art" viewBox="0 0 220 160" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="mb-empty-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ff8a94" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#ff7b9b" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#ff7b9b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="mb-empty-stroke" x1="55" y1="40" x2="165" y2="120" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffd6a8" />
          <stop offset="0.55" stopColor="#ff8a94" />
          <stop offset="1" stopColor="#ff9cb4" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="82" rx="92" ry="62" fill="url(#mb-empty-glow)" />
      {/* floating cards */}
      <rect x="22" y="78" width="40" height="26" rx="9" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.12)" transform="rotate(-12 22 78)" />
      <rect x="164" y="54" width="36" height="24" rx="9" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.12)" transform="rotate(10 164 54)" />
      <path d="M29 89h22M29 95h13" stroke="rgba(255,217,212,0.45)" strokeWidth="2" strokeLinecap="round" transform="rotate(-12 22 78)" />
      <path d="M171 65h18M171 71h10" stroke="rgba(255,200,87,0.55)" strokeWidth="2" strokeLinecap="round" transform="rotate(10 164 54)" />
      {/* memory vessel */}
      <circle cx="110" cy="80" r="42" fill="rgba(40, 15, 21, 0.72)" stroke="url(#mb-empty-stroke)" strokeWidth="1.6" />
      <circle cx="110" cy="80" r="33" fill="none" stroke="rgba(255,255,255,0.09)" strokeDasharray="3 6" />
      <path d="M96 69c-5 3-7 8-6 13M124 69c5 3 7 8 6 13M92 88c3-7 10-11 18-11s15 4 18 11M99 95c3 4 7 6 11 6s8-2 11-6M103 78h.01M117 78h.01" stroke="#ffe3c2" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M110 62v36M100 80h20" stroke="rgba(255,138,148,0.6)" strokeWidth="1.2" strokeLinecap="round" opacity=".55" />
      {/* sparkles */}
      <path d="M154 30l2.5 6.5 6.5 2.5-6.5 2.5L154 48l-2.5-6.5L145 39l6.5-2.5L154 30Z" fill="#ffc857" opacity=".9" />
      <path d="M58 36l1.7 4.3L64 42l-4.3 1.7L58 48l-1.7-4.3L52 42l4.3-1.7L58 36Z" fill="#ff8a94" opacity=".85" />
      <circle cx="170" cy="100" r="2.4" fill="#ffc857" opacity=".8" />
      <circle cx="48" cy="58" r="1.8" fill="#ff9cb4" opacity=".85" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function safeDate(value?: string): Date | null {
  if (!value) return null;
  try {
    const d = parseISO(value);
    if (isValid(d)) return d;
    const fallback = new Date(value);
    return isValid(fallback) ? fallback : null;
  } catch {
    return null;
  }
}

function timeLabel(value?: string): string {
  const d = safeDate(value);
  return d ? format(d, 'h:mm a') : '';
}

function dayKey(d: Date | null): string {
  return d ? format(d, 'yyyy-MM-dd') : 'undated';
}

function dayLabel(d: Date | null): string {
  if (!d) return 'Earlier';
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'EEEE, MMMM d, yyyy');
}

function sourceOf(memory: MemoryEntry): 'omi' | 'loob' {
  return memory.metadata?.source === 'omi' || memory.metadata?.source === 'omi_memory' ? 'omi' : 'loob';
}

function normalizeMemory(raw: any): MemoryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || raw._id || '');
  const content = typeof raw.content === 'string' ? raw.content : '';
  const createdAt = raw.createdAt || raw.timestamp || '';
  if (!id || !content.trim() || !safeDate(createdAt)) return null;
  return {
    id,
    content,
    createdAt: String(createdAt),
    pseudonym: raw.pseudonym,
    analysis: raw.analysis || undefined,
    metadata: raw.metadata || undefined,
  };
}

function renderPlain(content: string): React.JSX.Element {
  const paragraphs = content.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length <= 1) {
    return <p className="mb-para">{content}</p>;
  }
  return (
    <>
      {paragraphs.map((paragraph, i) => (
        <p className="mb-para" key={i}>{paragraph}</p>
      ))}
    </>
  );
}

function renderContent(memory: MemoryEntry): React.JSX.Element {
  // Voice / conversation transcript (Omi) with speaker labels.
  if (memory.metadata?.hasSpeakers) {
    const lines = memory.content.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    return (
      <div className="mb-transcript">
        {lines.map((line, i) => {
          const match = line.match(/^(You|Omi|Speaker \d+):\s?(.*)$/);
          if (match) {
            const [, speaker, text] = match;
            const isUser = speaker === 'You';
            return (
              <div className={`mb-transcript-line ${isUser ? 'is-user' : ''}`} key={i}>
                <span className="mb-speaker">{speaker}</span>
                <span className="mb-speaker-text">{text}</span>
              </div>
            );
          }
          return <p className="mb-para" key={i}>{line}</p>;
        })}
      </div>
    );
  }

  // Structured memories (Omi v2 / analysis): title, overview, then the body.
  const structured = memory.metadata?.originalData?.structured;
  const title = memory.analysis?.title || structured?.title;
  const overview = memory.analysis?.overview || structured?.overview;

  if (title || overview) {
    const showBody = memory.content.trim() && memory.content.trim() !== (overview || '').trim();
    return (
      <div className="mb-structured">
        {title && <h4 className="mb-memory-title">{title}</h4>}
        {overview && <p className="mb-overview">{overview}</p>}
        {showBody && <div className="mb-text">{renderPlain(memory.content)}</div>}
      </div>
    );
  }

  return <div className="mb-text">{renderPlain(memory.content)}</div>;
}

function getActionItems(memory: MemoryEntry): string[] {
  const items: string[] = [];
  for (const item of memory.analysis?.actionItems || []) {
    if (typeof item === 'string' && item.trim()) items.push(item.trim());
  }
  for (const item of memory.metadata?.originalData?.structured?.action_items || []) {
    if (item?.description && item.description.trim()) items.push(item.description.trim());
  }
  return Array.from(new Set(items)).slice(0, 6);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const MemoryBank: React.FC<MemoryBankProps> = ({ onClose }) => {
  const { user } = useGlobalState();
  const userId = user?.userId || '';

  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [memoryTypeView, setMemoryTypeView] = useState<'all' | 'omi' | 'loob'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'graph'>('list');
  const [selectedMemoryId, setSelectedMemoryId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showCreateMemory, setShowCreateMemory] = useState(false);
  const [showOmiInstructions, setShowOmiInstructions] = useState(false);
  const [showAgentTokens, setShowAgentTokens] = useState(false);

  const requestIdRef = useRef(0);
  const memoriesRef = useRef<MemoryEntry[]>([]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const panelRef = useRef<HTMLDivElement | null>(null);

  // Hide Omi-specific controls whenever the integration flag is off.
  useEffect(() => {
    if (!FEATURES.omiIntegration && memoryTypeView === 'omi') setMemoryTypeView('all');
  }, [memoryTypeView]);

  // Lock the page behind the overlay and restore focus when it closes.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const hadModalClass = document.body.classList.contains('modal-open');
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('modal-open');
    const focusTimer = window.setTimeout(() => panelRef.current?.focus(), 40);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      if (!hadModalClass) document.body.classList.remove('modal-open');
      previousFocus?.focus?.();
    };
  }, []);

  const fetchMemories = useCallback(
    async ({ force = false }: { force?: boolean } = {}) => {
      if (!userId) {
        setLoading(false);
        setError('No user ID found. Please log in.');
        return;
      }

      const requestId = ++requestIdRef.current;
      const hadData = memoriesRef.current.length > 0;
      setError(null);
      if (!hadData || force) {
        if (!hadData) setLoading(true);
      }
      setIsRefreshing(true);

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 15000);

      try {
        const response = await fetch(
          `/api/memories?userId=${encodeURIComponent(userId)}&limit=100&_=${Date.now()}`,
          { signal: controller.signal, cache: 'no-store' },
        );

        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          throw new Error(detail || `Request failed (${response.status})`);
        }

        const data = await response.json();
        if (requestId !== requestIdRef.current) return;

        const list = (Array.isArray(data) ? data : [])
          .map(normalizeMemory)
          .filter((entry): entry is MemoryEntry => Boolean(entry))
          .sort((a, b) => (safeDate(b.createdAt)?.getTime() || 0) - (safeDate(a.createdAt)?.getTime() || 0));

        memoriesRef.current = list;
        setMemories(list);
      } catch (err: any) {
        if (requestId !== requestIdRef.current) return;
        console.error('Error fetching memories:', err);
        if (memoriesRef.current.length === 0) {
          setError('We could not load your memories. Check your connection and try again.');
        } else {
          setError('Could not refresh just now. Showing what we already loaded.');
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [userId],
  );

  // Initial load; cancel in-flight work if the sheet unmounts.
  useEffect(() => {
    fetchMemories({ force: true });
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchMemories]);

  // Escape closes the most specific layer first.
  useEffect(() => {
    if (showCreateMemory || showAgentTokens) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDeleteId) {
        setConfirmDeleteId(null);
      } else if (showOmiInstructions) {
        setShowOmiInstructions(false);
      } else {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreateMemory, showAgentTokens, confirmDeleteId, showOmiInstructions]);

  const filteredMemories = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return memories.filter((memory) => {
      const source = sourceOf(memory);
      if (memoryTypeView === 'omi' && source !== 'omi') return false;
      if (memoryTypeView === 'loob' && source === 'omi') return false;

      if (!query) return true;
      const haystack = [
        memory.content,
        memory.analysis?.title,
        memory.analysis?.overview,
        memory.analysis?.mood,
        ...(memory.analysis?.topics || []),
        ...getActionItems(memory),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [memories, searchTerm, memoryTypeView]);

  const dayGroups = useMemo(() => {
    const groups: Array<{ key: string; label: string; items: MemoryEntry[] }> = [];
    const byKey = new Map<string, { key: string; label: string; items: MemoryEntry[] }>();
    for (const memory of filteredMemories) {
      const date = safeDate(memory.createdAt);
      const key = dayKey(date);
      let group = byKey.get(key);
      if (!group) {
        group = { key, label: dayLabel(date), items: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      group.items.push(memory);
    }
    return groups;
  }, [filteredMemories]);

  const selectedMemory = useMemo(
    () => (selectedMemoryId ? memories.find((memory) => memory.id === selectedMemoryId) || null : null),
    [memories, selectedMemoryId],
  );

  const totalCount = memories.length;
  const filteredCount = filteredMemories.length;
  const hasActiveFilters = searchTerm.trim().length > 0 || memoryTypeView !== 'all';

  const clearFilters = () => {
    setSearchTerm('');
    setMemoryTypeView('all');
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCloseCreateMemory = () => {
    setShowCreateMemory(false);
    fetchMemories({ force: true });
  };

  const handleMemorySelect = (id: string) => {
    setSelectedMemoryId(id || null);
    setConfirmDeleteId(null);
  };

  const confirmDelete = async (memory: MemoryEntry) => {
    if (!userId) return;
    setDeletingId(memory.id);
    setError(null);
    try {
      const response = await fetch(
        `/api/memories?id=${encodeURIComponent(memory.id)}&userId=${encodeURIComponent(userId)}`,
        { method: 'DELETE' },
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || `Request failed (${response.status})`);
      }
      const next = memoriesRef.current.filter((entry) => entry.id !== memory.id);
      memoriesRef.current = next;
      setMemories(next);
      if (selectedMemoryId === memory.id) setSelectedMemoryId(null);
      setConfirmDeleteId(null);
    } catch (err: any) {
      console.error('Error removing memory:', err);
      setError('Could not remove that memory. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const renderConfirm = (memory: MemoryEntry) => (
    <div className="mb-confirm" role="group" aria-label="Confirm memory removal">
      <span>Remove this memory for good?</span>
      <div className="mb-confirm-actions">
        <button
          type="button"
          className="mb-btn mb-btn--quiet"
          onClick={() => setConfirmDeleteId(null)}
          disabled={deletingId === memory.id}
        >
          Keep
        </button>
        <button
          type="button"
          className="mb-btn mb-btn--danger"
          onClick={() => confirmDelete(memory)}
          disabled={deletingId === memory.id}
        >
          {deletingId === memory.id ? 'Removing…' : 'Remove'}
        </button>
      </div>
    </div>
  );

  const renderAnalysis = (memory: MemoryEntry) => {
    const topics = (memory.analysis?.topics || []).filter(Boolean).slice(0, 8);
    const actionItems = getActionItems(memory);
    if (topics.length === 0 && actionItems.length === 0) return null;
    return (
      <div className="mb-analysis">
        {topics.length > 0 && (
          <div className="mb-tags" aria-label="Topics">
            {topics.map((topic, i) => (
              <span className="mb-tag" key={`${topic}-${i}`}>{topic}</span>
            ))}
          </div>
        )}
        {actionItems.length > 0 && (
          <div className="mb-actions">
            <span className="mb-actions-title">Next steps</span>
            <ul className="mb-actions-list">
              {actionItems.map((item, i) => (
                <li key={`${item}-${i}`}>
                  <span className="mb-action-check" aria-hidden="true"><CheckCircleIcon /></span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  const renderCard = (memory: MemoryEntry) => {
    const source = sourceOf(memory);
    const expanded = expandedIds.has(memory.id);
    const isLong = memory.content.length > 340;
    const mood = typeof memory.analysis?.mood === 'string' ? memory.analysis.mood.trim() : '';
    const time = timeLabel(memory.createdAt);
    const isConfirming = confirmDeleteId === memory.id;

    return (
      <article className={`mb-card mb-card--${source}`} key={memory.id}>
        <header className="mb-card-head">
          <div className="mb-card-meta">
            <span className={`mb-badge mb-badge--${source}`}>{source === 'omi' ? 'Omi' : 'Loob'}</span>
            {time && <span className="mb-time">{time}</span>}
            {mood && <span className="mb-mood">{mood}</span>}
          </div>
          <button
            type="button"
            className="mb-icon-btn mb-card-delete"
            aria-label={`Remove memory from ${dayLabel(safeDate(memory.createdAt))}`}
            title="Remove memory"
            onClick={() => setConfirmDeleteId(isConfirming ? null : memory.id)}
          >
            <TrashIcon />
          </button>
        </header>

        <div className={`mb-card-body ${isLong && !expanded ? 'is-clamped' : ''}`}>
          {renderContent(memory)}
        </div>

        {isLong && (
          <button
            type="button"
            className="mb-expand"
            onClick={() => toggleExpanded(memory.id)}
            aria-expanded={expanded}
          >
            {expanded ? 'Show less' : 'Show more'}
            <ChevronIcon up={expanded} />
          </button>
        )}

        {renderAnalysis(memory)}
        {isConfirming && renderConfirm(memory)}
      </article>
    );
  };

  const renderList = () => {
    if (dayGroups.length === 0) {
      return (
        <div className="mb-state mb-state--compact">
          <div className="mb-state-glyph" aria-hidden="true"><SearchIcon /></div>
          <h3>No matches</h3>
          <p>
            {searchTerm.trim()
              ? `Nothing in your memory bank matches “${searchTerm.trim()}”.`
              : 'No memories in this filter yet.'}
          </p>
          {hasActiveFilters && (
            <button type="button" className="mb-btn mb-btn--ghost" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="mb-timeline">
        {dayGroups.map((group) => (
          <section className="mb-day" key={group.key} aria-label={group.label}>
            <div className="mb-day-head">
              <span className="mb-day-label">{group.label}</span>
              <span className="mb-day-count">{group.items.length}</span>
              <span className="mb-day-line" aria-hidden="true" />
            </div>
            <div className="mb-day-items">
              {group.items.map(renderCard)}
            </div>
          </section>
        ))}
      </div>
    );
  };

  const renderGraph = () => (
    <div className="mb-graph-layout">
      <div className="mb-graph-stage">
        <MemoryGraph
          userId={userId}
          selectedMemoryId={selectedMemoryId || undefined}
          onMemorySelect={handleMemorySelect}
        />
      </div>
      <aside className="mb-detail" aria-label="Selected memory">
        {selectedMemory ? (
          <>
            <div className="mb-detail-head">
              <div>
                <span className="mb-detail-eyebrow">Selected memory</span>
                <span className="mb-detail-time">
                  {selectedMemory && safeDate(selectedMemory.createdAt)
                    ? format(safeDate(selectedMemory.createdAt) as Date, 'MMM d, yyyy · h:mm a')
                    : ''}
                </span>
              </div>
              <button
                type="button"
                className="mb-icon-btn mb-icon-btn--sm"
                aria-label="Clear selected memory"
                onClick={() => setSelectedMemoryId(null)}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="mb-detail-card">
              <span className={`mb-badge mb-badge--${sourceOf(selectedMemory)}`}>
                {sourceOf(selectedMemory) === 'omi' ? 'Omi' : 'Loob'}
              </span>
              <div className="mb-detail-content">
                {renderContent(selectedMemory)}
              </div>
              {renderAnalysis(selectedMemory)}
              {confirmDeleteId === selectedMemory.id ? (
                renderConfirm(selectedMemory)
              ) : (
                <button
                  type="button"
                  className="mb-detail-remove"
                  onClick={() => setConfirmDeleteId(selectedMemory.id)}
                >
                  <TrashIcon /> Remove memory
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="mb-detail-empty">
            <div className="mb-detail-icon" aria-hidden="true"><GraphIcon /></div>
            <h3>Tap a node</h3>
            <p>Pick a memory on the map to read it here and see what it connects to.</p>
            {totalCount === 1 && (
              <p className="mb-detail-hint">Add another memory and links will appear as themes overlap.</p>
            )}
          </div>
        )}
      </aside>
    </div>
  );

  const showInitialLoading = loading && totalCount === 0;
  const showInitialError = !loading && Boolean(error) && totalCount === 0;
  const showEmptyState = !loading && !error && totalCount === 0;

  const bodyMode = viewMode === 'graph' && totalCount > 0 && !showInitialLoading && !showInitialError && !showEmptyState;
  const emptyMode = showInitialLoading || showInitialError || showEmptyState;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="memory-bank-overlay"
      onMouseDown={(e) => {
        (e.currentTarget as HTMLDivElement).dataset.down = e.target === e.currentTarget ? '1' : '0';
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.dataset.down === '1') onClose();
        e.currentTarget.dataset.down = '0';
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="memory-bank-title"
        className="memory-bank-container"
      >
        <header className="mb-head">
          <div className="mb-head-copy">
            <p className="mb-eyebrow">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a6 6 0 0 0-4 10.5V16a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.5A6 6 0 0 0 12 3Z" />
                <path d="M10 21h4M9.5 19h5" />
              </svg>
              What your circle knows
            </p>
            <div className="mb-title-row">
              <h2 id="memory-bank-title" className="mb-title">Memory Archive</h2>
              {!loading && totalCount > 0 && (
                <span className="mb-count" title={`${filteredCount} shown of ${totalCount}`}>
                  {hasActiveFilters ? `${filteredCount} of ${totalCount}` : `${totalCount}`}
                </span>
              )}
            </div>
          </div>
          <div className="mb-head-actions">
            <button
              type="button"
              className="mb-icon-btn"
              onClick={() => setShowAgentTokens(true)}
              aria-label="Agent tokens"
              title="Agent tokens: connect an external agent"
            >
              <KeyIcon />
            </button>
            <button
              type="button"
              className={`mb-icon-btn ${isRefreshing ? 'is-spinning' : ''}`}
              onClick={() => fetchMemories({ force: true })}
              disabled={isRefreshing || loading}
              aria-label="Refresh memories"
              title="Refresh"
            >
              <RefreshIcon />
            </button>
            <button
              type="button"
              className="mb-close"
              onClick={onClose}
              aria-label="Close memory bank"
            >
              <CloseIcon />
            </button>
          </div>
        </header>

        {totalCount > 0 && (
          <div className="mb-toolbar">
          <div className="mb-tabs" role="tablist" aria-label="Memory view">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              className={`mb-tab ${viewMode === 'list' ? 'is-active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              <ListIcon />
              <span>List</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'graph'}
              className={`mb-tab ${viewMode === 'graph' ? 'is-active' : ''}`}
              onClick={() => setViewMode('graph')}
            >
              <GraphIcon />
              <span>Graph</span>
            </button>
          </div>

          <div className="mb-search">
            <span className="mb-search-icon" aria-hidden="true"><SearchIcon /></span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search memories…"
              aria-label="Search memories"
              autoComplete="off"
              spellCheck={false}
            />
            {searchTerm && (
              <button
                type="button"
                className="mb-search-clear"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
              >
                <CloseIcon />
              </button>
            )}
          </div>

          <button
            type="button"
            className="mb-btn mb-btn--primary mb-btn--compact"
            onClick={() => setShowCreateMemory(true)}
          >
            <SparkIcon />
            <span className="mb-primary-label">Brief companions</span>
          </button>
          </div>
        )}

        {viewMode === 'list' && totalCount > 0 && (
          <div className="mb-filters" role="tablist" aria-label="Memory source">
            <button
              type="button"
              role="tab"
              aria-selected={memoryTypeView === 'all'}
              className={`mb-filter ${memoryTypeView === 'all' ? 'is-active' : ''}`}
              onClick={() => setMemoryTypeView('all')}
            >
              All
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={memoryTypeView === 'loob'}
              className={`mb-filter ${memoryTypeView === 'loob' ? 'is-active' : ''}`}
              onClick={() => setMemoryTypeView('loob')}
            >
              Loob
            </button>
            {FEATURES.omiIntegration && (
              <button
                type="button"
                role="tab"
                aria-selected={memoryTypeView === 'omi'}
                className={`mb-filter ${memoryTypeView === 'omi' ? 'is-active' : ''}`}
                onClick={() => setMemoryTypeView('omi')}
              >
                Omi
              </button>
            )}
          </div>
        )}

        <div className={`mb-body ${bodyMode ? 'mb-body--graph' : ''} ${emptyMode ? 'mb-body--empty' : ''}`}>
          {showInitialLoading && (
            <div className="mb-skeleton-wrap" aria-busy="true" aria-label="Loading memories">
              <div className="mb-skeleton mb-skeleton--head" />
              <div className="mb-skeleton" />
              <div className="mb-skeleton" />
              <div className="mb-skeleton mb-skeleton--short" />
            </div>
          )}

          {showInitialError && (
            <div className="mb-state">
              <div className="mb-state-glyph" aria-hidden="true">✦</div>
              <h3>Your memory bank is out of reach</h3>
              <p>{error}</p>
              <button
                type="button"
                className="mb-btn mb-btn--primary"
                onClick={() => fetchMemories({ force: true })}
              >
                Try again
              </button>
            </div>
          )}

          {showEmptyState && (
            <div className="mb-empty">
              <EmptyArt />
              <p className="mb-empty-eyebrow">Memory archive</p>
              <h3>No memories yet</h3>
              <p className="mb-empty-copy">
                Share a brief (a plan, an update or an ask) and it lands here, searchable and ready for the
                next conversation.
              </p>
              <div className="mb-empty-actions">
                <button
                  type="button"
                  className="mb-btn mb-btn--primary"
                  onClick={() => setShowCreateMemory(true)}
                >
                  <SparkIcon />
                  <span>Brief your companions</span>
                </button>
                {FEATURES.omiIntegration && (
                  <button
                    type="button"
                    className="mb-btn mb-btn--ghost"
                    onClick={() => setShowOmiInstructions((open) => !open)}
                  >
                    Connect Omi
                  </button>
                )}
              </div>
              {FEATURES.omiIntegration && showOmiInstructions && (
                <p className="mb-omi-note">
                  Omi is a companion integration. Connect it from your profile to bring its memories into this
                  archive alongside the briefs you share here.
                </p>
              )}
            </div>
          )}

          {totalCount > 0 && !showInitialLoading && (
            <>
              {error && (
                <div className="mb-error-banner" role="alert">
                  <span>{error}</span>
                  <button type="button" onClick={() => setError(null)} aria-label="Dismiss message">
                    <CloseIcon />
                  </button>
                </div>
              )}
              {viewMode === 'list' ? renderList() : renderGraph()}
            </>
          )}
        </div>
      </div>

      {showAgentTokens && <AgentTokensModal onClose={() => setShowAgentTokens(false)} />}

      {showCreateMemory && (
        <CreateMemory
          isOpen={showCreateMemory}
          onClose={handleCloseCreateMemory}
          onDumpComplete={handleCloseCreateMemory}
          successReturnLabel="Back to memories"
        />
      )}
    </div>,
    document.body,
  );
};

export default MemoryBank;
