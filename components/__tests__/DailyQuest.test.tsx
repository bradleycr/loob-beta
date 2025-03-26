'use client';

/**
 * @jest-environment jsdom
 */

import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { DailyQuest } from '../DailyQuest';
import { GlobalStateProvider } from '../GlobalStateContext';

// Mock the GlobalStateContext
jest.mock('../GlobalStateContext', () => ({
  ...jest.requireActual('../GlobalStateContext'),
  useGlobalState: () => ({
    userId: 'test-user-id'
  })
}));

describe('DailyQuest', () => {
  const mockProps = {
    hasDumpedToday: true,
    onOpenDump: jest.fn(),
    onClose: jest.fn(),
  };

  const mockQuestData = {
    quest: "Test quest",
    explanation: "Test explanation",
    cheatCode: {
      number: 42,
      description: "The meaning of life, the universe, and everything"
    },
    createdAt: new Date().toISOString()
  };

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Mock navigator.share
    global.navigator.share = jest.fn().mockResolvedValue(true);
    
    // Mock navigator.clipboard
    global.navigator.clipboard = {
      writeText: jest.fn().mockResolvedValue(undefined)
    };

    // Mock fetch
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockQuestData)
      })
    ) as jest.Mock;

    // Mock timers
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.resetAllMocks();
  });

  const renderComponent = async () => {
    const result = render(<DailyQuest {...mockProps} />);
    
    // Wait for initial loading state to complete
    await waitFor(() => {
      expect(screen.queryByText(/Loading/i)).not.toBeInTheDocument();
    });

    return result;
  };

  it('renders without crashing', async () => {
    await renderComponent();
    expect(screen.getByText(mockQuestData.quest)).toBeInTheDocument();
  });

  it('displays cheat code information correctly', async () => {
    await renderComponent();
    expect(screen.getByText(`Cheat Code ${mockQuestData.cheatCode.number}`)).toBeInTheDocument();
    expect(screen.getByText(mockQuestData.cheatCode.description)).toBeInTheDocument();
  });

  it('uses correct button styling', async () => {
    await renderComponent();
    const completeButton = screen.getByRole('button', { name: /mark complete/i });
    const shareButton = screen.getByRole('button', { name: /share quest/i });
    
    expect(completeButton).toHaveClass('btn-gradient');
    expect(shareButton).toHaveClass('btn-fleshy');
  });

  it('shows feature coming soon message when clicking complete button', async () => {
    await renderComponent();
    
    const completeButton = screen.getByRole('button', { name: /mark complete/i });
    await userEvent.click(completeButton);
    
    // Check that toast message appears
    expect(screen.getByText('✨ Feature coming soon!')).toBeInTheDocument();
    
    // Fast-forward timers
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    
    // Check that toast message is gone
    await waitFor(() => {
      expect(screen.queryByText('✨ Feature coming soon!')).not.toBeInTheDocument();
    });
  });

  it('handles share functionality with Web Share API', async () => {
    await renderComponent();
    
    const shareButton = screen.getByRole('button', { name: /share quest/i });
    await userEvent.click(shareButton);
    
    await waitFor(() => {
      expect(navigator.share).toHaveBeenCalledWith({
        title: 'My Daily Quest from Loob',
        text: expect.stringContaining(mockQuestData.quest),
        url: expect.any(String)
      });
    });
  });

  it('handles share functionality fallback when Web Share API is not available', async () => {
    // Remove Web Share API
    delete (global.navigator as any).share;
    
    await renderComponent();
    
    const shareButton = screen.getByRole('button', { name: /share quest/i });
    await userEvent.click(shareButton);
    
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining(mockQuestData.quest)
      );
    });
  });
});
