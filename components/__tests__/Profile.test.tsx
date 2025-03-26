'use client';

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Profile } from '../Profile';
import { GlobalStateProvider, useGlobalState } from '../GlobalStateContext';
import '@testing-library/jest-dom';

// Mock the fetch function
global.fetch = jest.fn();

// Mock functions for view and loobricate management
const mockSetView = jest.fn();
const mockGlobalSetActiveLoobricate = jest.fn();

// Mock the DailyDump component
jest.mock('../DailyDump', () => ({
  DailyDump: ({ isOpen, onClose, onDumpComplete }: any) => (
    <div role="dialog" aria-label="Daily Dump">
      <button onClick={onClose}>Close</button>
      <button onClick={onDumpComplete}>Complete Dump</button>
    </div>
  )
}));

// Mock entries data
const mockEntries = [
  {
    id: 'entry-1',
    title: 'Test Entry 1',
    description: 'Test Description 1',
    offeringType: 'venue',
    photos: ['https://test.com/photo1.jpg'],
    createdAt: '2024-02-27T00:00:00Z',
    status: 'available',
    loobricateId: 'test-loobricate-1',
    createdBy: 'test-user',
    creatorPseudonym: 'TestUser',
    location: 'Test Location'
  },
  {
    id: 'entry-2',
    title: 'Test Entry 2',
    description: 'Test Description 2',
    offeringType: 'talent',
    photos: [],
    createdAt: '2024-02-26T00:00:00Z',
    status: 'available',
    loobricateId: 'test-loobricate-1',
    createdBy: 'test-user',
    creatorPseudonym: 'TestUser',
    location: { lat: 52.5200, lon: 13.4050 }
  }
];

// Mock discoveries data
const mockDiscoveries = [
  {
    id: 'discovery-1',
    title: 'Test Discovery',
    dateVisited: '2024-02-27T00:00:00Z'
  }
];

// Mock data
const mockConnectedLoobricates = [
  {
    id: 'test-loobricate-1',
    name: 'Test Loobricate 1',
    type: 'venue' as const,
    description: 'Test Description 1',
    address: '123 Test St',
    adminUsername: 'test-user',
    tags: ['test', 'venue'],
    members: [],
    admins: ['test-user']
  },
  {
    id: 'test-loobricate-2',
    name: 'Test Loobricate 2',
    type: 'talent' as const,
    description: 'Test Description 2',
    address: '456 Test Ave',
    adminUsername: 'test-user',
    tags: ['test', 'talent'],
    members: [],
    admins: ['test-user']
  }
];

// Mock the GlobalStateContext
jest.mock('../GlobalStateContext', () => ({
  ...jest.requireActual('../GlobalStateContext'),
  useGlobalState: () => ({
    userId: 'test-user',
    pseudonym: 'TestUser',
    email: 'test@example.com',
    phone: '+1234567890',
    isAnonymous: false,
    connectedLoobricates: mockConnectedLoobricates.map(l => ({
      ...l,
      dataType: 'loobricate',
      isLoobricate: true,
      role: l.admins?.includes('test-user') ? 'admin' : 'member'
    })),
    setUserState: jest.fn(),
    clearUserState: jest.fn(),
    setView: mockSetView,
    setActiveLoobricate: mockGlobalSetActiveLoobricate,
    activeCompanion: null,
    hasChosenCompanion: true,
    discoveredCompanions: [],
    setConnectedLoobricates: jest.fn(),
    loobricates: mockConnectedLoobricates.map(l => ({
      ...l,
      dataType: 'loobricate',
      isLoobricate: true,
      role: l.admins?.includes('test-user') ? 'admin' : 'member'
    }))
  })
}));

