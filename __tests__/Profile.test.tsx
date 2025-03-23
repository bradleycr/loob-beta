import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Profile } from '../components/Profile';
import { GlobalStateProvider } from '../components/GlobalStateContext';
import { ModalProvider } from '../components/ModalContext';
import '@testing-library/jest-dom';

// Mock fetch globally
global.fetch = jest.fn();

// Mock localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  clear: jest.fn(),
  length: 0,
  key: jest.fn(),
  removeItem: jest.fn()
};
Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Mock console methods
const originalConsoleLog = console.log;
const originalConsoleError = console.error;

// Mock user state
const mockUserState = {
  userId: 'test-user-id',
  pseudonym: 'TestUser',
  email: 'test@example.com',
  isAnonymous: false,
  hasChosenCompanion: true,
  activeCompanion: {
    id: 'test-companion',
    name: 'Test Companion'
  },
  connectedLoobricates: [
    {
      id: 'test-loobricate-1',
      name: 'Test Loobricate 1',
      type: 'community'
    }
  ]
};

// Mock entries data
const mockEntries = [
  {
    id: 'entry-1',
    title: 'Test Entry 1',
    description: 'Test Description 1',
    offeringType: 'venue',
    photos: [],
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
    location: 'Test Location'
  }
];

// Mock GlobalStateContext values
jest.mock('../components/GlobalStateContext', () => ({
  ...jest.requireActual('../components/GlobalStateContext'),
  useGlobalState: () => ({
    userId: mockUserState.userId,
    pseudonym: mockUserState.pseudonym,
    email: mockUserState.email,
    isAnonymous: mockUserState.isAnonymous,
    hasChosenCompanion: mockUserState.hasChosenCompanion,
    activeCompanion: mockUserState.activeCompanion,
    connectedLoobricates: mockUserState.connectedLoobricates,
    setUserState: jest.fn(),
    setActiveLoobricate: jest.fn()
  })
}));

describe('Profile Component', () => {
  beforeAll(() => {
    // Silence console output during tests
    console.log = jest.fn();
    console.error = jest.fn();
  });

  afterAll(() => {
    // Restore console methods
    console.log = originalConsoleLog;
    console.error = originalConsoleError;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Mock successful fetch responses
    (global.fetch as jest.Mock).mockImplementation((url) => {
      if (url.includes('/api/entries')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ entries: mockEntries })
        });
      }
      if (url.includes('/api/loobricates')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            success: true,
            message: 'Successfully authenticated'
          })
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({})
      });
    });

    // Set up localStorage mock
    localStorageMock.getItem.mockImplementation((key) => {
      if (key === 'userState') {
        return JSON.stringify(mockUserState);
      }
      return null;
    });
  });

  const renderProfile = () => {
    return render(
      <GlobalStateProvider>
        <ModalProvider>
          <Profile />
        </ModalProvider>
      </GlobalStateProvider>
    );
  };

  it('renders profile information correctly', async () => {
    renderProfile();

    await waitFor(() => {
      expect(screen.getByText(mockUserState.pseudonym)).toBeInTheDocument();
      expect(screen.getByText('Test Loobricate 1')).toBeInTheDocument();
    });
  });

  it('displays user entries correctly', async () => {
    renderProfile();

    await waitFor(() => {
      mockEntries.forEach(entry => {
        expect(screen.getByText(entry.title)).toBeInTheDocument();
        expect(screen.getByText(entry.description)).toBeInTheDocument();
      });
    });
  });

  it('handles loobricate click with proper credentials', async () => {
    renderProfile();

    await waitFor(() => {
      const loobricate = screen.getByText('Test Loobricate 1');
      expect(loobricate).toBeInTheDocument();
      fireEvent.click(loobricate);
    });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/loobricates/test-loobricate-1'),
        expect.any(Object)
      );
    });
  });

  it('handles missing credentials error gracefully', async () => {
    // Mock fetch to simulate missing credentials error
    (global.fetch as jest.Mock).mockImplementationOnce(() => 
      Promise.resolve({
        ok: false,
        json: () => Promise.resolve({
          error: 'Missing credentials'
        })
      })
    );

    renderProfile();

    await waitFor(() => {
      const loobricate = screen.getByText('Test Loobricate 1');
      fireEvent.click(loobricate);
    });

    await waitFor(() => {
      expect(screen.getByText(/Failed to authenticate with loobricate/i)).toBeInTheDocument();
    });
  });

  it('handles network error gracefully', async () => {
    // Mock fetch to simulate network error
    (global.fetch as jest.Mock).mockImplementationOnce(() => 
      Promise.reject(new Error('Network error'))
    );

    renderProfile();

    await waitFor(() => {
      const loobricate = screen.getByText('Test Loobricate 1');
      fireEvent.click(loobricate);
    });

    await waitFor(() => {
      expect(screen.getByText(/Failed to authenticate with loobricate/i)).toBeInTheDocument();
    });
  });

  it('handles entry loading error gracefully', async () => {
    // Mock fetch to simulate entry loading error
    (global.fetch as jest.Mock).mockImplementationOnce(() => 
      Promise.resolve({
        ok: false,
        json: () => Promise.resolve({
          error: 'Failed to load entries'
        })
      })
    );

    renderProfile();

    await waitFor(() => {
      expect(screen.getByText(/No entries found/i)).toBeInTheDocument();
    });
  });

  it('filters entries by type correctly', async () => {
    renderProfile();

    // Wait for entries to load
    await waitFor(() => {
      expect(screen.getByText('Test Entry 1')).toBeInTheDocument();
      expect(screen.getByText('Test Entry 2')).toBeInTheDocument();
    });

    // Find and click the venue filter
    const venueFilter = screen.getByText(/venue/i);
    fireEvent.click(venueFilter);

    // Should only show venue entries
    await waitFor(() => {
      expect(screen.getByText('Test Entry 1')).toBeInTheDocument(); // venue type
      expect(screen.queryByText('Test Entry 2')).not.toBeInTheDocument(); // talent type
    });
  });
}); 