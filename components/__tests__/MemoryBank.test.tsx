import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryBank } from '../MemoryBank';
import { GlobalStateProvider } from '../GlobalStateContext';
import '@testing-library/jest-dom';

// Mock the GlobalStateContext hook
jest.mock('../GlobalStateContext', () => {
  const originalModule = jest.requireActual('../GlobalStateContext');
  
  return {
    ...originalModule,
    useGlobalState: () => ({
      userId: 'test-user-id',
    }),
    GlobalStateProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

// Mock the fetch function
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve([
      {
        id: 'memory-1',
        content: 'Test memory content',
        createdAt: new Date().toISOString(),
        pseudonym: 'Test User',
        analysis: {
          mood: 'happy',
          topics: ['test', 'memory'],
          actionItems: ['action 1', 'action 2'],
          sentiment: 'positive'
        },
        metadata: {
          source: 'daily_dump',
          version: '1.0',
          hasEmbedding: true
        }
      }
    ]),
  })
) as jest.Mock;

describe('MemoryBank Component', () => {
  const mockOnClose = jest.fn();
  const mockSetView = jest.fn();
  
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderComponent = (props = {}) => {
    return render(
      <GlobalStateProvider>
        <MemoryBank onClose={mockOnClose} setView={mockSetView} {...props} />
      </GlobalStateProvider>
    );
  };

  it('renders the component correctly', () => {
    renderComponent();
    
    expect(screen.getByText('Memory Bank')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search your memories...')).toBeInTheDocument();
  });

  it('shows loading state initially', () => {
    renderComponent();
    
    expect(screen.getByText('Loading your memories...')).toBeInTheDocument();
  });

  it('fetches and displays memories', async () => {
    renderComponent();
    
    // Wait for memories to load
    await waitFor(() => {
      expect(screen.queryByText('Loading your memories...')).not.toBeInTheDocument();
    });
    
    // Check that fetch was called with the correct endpoint
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/memories?userId=test-user-id&limit=100'
    );
    
    // Verify memory content is displayed
    await waitFor(() => {
      expect(screen.getByText('Test memory content')).toBeInTheDocument();
      expect(screen.getByText('happy')).toBeInTheDocument();
      
      // Get the Topics section and check for the test topic
      const topicsList = screen.getByRole('list', { name: 'Topics' });
      expect(within(topicsList).getByText('test')).toBeInTheDocument();
      expect(within(topicsList).getByText('memory')).toBeInTheDocument();
    });
  });

  it('filters memories by search term', async () => {
    const user = userEvent.setup();
    renderComponent();
    
    // Wait for memories to load
    await waitFor(() => {
      expect(screen.queryByText('Loading your memories...')).not.toBeInTheDocument();
    });
    
    // Enter search term
    const searchInput = screen.getByPlaceholderText('Search your memories...');
    await user.type(searchInput, 'nonexistent');
    
    // Should show no memories found message
    await waitFor(() => {
      expect(screen.getByText('No memories found matching your filters')).toBeInTheDocument();
    });
    
    // Clear search
    await user.clear(searchInput);
    
    // Memory should reappear
    await waitFor(() => {
      expect(screen.getByText('Test memory content')).toBeInTheDocument();
    });
  });

  it('calls onClose when the close button is clicked', async () => {
    const user = userEvent.setup();
    renderComponent();
    
    const closeButton = screen.getByRole('button', { name: /close/i });
    await user.click(closeButton);
    
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('calls setView when the Connect Omi button is clicked', async () => {
    const user = userEvent.setup();
    renderComponent();
    
    // Wait for memories to load
    await waitFor(() => {
      expect(screen.queryByText('Loading your memories...')).not.toBeInTheDocument();
    });
    
    const connectOmiButton = screen.getByRole('button', { name: /Connect Omi device/i });
    await user.click(connectOmiButton);
    
    expect(mockSetView).toHaveBeenCalledTimes(1);
    expect(mockSetView).toHaveBeenCalledWith('Profile');
  });

  it('handles error state', async () => {
    // Override the fetch mock to simulate an error
    (global.fetch as jest.Mock).mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        json: () => Promise.resolve({ error: 'Failed to fetch memories' }),
      })
    );
    
    renderComponent();
    
    // Wait for error message to be displayed
    await waitFor(() => {
      expect(screen.getByText('Failed to load your memories. Please try again.')).toBeInTheDocument();
    });
    
    // Try again button should be visible
    expect(screen.getByRole('button', { name: /try loading memories again/i })).toBeInTheDocument();
  });
}); 