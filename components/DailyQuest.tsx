'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGlobalState } from './GlobalStateContext';
import './DailyQuest.css';

interface Quest {
  text: string;
  explanation?: string;
  cheatCode?: {
    number: number;
    description: string;
  };
  completed?: boolean;
  createdAt?: string;
}

interface DailyQuestProps {
  hasDumpedToday: boolean;
  onOpenDump: () => void;
  onClose: () => void;
}

const QuestSigil = ({ completed }: { completed?: boolean }) => (
  <svg className="dq-sigil" viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <radialGradient id="dq-sigil-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#ffc857" stopOpacity="0.38" />
        <stop offset="100%" stopColor="#ffc857" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="60" cy="60" r="56" fill="url(#dq-sigil-glow)" />
    <circle cx="60" cy="60" r="42" fill="none" stroke="rgba(255, 200, 87, 0.28)" strokeWidth="1" strokeDasharray="2 5" />
    <circle cx="60" cy="60" r="30" fill="none" stroke="rgba(255, 138, 148, 0.32)" strokeWidth="1.2" />
    <path
      d="M60 22 L66.8 50.4 L94 60 L66.8 69.6 L60 98 L53.2 69.6 L26 60 L53.2 50.4 Z"
      fill={completed ? 'rgba(255, 200, 87, 0.28)' : 'rgba(255, 138, 148, 0.18)'}
      stroke={completed ? '#ffc857' : '#ff9ca4'}
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <circle cx="60" cy="60" r="4.5" fill="#fff3c9" />
    <circle cx="26" cy="32" r="1.8" fill="#fff3c9" opacity="0.8" />
    <circle cx="95" cy="38" r="1.4" fill="#ffd9d4" opacity="0.8" />
    <circle cx="91" cy="91" r="1.6" fill="#ffc857" opacity="0.7" />
  </svg>
);

