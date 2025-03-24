import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TelegramLinkModal } from '../TelegramLinkModal';
import '@testing-library/jest-dom';

// Mock the Modal component
jest.mock('../ui/Modal', () => ({
  Modal: ({ title, onClose, children }: any) => (
    <div role="dialog" aria-modal="true">
      <h2>{title}</h2>
      <button onClick={onClose}>Close</button>
      <div>{children}</div>
    </div>
  ),
}));

describe('TelegramLinkModal Component', () => {
  const mockOnClose = jest.fn();
  
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders loading state correctly', () => {
    render(
      <TelegramLinkModal
        telegramCode={null}
        isLoading={true}
        error={null}
        onClose={mockOnClose}
      />
    );
    
    expect(screen.getByText('Generating code...')).toBeInTheDocument();
    expect(screen.getByText('Link Telegram Account')).toBeInTheDocument();
  });

  it('renders error state correctly', () => {
    const errorMessage = 'Failed to generate code';
    render(
      <TelegramLinkModal
        telegramCode={null}
        isLoading={false}
        error={errorMessage}
        onClose={mockOnClose}
      />
    );
    
    expect(screen.getByText(errorMessage)).toBeInTheDocument();
  });

  it('renders telegram code correctly', () => {
    const mockCode = {
      code: 'ABC123',
      expiresAt: new Date(Date.now() + 600000).toISOString() // 10 minutes from now
    };
    
    render(
      <TelegramLinkModal
        telegramCode={mockCode}
        isLoading={false}
        error={null}
        onClose={mockOnClose}
      />
    );
    
    expect(screen.getByText('ABC123')).toBeInTheDocument();
    expect(screen.getByText(/Your linking code/)).toBeInTheDocument();
    expect(screen.getByText(/Open Telegram and search for/)).toBeInTheDocument();
  });

  it('shows no code available message when telegramCode is null and not loading', () => {
    render(
      <TelegramLinkModal
        telegramCode={null}
        isLoading={false}
        error={null}
        onClose={mockOnClose}
      />
    );
    
    expect(screen.getByText('No code available. Please try again.')).toBeInTheDocument();
  });

  it('calls onClose when Done button is clicked', async () => {
    const user = userEvent.setup();
    const mockCode = {
      code: 'ABC123',
      expiresAt: new Date(Date.now() + 600000).toISOString()
    };
    
    render(
      <TelegramLinkModal
        telegramCode={mockCode}
        isLoading={false}
        error={null}
        onClose={mockOnClose}
      />
    );
    
    const doneButton = screen.getByRole('button', { name: 'Done' });
    await user.click(doneButton);
    
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('formats expiration time correctly', () => {
    // Create a time 10 minutes in the future
    const futureTime = new Date(Date.now() + 600000).toISOString();
    const mockCode = {
      code: 'ABC123',
      expiresAt: futureTime
    };
    
    render(
      <TelegramLinkModal
        telegramCode={mockCode}
        isLoading={false}
        error={null}
        onClose={mockOnClose}
      />
    );
    
    // We check for any text that mentions expiration
    // The exact format will depend on the date-fns formatting
    expect(screen.getByText(/Your linking code.*expires/)).toBeInTheDocument();
  });
}); 