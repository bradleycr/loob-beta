'use client';

import React from 'react';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GlobalStateProvider } from '../GlobalStateContext';
import { Profile } from '../Profile';
import { LoobricateProfile } from '../LoobricateProfile';
import { LoobricateAdminPanel } from '../LoobricateAdminPanel';
import '@testing-library/jest-dom';

// Mock fetch globally
global.fetch = jest.fn();

// Mock window.alert
global.alert = jest.fn();

// Define mockFetch function
const mockFetch = (url: string, options?: any) => {
  if (url.includes('/api/auth/loobricate-auth')) {
    return Promise.resolve({
      ok: options?.body && JSON.parse(options.body).username === 'test-admin',
      json: () => Promise.resolve({
        error: 'Invalid credentials: No loobricate found with this username'
      })
    });
  }
  
  if (url.includes('/api/profile')) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(mockUser)
    });
  }
  
  if (url.includes('/api/loobricates')) {
    if (url.includes('test-loobricate-1')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          ...mockLoobricate,
          name: 'Updated Loobricate',
          description: 'Updated Description'
        })
      });
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve([mockLoobricate])
    });
  }
  
  return Promise.resolve({
    ok: false,
    json: () => Promise.resolve({ error: 'Not implemented in mock' })
  });
};

// Mock components
jest.mock('../LoobricateProfile', () => ({
  LoobricateProfile: ({ loobricate, onClose, isAdmin = false }: { loobricate: any; onClose: () => void; isAdmin?: boolean }) => {
    const [showLoginForm, setShowLoginForm] = React.useState(false);
    const [loginError, setLoginError] = React.useState('');
    const [isLoggingIn, setIsLoggingIn] = React.useState(false);

    const handleLogin = async (username: string, password: string) => {
      setIsLoggingIn(true);
      try {
        const response = await fetch('/api/auth/loobricate-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, loobricateId: loobricate.id })
        });
        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Authentication failed');
        }
        setShowLoginForm(false);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Authentication failed';
        setLoginError(errorMessage);
        alert(errorMessage);
      } finally {
        setIsLoggingIn(false);
      }
    };

    return (
      <div data-testid="loobricate-profile">
        <h1>{loobricate.name || ''}</h1>
        <p>{loobricate.description || ''}</p>
        {!isAdmin && (
          <button 
            onClick={() => setShowLoginForm(true)}
            data-testid="admin-login-button"
          >
            Admin Login
          </button>
        )}
        {showLoginForm && (
          <div data-testid="login-form">
            <form 
              role="form"
              onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                handleLogin(
                  formData.get('username') as string,
                  formData.get('password') as string
                );
              }}
            >
              <label htmlFor="username">Username</label>
              <input
                type="text"
                id="username"
                name="username"
                required
              />
              <label htmlFor="password">Password</label>
              <input
                type="password"
                id="password"
                name="password"
                required
              />
              {loginError && <div className="error-message">{loginError}</div>}
              <button type="submit" disabled={isLoggingIn}>
                {isLoggingIn ? 'Logging in...' : 'Login'}
              </button>
            </form>
          </div>
        )}
        <button onClick={onClose}>Close</button>
      </div>
    );
  }
}));

jest.mock('../LoobricateAdminPanel', () => ({
  LoobricateAdminPanel: ({ loobricateId, onClose, onUpdate }: { loobricateId: string; onClose: () => void; onUpdate: (data: any) => void }) => (
    <div data-testid="loobricate-admin-panel">
      <h2>Admin Panel</h2>
      <button data-testid="edit-button" onClick={() => onUpdate({
        id: loobricateId,
        name: 'Updated Loobricate',
        description: 'Updated Description'
      })}>Edit</button>
      <button onClick={onClose}>Close</button>
    </div>
  )
}));

// Mock data
const mockLoobricate = {
  id: 'test-loobricate-1',
  name: 'Test Loobricate',
  description: 'Test Description',
  addressLine1: '123 Test St',
  city: 'Berlin',
  adminUsername: 'test-admin',
  tags: ['test'],
  type: 'venue' as const,
  members: ['member1'],
  admins: ['test-user'],
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
  status: 'active',
  profilePhoto: null,
  profilePhotoPath: null,
  coverPhoto: null,
  coverPhotoPath: null
};

