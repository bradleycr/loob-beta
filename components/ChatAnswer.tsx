'use client';

import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
} from '@headlessui/react';
import {
  ArrowUpRight,
  Brain,
  Check,
  ChevronDown,
  Copy,
} from 'lucide-react';
import { dispatchLoobOpen, parseLoobHref } from '@/lib/deepLinks';
import { GenUICard, type CardAction } from './GenUICard';

export interface ChatCompanionLite {
  id?: string;
  name?: string;
  icon?: string | null;
  accent?: string;
  role?: string;
  description?: string;
  traits?: string[];
  isBaseCompanion?: boolean;
}

export interface ChatMemoryData {
  id: string;
  type: 'want-to-know' | 'looking-for' | 'something-else';
  content: string;
  keywords: string[];
  createdAt: string;
}

export interface ChatMessageUI {
  type?: string;
  memoryData?: ChatMemoryData;
}

export interface ChatMessageData {
  id?: string;
  role: 'user' | 'assistant' | 'system' | string;
  content: string;
  ui?: ChatMessageUI;
  /** True while the text is still arriving token by token — never collapse then. */
  streaming?: boolean;
}

/**
 * Split DeepSeek-style reasoning tags out of the visible reply.
 * Incomplete (still-streaming) tags keep the reasoning in the disclosure and
 * leave the visible body empty rather than leaking raw markup into the chat.
 */
export function splitReasoning(content: string): {
  body: string;
  reasoning: string | null;
} {
  if (!content) return { body: '', reasoning: null };

  const reasoningParts: string[] = [];
  const cleaned = content.replace(
    /<think(?:ing)?>([\s\S]*?)(?:<\/think(?:ing)?>|$)/gi,
    (_match, inner: string) => {
      const text = inner.trim();
      if (text) reasoningParts.push(text);
      return '';
    }
  );

  const body = cleaned.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '').trim();

  return {
    body,
    reasoning: reasoningParts.length ? reasoningParts.join('\n\n') : null,
  };
}

/** Collapse only a genuinely long reply; a three-item answer must stay open. */
export const LONG_REPLY_CHARS = 1200;

export function isLongReply(body: string): boolean {
  if (!body) return false;
  return body.length > LONG_REPLY_CHARS;
}

const markdownComponents = {
  h1: ({ children }: { children?: React.ReactNode }) => (
    <h2 className="chat-md-heading chat-md-heading-lg">{children}</h2>
  ),
  h2: ({ children }: { children?: React.ReactNode }) => (
    <h3 className="chat-md-heading">{children}</h3>
  ),
  h3: ({ children }: { children?: React.ReactNode }) => (
    <h4 className="chat-md-heading chat-md-heading-sm">{children}</h4>
  ),
  a: ({ children, href }: { children?: React.ReactNode; href?: string }) => {
    // Links into the app (Loobricates, listings, map places) open in one tap
    // through the shell's open event instead of a new tab.
    const inApp = parseLoobHref(href);
    if (inApp) {
      return (
        <a
          href={href}
          data-loob-open={`${inApp.kind}:${inApp.id}`}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
            event.preventDefault();
            dispatchLoobOpen(inApp);
          }}
        >
          {children}
        </a>
      );
    }
    return (
      <a href={href} target="_blank" rel="noreferrer noopener">
        {children}
        <ArrowUpRight aria-hidden className="chat-md-link-icon" />
      </a>
    );
  },
  table: ({ children }: { children?: React.ReactNode }) => (
    <div className="chat-md-table-wrap">
      <table>{children}</table>
    </div>
  ),
};

interface ChatWelcomeProps {
  companion: ChatCompanionLite;
  greeting: string;
  prompts: string[];
  onPrompt: (prompt: string) => void;
}

