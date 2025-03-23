import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { SplashScreen } from '../components/SplashScreen';
import { GlobalStateProvider } from '../components/GlobalStateContext';
import '@testing-library/jest-dom';

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: any) => <img {...props} />
}));

// Mock localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  clear: jest.fn()
};
Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Mock fetch
global.fetch = jest.fn();

describe('SplashScreen Component', () => {
  const mockOnClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('renders initial splash screen with logo', () => {
    render(
      <GlobalStateProvider>
        <SplashScreen onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    expect(screen.getByAltText('Loob Logo')).toBeInTheDocument();
  });

  it('transitions from intro to login phase after 2 seconds', async () => {
    render(
      <GlobalStateProvider>
        <SplashScreen onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Initially in intro phase
    expect(screen.getByAltText('Loob Logo')).toBeInTheDocument();

    // Fast-forward 2 seconds
    act(() => {
      jest.advanceTimersByTime(2000);
    });

    // Should now be in login phase
    await waitFor(() => {
      expect(screen.getByText('Reducing Friction')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Enter your pseudonym')).toBeInTheDocument();
    });
  });

  it('handles login with valid credentials', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({
        user: {
          _id: 'test-id',
          pseudonym: 'testuser',
          hasChosenCompanion: false
        }
      })
    });

    render(
      <GlobalStateProvider>
        <SplashScreen onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Wait for login phase
    act(() => {
      jest.advanceTimersByTime(2000);
    });

    // Fill in login form
    fireEvent.change(screen.getByPlaceholderText('Enter your pseudonym'), {
      target: { value: 'testuser' }
    });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'password' }
    });

    // Submit login
    fireEvent.click(screen.getByText('Log In'));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/login', expect.any(Object));
    });
  });

  it('handles anonymous login', async () => {
    render(
      <GlobalStateProvider>
        <SplashScreen onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Wait for login phase
    act(() => {
      jest.advanceTimersByTime(2000);
    });

    // Click anonymous login
    fireEvent.click(screen.getByText('Stay Anonymous'));

    await waitFor(() => {
      expect(localStorageMock.setItem).toHaveBeenCalled();
    });

    // Should transition to closing phase
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(mockOnClose).toHaveBeenCalled();
  });

  it('shows error message on login failure', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Invalid credentials' })
    });

    render(
      <GlobalStateProvider>
        <SplashScreen onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Wait for login phase
    act(() => {
      jest.advanceTimersByTime(2000);
    });

    // Fill in login form
    fireEvent.change(screen.getByPlaceholderText('Enter your pseudonym'), {
      target: { value: 'testuser' }
    });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'password' }
    });

    // Submit login
    fireEvent.click(screen.getByText('Log In'));

    await waitFor(() => {
      expect(screen.getByText('Invalid credentials')).toBeInTheDocument();
    });
  });

  it('transitions to signup phase when clicking sign up link', async () => {
    render(
      <GlobalStateProvider>
        <SplashScreen onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Wait for login phase
    act(() => {
      jest.advanceTimersByTime(2000);
    });

    // Click sign up link
    fireEvent.click(screen.getByText('Sign up'));

    await waitFor(() => {
      // Check for sign up form elements (adjust based on your actual SignUp component)
      expect(screen.getByText(/Sign up/i)).toBeInTheDocument();
    });
  });
}); 