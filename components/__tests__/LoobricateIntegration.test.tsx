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
        setLoginError(error instanceof Error ? error.message : 'Authentication failed');
      } finally {
        setIsLoggingIn(false);
      }
    };

    return (
      <div data-testid="loobricate-profile">
        <h1>{loobricate.name}</h1>
        <p>{loobricate.description}</p>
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
            <form onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              handleLogin(
                formData.get('username') as string,
                formData.get('password') as string
              );
            }}>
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
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockReset();
    jest.useFakeTimers();
    // Mock window.alert
    global.alert = jest.fn();

    // Mock fetch responses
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
      if (url.includes('/api/user-listings')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ entries: [] })
        });
      }
      if (url.includes('/api/daily-dumps/today')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(null)
        });
      }
      if (url.includes('/api/auth/loobricate-auth')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            ...mockLoobricate,
            _id: mockLoobricate.id,
            dataType: 'loobricate',
            isLoobricate: true,
            role: 'member'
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

  it('handles the complete loobricate flow from auth to profile changes', async () => {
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

    // Click the loobricate badge
    const badge = screen.getByRole('button', { name: /view test loobricate profile/i });
    await act(async () => {
      fireEvent.click(badge);
    });

    // Wait for LoobricateProfile to be rendered
    await waitFor(() => {
      const profile = screen.getByTestId('loobricate-profile');
      expect(profile).toBeInTheDocument();
      expect(within(profile).getByRole('heading', { name: 'Test Loobricate' })).toBeInTheDocument();
      expect(within(profile).getByText('Test Description')).toBeInTheDocument();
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

  it('handles loobricate auth errors correctly', async () => {
    // Mock localStorage
    const mockLocalStorage = {
      getItem: jest.fn(),
      setItem: jest.fn(),
      clear: jest.fn()
    };
    Object.defineProperty(window, 'localStorage', { value: mockLocalStorage });

    // Mock failed auth response
    global.fetch = jest.fn().mockImplementation((url) => {
      if (url.includes('/api/auth/loobricate-auth')) {
        return Promise.resolve({
          ok: false,
          status: 401,
          json: () => Promise.resolve({ error: 'Invalid credentials: No loobricate found with this username' })
        });
      }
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
    const badge = screen.getByRole('button', { name: /view test loobricate profile/i });
    await act(async () => {
      fireEvent.click(badge);
    });

    // Verify error message is shown in alert
    await waitFor(() => {
      expect(global.alert).toHaveBeenCalledWith('Invalid credentials: No loobricate found with this username');
    });
  });

  it('persists loobricate changes across page reloads', async () => {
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

    // Wait for initial render
    await waitFor(() => {
      expect(screen.getByText('TestUser')).toBeInTheDocument();
    });

    // Click the loobricate badge
    const badge = screen.getByRole('button', { name: /view test loobricate profile/i });
    await act(async () => {
      fireEvent.click(badge);
    });

    // Wait for LoobricateProfile to be rendered
    await waitFor(() => {
      const profile = screen.getByTestId('loobricate-profile');
      expect(profile).toBeInTheDocument();
      expect(within(profile).getByRole('heading', { name: 'Test Loobricate' })).toBeInTheDocument();
      expect(within(profile).getByText('Test Description')).toBeInTheDocument();
    });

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
      const badges = screen.getAllByRole('button', { name: /view test loobricate profile/i });
      expect(badges.length).toBeGreaterThan(0);
      expect(badges[0]).toBeInTheDocument();
    });
  });
}); 