import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LoginScreen } from '../components/LoginScreen';
import { GlobalStateProvider } from '../components/GlobalStateContext';
import { useAuth } from '../hooks/useAuth';

// Mock the useAuth hook
jest.mock('../hooks/useAuth');

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: any) => <img {...props} />
}));

describe('LoginScreen', () => {
  const mockOnComplete = jest.fn();
  const mockOnClose = jest.fn();
  
  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock implementation for useAuth
    (useAuth as jest.Mock).mockReturnValue({
      login: jest.fn(),
      error: null,
      isLoading: false
    });
  });

  it('renders login form with all required elements', () => {
    render(
      <GlobalStateProvider>
        <LoginScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    expect(screen.getByPlaceholderText('Enter your pseudonym')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your password')).toBeInTheDocument();
    expect(screen.getByText('Log In')).toBeInTheDocument();
    expect(screen.getByText('Stay Anonymous')).toBeInTheDocument();
    expect(screen.getByText('Sign up')).toBeInTheDocument();
    expect(screen.getByText('Forgot password?')).toBeInTheDocument();
  });

  it('handles successful login', async () => {
    const mockLogin = jest.fn().mockResolvedValue({ success: true });
    (useAuth as jest.Mock).mockReturnValue({
      login: mockLogin,
      error: null,
      isLoading: false
    });

    render(
      <GlobalStateProvider>
        <LoginScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Fill in login form
    fireEvent.change(screen.getByPlaceholderText('Enter your pseudonym'), {
      target: { value: 'testuser' }
    });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'password123' }
    });

    // Submit login
    fireEvent.click(screen.getByText('Log In'));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('testuser', 'password123');
    });

    await waitFor(() => {
      expect(mockOnComplete).toHaveBeenCalled();
    });
  });

  it('handles login error', async () => {
    const mockLogin = jest.fn().mockResolvedValue({ 
      success: false, 
      error: 'Invalid credentials' 
    });
    (useAuth as jest.Mock).mockReturnValue({
      login: mockLogin,
      error: 'Invalid credentials',
      isLoading: false
    });

    render(
      <GlobalStateProvider>
        <LoginScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Fill in login form
    fireEvent.change(screen.getByPlaceholderText('Enter your pseudonym'), {
      target: { value: 'testuser' }
    });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'wrongpassword' }
    });

    // Submit login
    fireEvent.click(screen.getByText('Log In'));

    await waitFor(() => {
      expect(screen.getByText('Invalid credentials')).toBeInTheDocument();
    });

    expect(mockOnComplete).not.toHaveBeenCalled();
  });

  it('disables form during loading state', () => {
    (useAuth as jest.Mock).mockReturnValue({
      login: jest.fn(),
      error: null,
      isLoading: true
    });

    render(
      <GlobalStateProvider>
        <LoginScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    expect(screen.getByPlaceholderText('Enter your pseudonym')).toBeDisabled();
    expect(screen.getByPlaceholderText('Enter your password')).toBeDisabled();
    expect(screen.getByText('Logging in...')).toBeInTheDocument();
  });

  it('transitions to forgot password phase', () => {
    render(
      <GlobalStateProvider>
        <LoginScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    fireEvent.click(screen.getByText('Forgot password?'));

    expect(screen.getByTestId('forgot-password-form')).toBeInTheDocument();
  });

  it('handles anonymous login button click', () => {
    render(
      <GlobalStateProvider>
        <LoginScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    fireEvent.click(screen.getByText('Stay Anonymous'));

    // Check if toast message is created
    const toast = document.querySelector('div');
    expect(toast).toBeInTheDocument();
    expect(toast?.textContent).toBe('✨ Anonymous Login Coming Soon ✨');
  });

  it('handles sign up link click', () => {
    render(
      <GlobalStateProvider>
        <LoginScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    fireEvent.click(screen.getByText('Sign up'));

    expect(mockOnComplete).toHaveBeenCalled();
  });

  it('handles enter key press on password input', async () => {
    const mockLogin = jest.fn().mockResolvedValue({ success: true });
    (useAuth as jest.Mock).mockReturnValue({
      login: mockLogin,
      error: null,
      isLoading: false
    });

    render(
      <GlobalStateProvider>
        <LoginScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Fill in login form
    fireEvent.change(screen.getByPlaceholderText('Enter your pseudonym'), {
      target: { value: 'testuser' }
    });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'password123' }
    });

    // Press enter on password input
    fireEvent.keyDown(screen.getByPlaceholderText('Enter your password'), {
      key: 'Enter'
    });

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('testuser', 'password123');
    });
  });
}); 