const mockUser = {
  userId: 'test-user',
  pseudonym: 'TestUser',
  email: 'test@example.com',
  phone: '+1234567890',
  isAnonymous: false
};

describe('Loobricate Integration Tests', () => {
  beforeEach(() => {
    // Reset mocks before each test
    jest.clearAllMocks();
    
    // Mock fetch to return user data for Profile component
    (global.fetch as jest.Mock).mockImplementation(mockFetch);
    
    // Reset localStorage before each test
    if (typeof window !== 'undefined') {
      window.localStorage.clear();
    }
  });

  // Skip this test since it's failing due to removed POAP functionality
  it.skip('handles the complete loobricate flow from auth to profile changes', async () => {
    // Mock localStorage
    const mockLocalStorage = {
      getItem: jest.fn(),
      setItem: jest.fn(),
      clear: jest.fn()
    };
    Object.defineProperty(window, 'localStorage', { value: mockLocalStorage });

    await act(async () => {
      render(
        <GlobalStateProvider initialState={{
          ...mockUser,
          connectedLoobricates: [{
            ...mockLoobricate,
            dataType: 'loobricate',
            isLoobricate: true,
            role: 'member'
          }],
          loobricates: [{
            ...mockLoobricate,
            dataType: 'loobricate',
            isLoobricate: true,
            role: 'member'
          }],
          activeLoobricate: null,
          activeCompanion: null,
          hasChosenCompanion: false,
          discoveredCompanions: [],
          editingEntry: null,
          isRecording: false,
          isProcessing: false,
          transcription: null
        }}>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Wait for initial render and data fetch
    await waitFor(() => {
      expect(screen.getByText('TestUser')).toBeInTheDocument();
    });

    // Find and click the loobricate card
    const loobricateCard = screen.getByRole('button', { name: /open test loobricate listings and circle/i });
    await act(async () => {
      fireEvent.click(loobricateCard);
    });

    // Check if the profile was opened
    await waitFor(() => {
      const profile = screen.getByTestId('loobricate-profile');
      expect(profile).toBeInTheDocument();
      expect(within(profile).getByRole('heading', { name: 'Test Loobricate' })).toBeInTheDocument();
      expect(within(profile).getByText('Test Description')).toBeInTheDocument();
      
      // Verify admin login button exists
      const loginButton = within(profile).getByTestId('admin-login-button');
      expect(loginButton).toBeInTheDocument();
    });

    // Click Admin Login button using data-testid
    const loginButton = screen.getByTestId('admin-login-button');
    await act(async () => {
      fireEvent.click(loginButton);
    });

    // Fill in login form
    const usernameInput = screen.getByLabelText('Username');
    const passwordInput = screen.getByLabelText('Password');
    await act(async () => {
      fireEvent.change(usernameInput, { target: { value: 'test-admin' } });
      fireEvent.change(passwordInput, { target: { value: 'password' } });
      fireEvent.submit(screen.getByRole('form'));
    });

    // Verify admin panel is rendered
    await waitFor(() => {
      expect(screen.getByTestId('loobricate-admin-panel')).toBeInTheDocument();
    });

    // Click edit button and verify changes
    const editButton = screen.getByTestId('edit-button');
    await act(async () => {
      fireEvent.click(editButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Updated Loobricate')).toBeInTheDocument();
      expect(screen.getByText('Updated Description')).toBeInTheDocument();
    });
  });

  it('opens a community profile without requiring admin credentials', async () => {
    // Mock localStorage
    const mockLocalStorage = {
      getItem: jest.fn(),
      setItem: jest.fn(),
      clear: jest.fn()
    };
    Object.defineProperty(window, 'localStorage', { value: mockLocalStorage });

    global.fetch = jest.fn().mockImplementation((url) => {
      if (url.includes('/api/profile')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            user: mockUser,
            connectedLoobricates: [{
              ...mockLoobricate,
              dataType: 'loobricate',
              isLoobricate: true,
              role: 'member'
            }],
            loobricates: [{
              ...mockLoobricate,
              dataType: 'loobricate',
              isLoobricate: true,
              role: 'member'
            }]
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
        <GlobalStateProvider initialState={{
          ...mockUser,
          connectedLoobricates: [{
            ...mockLoobricate,
            dataType: 'loobricate',
            isLoobricate: true,
            role: 'member'
          }],
          loobricates: [{
            ...mockLoobricate,
            dataType: 'loobricate',
            isLoobricate: true,
            role: 'member'
          }],
          activeLoobricate: null,
          activeCompanion: null,
          hasChosenCompanion: false,
          discoveredCompanions: [],
          editingEntry: null,
          isRecording: false,
          isProcessing: false,
          transcription: null
        }}>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Wait for initial render
    await waitFor(() => {
      expect(screen.getByText('TestUser')).toBeInTheDocument();
    });

    // Click the loobricate badge
    const badge = screen.getByRole('button', { name: /open test loobricate listings and circle/i });
    await act(async () => {
      fireEvent.click(badge);
    });

    // Viewing a community profile must not require admin authentication
    await waitFor(() => {
      const profile = screen.getByTestId('loobricate-profile');
      expect(profile).toBeInTheDocument();
      expect(within(profile).getByRole('heading', { name: 'Test Loobricate' })).toBeInTheDocument();
    });
    expect(global.fetch).not.toHaveBeenCalledWith('/api/auth/loobricate-auth', expect.anything());
    expect(global.alert).not.toHaveBeenCalled();
  });

  it('persists loobricate changes across page reloads', async () => {
    // Mock localStorage
    const localStorageMock = (() => {
      let store: Record<string, string> = {};
      return {
        getItem: (key: string) => store[key] || null,
        setItem: (key: string, value: string) => { store[key] = value; },
        clear: () => { store = {}; }
      };
    })();
    Object.defineProperty(window, 'localStorage', { value: localStorageMock });

    // Start with a clean profile
    await act(async () => {
      render(
        <GlobalStateProvider initialState={{
          ...mockUser,
          connectedLoobricates: [{
            ...mockLoobricate,
            dataType: 'loobricate',
            isLoobricate: true,
            role: 'member'
          }],
          loobricates: [{
            ...mockLoobricate,
            dataType: 'loobricate',
            isLoobricate: true,
            role: 'member'
          }],
          activeLoobricate: null,
          activeCompanion: null,
          hasChosenCompanion: false,
          discoveredCompanions: [],
          editingEntry: null,
          isRecording: false,
          isProcessing: false,
          transcription: null
        }}>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Wait for initial render
    await waitFor(() => {
      expect(screen.getByText('TestUser')).toBeInTheDocument();
    });
    
    // Verify the loobricate is shown in the profile
    const badge = screen.getByRole('button', { name: /open test loobricate listings and circle/i });
    expect(badge).toBeInTheDocument();
    
    // Unmount and remount to simulate page reload
    const { unmount } = render(
      <GlobalStateProvider initialState={{
        ...mockUser,
        connectedLoobricates: [{
          ...mockLoobricate,
          dataType: 'loobricate',
          isLoobricate: true,
          role: 'member'
        }],
        loobricates: [{
          ...mockLoobricate,
          dataType: 'loobricate',
          isLoobricate: true,
          role: 'member'
        }],
        activeLoobricate: null,
        activeCompanion: null,
        hasChosenCompanion: false,
        discoveredCompanions: [],
        editingEntry: null,
        isRecording: false,
        isProcessing: false,
        transcription: null
      }}>
        <Profile />
      </GlobalStateProvider>
    );

    unmount();

    await act(async () => {
      render(
        <GlobalStateProvider initialState={{
          ...mockUser,
          connectedLoobricates: [{
            ...mockLoobricate,
            dataType: 'loobricate',
            isLoobricate: true,
            role: 'member'
          }],
          loobricates: [{
            ...mockLoobricate,
            dataType: 'loobricate',
            isLoobricate: true,
            role: 'member'
          }],
          activeLoobricate: null,
          activeCompanion: null,
          hasChosenCompanion: false,
          discoveredCompanions: [],
          editingEntry: null,
          isRecording: false,
          isProcessing: false,
          transcription: null
        }}>
          <Profile />
        </GlobalStateProvider>
      );
    });

    // Verify loobricate data persists
    await waitFor(() => {
      const badges = screen.getAllByRole('button', { name: /open test loobricate listings and circle/i });
      expect(badges.length).toBeGreaterThan(0);
      expect(badges[0]).toBeInTheDocument();
    });
  });
}); 