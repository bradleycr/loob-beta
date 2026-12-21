'use client';

/**
 * @jest-environment jsdom
 */

import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { DailyQuest } from '../DailyQuest';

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
    jest.clearAllMocks();
    jest.useRealTimers();

    global.navigator.share = jest.fn().mockResolvedValue(true);
    global.navigator.clipboard = {
      writeText: jest.fn().mockResolvedValue(undefined)
    };

    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockQuestData)
      })
    ) as jest.Mock;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.resetAllMocks();
  });

  const renderComponent = async () => {
    const result = render(<DailyQuest {...mockProps} />);
    // Wait for the fetch-driven quest content to render
    await screen.findByText(mockQuestData.quest);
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

  it('marks the quest complete through the API when clicking complete button', async () => {
    await renderComponent();

    const completeButton = screen.getByRole('button', { name: /mark complete/i });
    fireEvent.click(completeButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/daily-quest/complete',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: 'test-user-id',
            questId: mockQuestData.createdAt
          })
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /completed/i })).toBeDisabled();
    });
    expect(screen.getByText('✨ Quest complete!')).toBeInTheDocument();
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