describe('Profile Component', () => {
  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockReset();
    jest.useFakeTimers();
    
    // Mock the fetch calls with more specific responses
    (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
      if (url.includes('/api/daily-dumps/today')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ hasDumped: false })
        });
      }
      if (url.includes('/api/user-listings')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ entries: mockEntries })
        });
      }
      if (url.includes('/api/profile')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            user: {
              pseudonym: 'TestUser',
              email: 'test@example.com',
              phone: '+1234567890'
            },
            entries: mockEntries,
            discoveries: mockDiscoveries
          })
        });
      }
      if (url.includes('/api/loobricates')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ 
            loobricates: mockConnectedLoobricates.map(l => ({
              ...l,
              dataType: 'loobricate',
              isLoobricate: true,
              role: l.admins?.includes('test-user') ? 'admin' : 'member'
            }))
          })
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({})
      });
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders the profile with user information', async () => {
    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    await waitFor(() => {
      expect(screen.getByText('TestUser')).toBeInTheDocument();
      expect(screen.getByText('Test Loobricate 1')).toBeInTheDocument();
    });
  });

  it('handles loobricate badge clicks with props', async () => {
    const mockToggleView = jest.fn();
    const mockSetActiveLoobricate = jest.fn();

    await act(async () => {
      render(
        <GlobalStateProvider initialState={{
          userId: 'test-user',
          pseudonym: 'TestUser',
          isAnonymous: false,
          connectedLoobricates: mockConnectedLoobricates.map(l => ({
            ...l,
            dataType: 'loobricate',
            isLoobricate: true,
            role: l.admins?.includes('test-user') ? 'admin' : 'member'
          }))
        }}>
          <Profile 
            toggleView={mockToggleView}
            setActiveLoobricate={mockSetActiveLoobricate}
          />
        </GlobalStateProvider>
      );
    });

    await waitFor(() => {
      const loobricateBadge = screen.getByRole('button', { name: /view test loobricate 1 profile/i });
      expect(loobricateBadge).toBeInTheDocument();
      
      fireEvent.click(loobricateBadge);
      
      expect(mockSetActiveLoobricate).toHaveBeenCalledWith(expect.objectContaining({
        id: 'test-loobricate-1',
        name: 'Test Loobricate 1',
        dataType: 'loobricate',
        isLoobricate: true,
        role: 'admin'
      }));
      expect(mockToggleView).toHaveBeenCalledWith('LoobricateProfile');
    });
  });

  it('handles loobricate badge clicks without props', async () => {
    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    await waitFor(() => {
      const loobricateBadge = screen.getByRole('button', { name: /view test loobricate 1 profile/i });
      expect(loobricateBadge).toBeInTheDocument();
      
      fireEvent.click(loobricateBadge);
      
      expect(mockGlobalSetActiveLoobricate).toHaveBeenCalledWith(expect.objectContaining({
        id: 'test-loobricate-1',
        name: 'Test Loobricate 1'
      }));
      expect(mockSetView).toHaveBeenCalledWith('LoobricateProfile');
    });
  });

  it('renders and handles entries correctly', async () => {
    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Wait for entries to load
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /recent entries/i })).toBeInTheDocument();
    });

    // Find all edit buttons
    const editButtons = screen.getAllByText('Edit');
    expect(editButtons).toHaveLength(2);

    // Click the first edit button
    fireEvent.click(editButtons[0]);

    // Verify the edit modal opens with correct role
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('handles entry filtering and sorting', async () => {
    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Wait for entries to load
    await waitFor(() => {
      expect(screen.getByText('Test Entry 1')).toBeInTheDocument();
    });

    // Test filtering
    const filterSelect = screen.getByRole('combobox');
    fireEvent.change(filterSelect, { target: { value: 'venue' } });
    
    // Should only show venue entries
    expect(screen.getByText('Test Entry 1')).toBeInTheDocument();
    expect(screen.queryByText('Test Entry 2')).not.toBeInTheDocument();

    // Test sorting
    const sortButton = screen.getByText('Newest First');
    fireEvent.click(sortButton);
    
    expect(sortButton).toHaveTextContent('Oldest First');
  });

  it('handles daily action buttons correctly', async () => {
    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Wait for the component to load and render the buttons
    const unloadButton = await screen.findByText('Unload Your Mind');
    
    // Click the "Unload Your Mind" button
    await act(async () => {
      fireEvent.click(unloadButton);
    });

    // Verify that the DailyDump modal is opened
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Initially, the Daily Quest button should be disabled
    const questButtons = screen.getAllByText('Daily Quest');
    expect(questButtons[0]).toBeDisabled();

    // Mock a successful daily dump
    await act(async () => {
      // Simulate completing the daily dump
      const completeButton = screen.getByText('Complete Dump');
      fireEvent.click(completeButton);
    });

    // Wait for the updated quest button state
    await waitFor(() => {
      const updatedQuestButtons = screen.getAllByText('Daily Quest');
      expect(updatedQuestButtons[0]).not.toBeDisabled();
    });
  });

  it('handles add loobricate button click', async () => {
    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    await waitFor(() => {
      const addButton = screen.getByRole('button', { name: 'Add new loobricate' });
      expect(addButton).toBeInTheDocument();
      
      fireEvent.click(addButton);
      expect(mockSetView).toHaveBeenCalledWith('AddEntry');
    });
  });

  it('handles map navigation from discoveries', async () => {
    const mockToggleView = jest.fn();
    
    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile toggleView={mockToggleView} />
        </GlobalStateProvider>
      );
    });

    await waitFor(() => {
      const mapButton = screen.getByText('View on Map');
      expect(mapButton).toBeInTheDocument();
      
      fireEvent.click(mapButton);
      expect(mockToggleView).toHaveBeenCalledWith('Map');
    });
  });

  it('handles keyboard navigation for loobricate badges', async () => {
    await act(async () => {
      render(
        <GlobalStateProvider initialState={{
          userId: 'test-user',
          pseudonym: 'TestUser',
          isAnonymous: false,
          connectedLoobricates: mockConnectedLoobricates.map(l => ({
            ...l,
            dataType: 'loobricate',
            isLoobricate: true,
            role: l.admins?.includes('test-user') ? 'admin' : 'member'
          }))
        }}>
          <Profile />
        </GlobalStateProvider>
      );
    });

    await waitFor(() => {
      const loobricateBadge = screen.getByRole('button', { name: /view test loobricate 1 profile/i });
      expect(loobricateBadge).toBeInTheDocument();
      
      // Test Enter key
      fireEvent.keyPress(loobricateBadge, { key: 'Enter', code: 'Enter', charCode: 13 });
      expect(mockGlobalSetActiveLoobricate).toHaveBeenCalledWith(expect.objectContaining({
        id: 'test-loobricate-1',
        name: 'Test Loobricate 1',
        dataType: 'loobricate',
        isLoobricate: true,
        role: 'admin'
      }));
      expect(mockSetView).toHaveBeenCalledWith('LoobricateProfile');

      // Reset mocks
      jest.clearAllMocks();

      // Test Space key
      fireEvent.keyPress(loobricateBadge, { key: ' ', code: 'Space', charCode: 32 });
      expect(mockGlobalSetActiveLoobricate).toHaveBeenCalledWith(expect.objectContaining({
        id: 'test-loobricate-1',
        name: 'Test Loobricate 1',
        dataType: 'loobricate',
        isLoobricate: true,
        role: 'admin'
      }));
      expect(mockSetView).toHaveBeenCalledWith('LoobricateProfile');
    });
  });

  it('handles the complete edit entry flow', async () => {
    // Mock the PATCH request for updating an entry
    (global.fetch as jest.Mock).mockImplementation(async (url: string, options: any) => {
      if (url.includes('/api/entries/') && options.method === 'PATCH') {
        const body = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            ...mockEntries[0],
            ...body
          })
        });
      }
      // Return default mock responses for other requests
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ entries: mockEntries })
      });
    });

    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Wait for entries to load
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /recent entries/i })).toBeInTheDocument();
    });

    // Click edit button on first entry
    const editButtons = screen.getAllByText('Edit');
    fireEvent.click(editButtons[0]);

    // Verify modal is visible
    const modal = screen.getByRole('dialog');
    expect(modal).toBeInTheDocument();

    // Make changes in the form
    const titleInput = screen.getByDisplayValue('Test Entry 1');
    const descriptionInput = screen.getByDisplayValue('Test Description 1');
    const statusSelect = screen.getByTestId('status-select');

    fireEvent.change(titleInput, { target: { value: 'Updated Entry 1' } });
    fireEvent.change(descriptionInput, { target: { value: 'Updated Description 1' } });
    fireEvent.change(statusSelect, { target: { value: 'unavailable' } });

    // Submit the form
    const submitButton = screen.getByText('Save Changes');
    fireEvent.click(submitButton);

    // Verify the PATCH request was made with correct data
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/entries/entry-1',
        expect.objectContaining({
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: 'Updated Entry 1',
            description: 'Updated Description 1',
            status: 'unavailable',
            photos: ['https://test.com/photo1.jpg'],
            location: 'Test Location'
          })
        })
      );
    });

    // Verify the entry was updated in the UI
    await waitFor(() => {
      expect(screen.getByText('Updated Entry 1')).toBeInTheDocument();
    });

    // Verify modal is closed
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('handles errors during entry update', async () => {
    // Mock the PATCH request to fail
    (global.fetch as jest.Mock).mockImplementation(async (url: string, options: any) => {
      if (url.includes('/api/entries/') && options.method === 'PATCH') {
        return Promise.resolve({
          ok: false,
          json: () => Promise.resolve({ error: 'Failed to update entry' })
        });
      }
      // Return default mock responses for other requests
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          user: {
            pseudonym: 'TestUser',
            email: 'test@example.com',
            phone: '+1234567890'
          },
          entries: mockEntries,
          discoveries: mockDiscoveries
        })
      });
    });

    const mockAlert = jest.spyOn(window, 'alert').mockImplementation(() => {});

    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Wait for entries grid to be rendered
    await waitFor(() => {
      expect(screen.getByTestId('entries-grid')).toBeInTheDocument();
    });

    // Wait for entries to load
    await waitFor(() => {
      expect(screen.getByText('Test Entry 1')).toBeInTheDocument();
    });

    // Click edit button on first entry
    const editButtons = screen.getAllByText('Edit');
    fireEvent.click(editButtons[0]);

    // Make a change and submit
    const titleInput = screen.getByDisplayValue('Test Entry 1');
    fireEvent.change(titleInput, { target: { value: 'Updated Entry 1' } });
    
    const submitButton = screen.getByText('Save Changes');
    fireEvent.click(submitButton);

    // Verify error handling
    await waitFor(() => {
      expect(mockAlert).toHaveBeenCalledWith('Failed to update entry');
      expect(screen.getByRole('dialog')).toBeInTheDocument(); // Modal should stay open
    });

    mockAlert.mockRestore();
  });

  it('handles loading state and data fetching correctly', async () => {
    // Mock the fetch responses
    (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
      if (url.includes('/api/profile')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            user: {
              pseudonym: 'TestUser',
              email: 'test@example.com',
              phone: '+1234567890'
            },
            entries: mockEntries,
            discoveries: mockDiscoveries
          })
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({})
      });
    });

    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Check loading state
    expect(screen.getByText('TestUser')).toBeInTheDocument();
    
    // Wait for entries grid
    await waitFor(() => {
      expect(screen.getByTestId('entries-grid')).toBeInTheDocument();
    });

    // Verify entries are loaded
    await waitFor(() => {
      expect(screen.getByText('Test Entry 1')).toBeInTheDocument();
      expect(screen.getByText('Test Entry 2')).toBeInTheDocument();
    });
  });

  it('handles loobricate data conversion correctly', async () => {
    const mockLoobricate = {
      id: 'test-loobricate-1',
      name: 'Test Loobricate',
      description: 'Test Description',
      address: '123 Test St, Berlin',
      adminUsername: 'test-admin',
      tags: ['test'],
      type: 'venue' as const,
      members: ['member1'],
      admins: ['test-user'],
      dataType: 'loobricate' as const,
      isLoobricate: true
    };

    await act(async () => {
      render(
        <GlobalStateProvider initialState={{
          userId: 'test-user',
          pseudonym: 'TestUser',
          isAnonymous: false,
          connectedLoobricates: [mockLoobricate]
        }}>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Verify loobricate badge is rendered correctly
    await waitFor(() => {
      const badge = screen.getByRole('button', { name: /view test loobricate profile/i });
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveTextContent('Test Loobricate');
      expect(badge).toHaveTextContent('Admin');
    });
  });

  it('handles entries refresh correctly', async () => {
    let fetchCount = 0;
    (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
      if (url.includes('/api/user-listings')) {
        fetchCount++;
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ 
            entries: fetchCount === 1 ? mockEntries : [
              ...mockEntries,
              {
                id: 'entry-3',
                title: 'New Test Entry',
                description: 'New Description',
                offeringType: 'venue',
                photos: [],
                createdAt: '2024-02-28T00:00:00Z',
                status: 'available',
                loobricateId: 'test-loobricate-1',
                createdBy: 'test-user',
                creatorPseudonym: 'TestUser'
              }
            ]
          })
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({})
      });
    });

    await act(async () => {
      render(
        <GlobalStateProvider>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Wait for initial entries
    await waitFor(() => {
      expect(screen.getByText('Test Entry 1')).toBeInTheDocument();
    });

    // Force a refresh
    await act(async () => {
      jest.advanceTimersByTime(30000); // Advance past the refresh interval
    });

    // Verify new entry appears
    await waitFor(() => {
      expect(screen.getByText('New Test Entry')).toBeInTheDocument();
    });
  });
});
