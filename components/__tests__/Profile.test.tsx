import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Profile } from '../Profile';
import { GlobalStateProvider, useGlobalState } from '../GlobalStateContext';
import '@testing-library/jest-dom';

// Mock the fetch function
global.fetch = jest.fn();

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
      expect(screen.getByText('Test Entry 1')).toBeInTheDocument();
    });

    // Find all edit buttons
    const editButtons = screen.getAllByText('Edit');
    expect(editButtons).toHaveLength(2);

    // Click the first edit button
    fireEvent.click(editButtons[0]);

    // Verify the edit modal opens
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
});
