import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  ChatAnswer,
  ChatTyping,
  ChatUserBubble,
  ChatWelcome,
  isLongReply,
  splitReasoning,
} from '../ChatAnswer';

const companion = {
  id: 'harmoni',
  name: 'Harmoni',
  icon: '🦋',
  accent: '#b28cff',
  role: "The Explorer's Companion",
  description: 'A starry moth-spirit who reads the room.',
  traits: ['Intuitive', 'Mindful', 'Supportive'],
};

describe('ChatAnswer helpers', () => {
  it('splits reasoning tags out of the visible reply', () => {
    expect(splitReasoning('<think>weigh the options</think>Final answer')).toEqual({
      body: 'Final answer',
      reasoning: 'weigh the options',
    });
  });

  it('keeps an incomplete reasoning block out of the visible body', () => {
    const result = splitReasoning('<think>still thinking');
    expect(result.body).toBe('');
    expect(result.reasoning).toBe('still thinking');
  });

  it('collapses only a very long reply', () => {
    expect(isLongReply('A short reply.')).toBe(false);
    // a three-item answer with links stays open
    const threeItems = Array.from({ length: 3 }, (_, i) => `- Space [Cargo trailer ${i}](/loobrary/x${i}.jpg) — a big one`).join('\n');
    expect(threeItems.length).toBeLessThan(600);
    expect(isLongReply(threeItems)).toBe(false);
    expect(isLongReply('x'.repeat(900))).toBe(false);
    expect(isLongReply('x'.repeat(1201))).toBe(true);
  });

  it('never collapses a reply that is still arriving', () => {
    const long = 'x'.repeat(2000);
    const { container, rerender } = render(
      <ChatAnswer message={{ id: 'm1', role: 'assistant', content: long, streaming: true }} companion={companion} />
    );
    expect(container.querySelector('.chat-reply-card.is-collapsed')).toBeNull();
    expect(screen.queryByRole('button', { name: /Continue reading/i })).toBeNull();
    rerender(<ChatAnswer message={{ id: 'm1', role: 'assistant', content: long }} companion={companion} />);
    expect(screen.getByRole('button', { name: /Continue reading/i })).toBeInTheDocument();
  });
});

describe('ChatWelcome', () => {
  it('renders the companion greeting, starter prompts, and companion disclosure', () => {
    const onPrompt = jest.fn();
    render(
      <ChatWelcome
        companion={companion}
        greeting="Hey there! Harmoni here."
        prompts={['First prompt', 'Second prompt', 'Third prompt']}
        onPrompt={onPrompt}
      />
    );

    expect(screen.getByText('Hey there! Harmoni here.')).toBeInTheDocument();
    expect(screen.getByText('First prompt')).toBeInTheDocument();
    expect(screen.getByText('Second prompt')).toBeInTheDocument();
    expect(screen.getByText('Third prompt')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Second prompt/i }));
    expect(onPrompt).toHaveBeenCalledWith('Second prompt');

    expect(screen.queryByText('Mindful')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Meet Harmoni/i }));
    expect(screen.getByText('Mindful')).toBeInTheDocument();
    expect(screen.getByText('Supportive')).toBeInTheDocument();
  });
});

describe('ChatAnswer', () => {
  it('renders Markdown with safe external links', () => {
    render(
      <ChatAnswer
        message={{
          id: 'a1',
          role: 'assistant',
          content: '# Heading\n\nRead [the docs](https://example.com).',
        }}
        companion={companion}
      />
    );

    expect(screen.getByText('Heading')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'the docs' });
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer noopener');
  });

  it('collapses long answers and reveals them on demand', () => {
    render(
      <ChatAnswer
        message={{ id: 'a2', role: 'assistant', content: 'x'.repeat(1500) }}
        companion={companion}
      />
    );

    const toggle = screen.getByRole('button', { name: /Continue reading/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('.chat-reply-card')).toHaveClass('is-collapsed');

    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /Show less/i })).toHaveAttribute('aria-expanded', 'true');
    expect(document.querySelector('.chat-reply-card')).not.toHaveClass('is-collapsed');
  });

  it('hides reasoning until showReasoning is enabled, then discloses it', () => {
    const message = {
      id: 'a3',
      role: 'assistant',
      content: '<think>The user wants a calm plan.</think>Here is a calm plan.',
    };
    const { rerender } = render(
      <ChatAnswer message={message} companion={companion} />
    );
    expect(screen.queryByRole('button', { name: /Show reasoning/i })).not.toBeInTheDocument();
    expect(screen.getByText('Here is a calm plan.')).toBeInTheDocument();

    rerender(<ChatAnswer message={message} companion={companion} showReasoning />);
    fireEvent.click(screen.getByRole('button', { name: /Show reasoning/i }));
    expect(screen.getByText('The user wants a calm plan.')).toBeInTheDocument();
  });

  it('offers follow-up prompts only for the latest answer', () => {
    const onPrompt = jest.fn();
    const message = { id: 'a4', role: 'assistant', content: 'What next?' };

    const { rerender } = render(
      <ChatAnswer
        message={message}
        companion={companion}
        isLast={false}
        followUps={['Follow up']}
        onPrompt={onPrompt}
      />
    );
    expect(screen.queryByRole('button', { name: /Follow up/i })).not.toBeInTheDocument();

    rerender(
      <ChatAnswer
        message={message}
        companion={companion}
        isLast
        followUps={['Follow up']}
        onPrompt={onPrompt}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Follow up/i }));
    expect(onPrompt).toHaveBeenCalledWith('Follow up');
  });

  it('copies the visible answer body', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(
      <ChatAnswer
        message={{ id: 'a5', role: 'assistant', content: 'Copy this reply.' }}
        companion={companion}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Copy reply/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('Copy this reply.'));
    expect(await screen.findByRole('button', { name: 'Copied' })).toHaveTextContent('Copied');
  });
});

describe('ChatUserBubble and ChatTyping', () => {
  it('renders the user message without a visible handle label', () => {
    render(
      <ChatUserBubble
        message={{ id: 'u1', role: 'user', content: 'Hello Harmoni' }}
        userName="brad"
      />
    );

    const bubble = screen.getByLabelText('brad: Hello Harmoni');
    expect(bubble).toHaveTextContent('Hello Harmoni');
    expect(bubble).not.toHaveTextContent('brad');
  });

  it('announces when a companion is thinking', () => {
    render(<ChatTyping companion={companion} />);
    expect(screen.getByRole('status', { name: 'Harmoni is typing' })).toBeInTheDocument();
    expect(screen.getByText(/Harmoni is thinking/i)).toBeInTheDocument();
  });
});