export function ChatWelcome({
  companion,
  greeting,
  prompts,
  onPrompt,
}: ChatWelcomeProps) {
  const name =
    companion.name || (companion.isBaseCompanion ? 'Loob' : 'your companion');
  const traits = companion.traits || [];

  return (
    <section className="chat-welcome" data-testid="chat-welcome">
      <div className="chat-welcome-message">
        <h1 className="chat-welcome-title">{greeting}</h1>
      </div>

      {companion.description ? (
        <p className="chat-welcome-bio">{companion.description}</p>
      ) : null}

      {prompts.length > 0 ? (
        <div className="chat-welcome-deck">
          <div className="chat-deck-head">
            <span className="chat-deck-label">Dump it here</span>
            <span className="chat-deck-hint">type it or talk, it all counts</span>
          </div>
          <div className="chat-prompt-grid">
            {prompts.slice(0, 3).map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="chat-prompt-card"
                onClick={() => onPrompt?.(prompt)}
              >
                <span className="chat-prompt-text">{prompt}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {traits.length > 0 && (
        <Disclosure as="div" className="chat-welcome-about">
          {({ open }) => (
            <>
              <DisclosureButton className="chat-disclosure-btn">
                <span className="chat-disclosure-label">Meet {name}</span>
                <ChevronDown
                  aria-hidden
                  className={`chat-disclosure-chevron ${open ? 'is-open' : ''}`}
                />
              </DisclosureButton>
              <DisclosurePanel className="chat-disclosure-panel chat-about-panel">
                {traits.length > 0 ? (
                  <div className="chat-about-traits">
                    {traits.map((trait) => (
                      <span key={trait} className="chat-trait-chip">
                        {trait}
                      </span>
                    ))}
                  </div>
                ) : null}
                <p className="chat-about-footnote">
                  {name}&apos;s traits shape the tone of this conversation.
                </p>
              </DisclosurePanel>
            </>
          )}
        </Disclosure>
      )}
    </section>
  );
}

interface ChatAnswerProps {
  message: ChatMessageData;
  companion: ChatCompanionLite;
  isLast?: boolean;
  showReasoning?: boolean;
  followUps?: string[];
  onPrompt?: (prompt: string) => void;
}

export function ChatAnswer({
  message,
  companion,
  isLast = false,
  showReasoning = false,
  followUps = [],
  onPrompt,
}: ChatAnswerProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { body, reasoning } = useMemo(
    () => splitReasoning(message.content || ''),
    [message.content]
  );
  const longReply = !message.streaming && isLongReply(body);
  const name =
    companion.name || (companion.isBaseCompanion ? 'Loob' : 'Companion');
  const role = companion.role || '';

  const memory = message.ui?.type === 'memory-created' ? message.ui.memoryData : null;

  const memoryActions: CardAction[] = [];
  if (memory && memory.type === 'looking-for' && onPrompt) {
    memoryActions.push({
      label: 'Search now',
      type: 'primary',
      action: () => onPrompt(`Find: ${memory.content}`),
    });
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(body || message.content || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const visibleFollowUps = isLast && onPrompt ? followUps.slice(0, 3) : [];

  return (
    <article
      className="chat-turn is-assistant"
      data-testid="assistant-message"
    >
      <div className="chat-turn-content">
        <header className="chat-turn-meta">
          <span className="chat-turn-name">{name}</span>
          {role ? <span className="chat-turn-role">{role}</span> : null}
        </header>

        <div className={`chat-reply-card ${longReply && !expanded ? 'is-collapsed' : ''}`}>
          {body ? (
            <div className="chat-md">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={markdownComponents as any}
              >
                {body}
              </ReactMarkdown>
            </div>
          ) : null}

          {longReply ? (
            <button
              type="button"
              className="chat-read-toggle"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? 'Show less' : 'Continue reading'}
              <ChevronDown
                aria-hidden
                className={`chat-read-chevron ${expanded ? 'is-open' : ''}`}
              />
            </button>
          ) : null}

          {memory ? (
            <div className="chat-memory-card">
              <GenUICard
                title={
                  memory.type === 'want-to-know'
                    ? 'Memory saved'
                    : memory.type === 'looking-for'
                      ? 'Search request'
                      : 'Note saved'
                }
                type="memory"
                data={{
                  content: memory.content,
                  keywords: memory.keywords,
                  createdAt: memory.createdAt,
                }}
                actions={memoryActions}
              />
            </div>
          ) : null}

          {showReasoning && reasoning ? (
            <Disclosure as="div" className="chat-disclosure chat-reasoning">
              {({ open }) => (
                <>
                  <DisclosureButton className="chat-disclosure-btn chat-reasoning-btn">
                    <span className="chat-disclosure-label">
                      <Brain aria-hidden className="chat-inline-icon" />
                      {open ? 'Hide reasoning' : 'Show reasoning'}
                    </span>
                    <ChevronDown
                      aria-hidden
                      className={`chat-disclosure-chevron ${open ? 'is-open' : ''}`}
                    />
                  </DisclosureButton>
                  <DisclosurePanel className="chat-disclosure-panel chat-reasoning-panel">
                    <p className="chat-reasoning-text">{reasoning}</p>
                  </DisclosurePanel>
                </>
              )}
            </Disclosure>
          ) : null}

          <footer className="chat-turn-actions">
            <button
              type="button"
              className="chat-action-btn"
              onClick={handleCopy}
              aria-label={copied ? 'Copied' : 'Copy reply'}
            >
              {copied ? (
                <Check aria-hidden className="chat-inline-icon" />
              ) : (
                <Copy aria-hidden className="chat-inline-icon" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </footer>
        </div>

        {visibleFollowUps.length > 0 ? (
          <div className="chat-followups">
            <span className="chat-followups-label">Keep going</span>
            <div className="chat-followup-row">
              {visibleFollowUps.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="chat-followup-chip"
                  onClick={() => onPrompt?.(prompt)}
                >
                  {prompt}
                  <ArrowUpRight aria-hidden className="chat-inline-icon" />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

export function ChatUserBubble({
  message,
  userName,
}: {
  message: ChatMessageData;
  userName?: string;
}) {
  return (
    <div className="chat-turn is-user" data-testid="user-message">
      <div
        className="chat-user-bubble"
        aria-label={`${userName || 'You'}: ${message.content}`}
      >
        <p className="chat-user-text">{message.content}</p>
      </div>
    </div>
  );
}

export function ChatTyping({
  companion,
  label = 'Thinking',
}: {
  companion: ChatCompanionLite;
  label?: string;
}) {
  const name =
    companion.name || (companion.isBaseCompanion ? 'Loob' : 'Companion');
  return (
    <div
      className="chat-turn is-assistant chat-typing-turn"
      role="status"
      aria-live="polite"
      aria-label={`${name} is typing`}
      data-testid="chat-typing"
    >
      <div className="chat-turn-content">
        <div className="chat-typing-bubble">
          <span className="chat-typing-label">{name} is {label.toLowerCase()}</span>
          <span className="chat-typing-dots" aria-hidden>
            <span className="chat-typing-dot" />
            <span className="chat-typing-dot" />
            <span className="chat-typing-dot" />
          </span>
        </div>
      </div>
    </div>
  );
}