export const DailyQuest: React.FC<DailyQuestProps> = ({ hasDumpedToday, onOpenDump, onClose }) => {
  const { userId } = useGlobalState();
  const [quest, setQuest] = useState<Quest | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; visible: boolean }>({ message: '', visible: false });
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const overlayMouseDown = useRef(false);

  const checkQuestExpiry = (questCreatedAt: string) => {
    const createdDate = new Date(questCreatedAt);
    const now = new Date();

    // Reset at midnight UTC
    const midnight = new Date(now);
    midnight.setUTCHours(0, 0, 0, 0);

    return createdDate < midnight;
  };

  const fetchQuest = async () => {
    if (!userId) return;

    setLoading(true);
    try {
      const response = await fetch(`/api/daily-quest?userId=${userId}`);
      const data = await response.json();

      if (response.ok) {
        // If quest exists but is expired, don't set it
        if (data.createdAt && checkQuestExpiry(data.createdAt)) {
          setQuest(null);
        } else {
          setQuest({
            text: data.quest,
            explanation: data.explanation,
            cheatCode: data.cheatCode,
            completed: Boolean(data.completed),
            createdAt: data.createdAt
          });
        }
      } else {
        console.error('Failed to fetch quest:', data.error);
      }
    } catch (error) {
      console.error('Error fetching quest:', error);
    } finally {
      setLoading(false);
    }
  };

  // Fetch quest when component mounts or hasDumpedToday changes
  useEffect(() => {
    if (hasDumpedToday) {
      fetchQuest();
    }
  }, [hasDumpedToday, userId]);

  // Check for quest expiry every minute
  useEffect(() => {
    if (!quest?.createdAt) return;

    const checkInterval = setInterval(() => {
      if (checkQuestExpiry(quest.createdAt!)) {
        setQuest(null);
      }
    }, 60000); // Check every minute

    return () => clearInterval(checkInterval);
  }, [quest?.createdAt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    const hadModalClass = document.body.classList.contains('modal-open');
    document.body.style.overflow = 'hidden';
    document.body.classList.add('modal-open');
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      if (!hadModalClass) document.body.classList.remove('modal-open');
      window.clearTimeout(timer);
    };
  }, []);

  const handleRefresh = () => {
    fetchQuest();
  };

  const handleComplete = async () => {
    if (!quest || quest.completed || !userId) return;

    if (!quest.createdAt) {
      setToast({ message: 'Could not find this move. Refresh and try again.', visible: true });
      setTimeout(() => {
        setToast(prev => ({ ...prev, visible: false }));
      }, 3000);
      return;
    }

    try {
      const response = await fetch('/api/daily-quest/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, questId: quest.createdAt }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to complete quest');
      }

      setQuest(prev => (prev ? { ...prev, completed: true } : prev));
      setToast({ message: 'Move marked done.', visible: true });
    } catch (error) {
      console.error('Error completing move:', error);
      setToast({ message: 'Could not update that move. Try again.', visible: true });
    }

    setTimeout(() => {
      setToast(prev => ({ ...prev, visible: false }));
    }, 3000);
  };

  const handleShare = async () => {
    if (!quest) return;

    const shareText = `Loob suggested one next step for today. Can you help me with it?\n\n"${quest.text}"\n\n${
      quest.cheatCode
        ? `Shortcut #${quest.cheatCode.number}: ${quest.cheatCode.description}`
        : ''
    }`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: 'A next step from Loob',
          text: shareText,
          url: window.location.origin
        });
      } else {
        // Fallback for browsers that don't support Web Share API
        await navigator.clipboard.writeText(shareText);
        setToast({ message: 'Copied to clipboard', visible: true });
        setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 2200);
      }
    } catch (error) {
      console.error('Error sharing:', error);
    }
  };

  if (typeof document === 'undefined') return null;

  const shell = (children: React.ReactNode) =>
    createPortal(
      <div
        className="dq-overlay"
        onMouseDown={(e) => {
          overlayMouseDown.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          if (overlayMouseDown.current && e.target === e.currentTarget) onClose();
          overlayMouseDown.current = false;
        }}
      >
        <div
          className="dq-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="daily-quest-title"
          data-testid="daily-quest"
        >
          <header className="dq-head">
            <div>
              <p className="dq-eyebrow">
                <span className="dq-eyebrow-dot" aria-hidden="true">✦</span> Today's move
              </p>
              <h2 id="daily-quest-title" className="dq-title">
                {!hasDumpedToday ? 'Want a quick nudge?' : loading ? 'Finding one next step' : quest ? "Today's move" : 'Nothing queued'}
              </h2>
            </div>
            <button
              ref={closeRef}
              type="button"
              className="dq-close"
              onClick={onClose}
              aria-label="Close today's move"
            >
              ✕
            </button>
          </header>
          {children}
        </div>
      </div>,
      document.body
    );

  // Locked state
  if (!hasDumpedToday) {
    return shell(
      <div className="dq-body dq-body--locked">
        <div className="dq-locked-art">
          <QuestSigil />
        </div>
        <p className="dq-locked-lead">One useful next step, if there is one.</p>
        <p className="dq-locked-text">
          Brief your companions on what you&apos;re working on. If there&apos;s a concrete
          move worth making, it lands here — no streak, no homework.
        </p>
        <div className="dq-locked-steps" aria-hidden="true">
          <span className="is-current"><i>1</i> Brief</span>
          <b />
          <span><i>2</i> Get one move</span>
          <b />
          <span><i>3</i> Go do it</span>
        </div>
        <button type="button" className="dq-btn dq-btn--primary" onClick={onOpenDump}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
          </svg>
          Update companions
        </button>
      </div>
    );
  }

  // Loading state
  if (loading) {
    return shell(
      <div className="dq-body">
        <div className="dq-skeleton" aria-label="Loading today's move">
          <div className="dq-skeleton-orb" />
          <div className="dq-skeleton-line dq-skeleton-line--lg" />
          <div className="dq-skeleton-line" />
          <div className="dq-skeleton-line dq-skeleton-line--short" />
          <div className="dq-skeleton-card" />
        </div>
      </div>
    );
  }

  if (!quest) {
    return shell(
      <div className="dq-body dq-body--empty">
        <div className="dq-locked-art">
          <QuestSigil />
        </div>
        <p className="dq-locked-lead">Nothing queued today.</p>
        <p className="dq-locked-text">Your last brief didn&apos;t turn into a specific move. Check again, or add an update.</p>
        <button type="button" className="dq-btn dq-btn--primary" onClick={handleRefresh}>
          Check again
        </button>
      </div>
    );
  }

  // Active quest state
  const questLine = quest.text.replace(/^Your (quest|move) today:\s*/i, '');

  return shell(
    <>
      {toast.visible && (
        <div className="dq-toast" role="status" aria-live="polite">
          {toast.message}
        </div>
      )}
      <div className="dq-body">
        <section className={`dq-quest-card ${quest.completed ? 'is-complete' : ''}`}>
          <div className="dq-quest-top">
            <span className="dq-kicker">
              <span aria-hidden="true">✦</span> Your move
            </span>
            <span className={`dq-status ${quest.completed ? 'is-done' : ''}`}>
              {quest.completed ? 'Done' : 'Optional'}
            </span>
          </div>
          <div className="dq-quest-main">
            <p className="dq-quest-text">{questLine}</p>
            <div className="dq-quest-art">
              <QuestSigil completed={quest.completed} />
            </div>
          </div>
          {quest.explanation && (
            <p className="dq-explanation">{quest.explanation}</p>
          )}
        </section>

        {quest.cheatCode && (
          <section className="dq-cheat">
            <div className="dq-cheat-badge" aria-hidden="true">
              <small>#</small>
              <strong>{quest.cheatCode.number}</strong>
            </div>
            <div className="dq-cheat-copy">
              <span className="dq-cheat-label">Shortcut {quest.cheatCode.number}</span>
              <p className="dq-cheat-text">{quest.cheatCode.description}</p>
            </div>
          </section>
        )}

        <div className="dq-actions">
          <button
            type="button"
            onClick={handleComplete}
            disabled={quest.completed}
            className={`btn-gradient dq-btn dq-btn--primary ${quest.completed ? 'is-complete' : ''}`}
          >
            {quest.completed ? (
              <>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                Done
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 12 5 5L20 7" />
                </svg>
                Mark done
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="btn-fleshy dq-btn dq-btn--secondary"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98" />
            </svg>
            Ask for help
          </button>
        </div>
      </div>
    </>
  );
};
