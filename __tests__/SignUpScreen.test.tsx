import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SignUpScreen } from '../components/SignUpScreen';
import { GlobalStateProvider } from '../components/GlobalStateContext';
import { useAuth } from '../hooks/useAuth';

// Mock the useAuth hook
jest.mock('../hooks/useAuth');

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: any) => <img {...props} />
}));

// Mock LoobrarySignUp component
jest.mock('../components/SignUp', () => ({
  __esModule: true,
  default: ({ onBack, onExplore }: any) => (
    <div data-testid="mock-signup-form">
      <button onClick={onBack}>Back</button>
      <button onClick={onExplore}>Complete Sign Up</button>
    </div>
  )
}));

// Mock CompanionSelection component
jest.mock('../components/CompanionSelection', () => ({
  CompanionSelection: ({ onClose, onSelect }: any) => (
    <div data-testid="mock-companion-selection">
      <button onClick={onClose}>Close</button>
      <button onClick={() => onSelect({ id: 1, name: 'Test Companion' })}>
        Select Companion
      </button>
    </div>
  )
}));

describe('SignUpScreen', () => {
  const mockOnComplete = jest.fn();
  const mockOnClose = jest.fn();
  
  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock implementation for useAuth
    (useAuth as jest.Mock).mockReturnValue({
      updateCompanion: jest.fn()
    });
  });

  it('renders signup form initially', () => {
    render(
      <GlobalStateProvider>
        <SignUpScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    expect(screen.getByTestId('mock-signup-form')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-companion-selection')).not.toBeInTheDocument();
  });

  it('transitions to companion selection after signup completion', () => {
    render(
      <GlobalStateProvider>
        <SignUpScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Click complete sign up button
    fireEvent.click(screen.getByText('Complete Sign Up'));

    expect(screen.queryByTestId('mock-signup-form')).not.toBeInTheDocument();
    expect(screen.getByTestId('mock-companion-selection')).toBeInTheDocument();
  });

  it('handles companion selection successfully', async () => {
    const mockUpdateCompanion = jest.fn().mockReturnValue(true);
    (useAuth as jest.Mock).mockReturnValue({
      updateCompanion: mockUpdateCompanion
    });

    render(
      <GlobalStateProvider>
        <SignUpScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Complete signup and move to companion selection
    fireEvent.click(screen.getByText('Complete Sign Up'));

    // Select a companion
    fireEvent.click(screen.getByText('Select Companion'));

    await waitFor(() => {
      expect(mockUpdateCompanion).toHaveBeenCalledWith({ id: 1, name: 'Test Companion' });
    });

    expect(mockOnComplete).toHaveBeenCalled();
  });

  it('handles companion selection failure', async () => {
    const mockUpdateCompanion = jest.fn().mockReturnValue(false);
    (useAuth as jest.Mock).mockReturnValue({
      updateCompanion: mockUpdateCompanion
    });

    render(
      <GlobalStateProvider>
        <SignUpScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Complete signup and move to companion selection
    fireEvent.click(screen.getByText('Complete Sign Up'));

    // Select a companion
    fireEvent.click(screen.getByText('Select Companion'));

    await waitFor(() => {
      expect(mockUpdateCompanion).toHaveBeenCalledWith({ id: 1, name: 'Test Companion' });
    });

    expect(mockOnComplete).not.toHaveBeenCalled();
  });

  it('handles back button in signup form', () => {
    render(
      <GlobalStateProvider>
        <SignUpScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    fireEvent.click(screen.getByText('Back'));

    expect(mockOnClose).toHaveBeenCalled();
  });

  it('handles close button in companion selection', () => {
    render(
      <GlobalStateProvider>
        <SignUpScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Complete signup and move to companion selection
    fireEvent.click(screen.getByText('Complete Sign Up'));

    // Click close in companion selection
    fireEvent.click(screen.getByText('Close'));

    expect(mockOnClose).toHaveBeenCalled();
  });

  it('prevents double completion', async () => {
    const mockUpdateCompanion = jest.fn().mockReturnValue(true);
    (useAuth as jest.Mock).mockReturnValue({
      updateCompanion: mockUpdateCompanion
    });

    render(
      <GlobalStateProvider>
        <SignUpScreen onComplete={mockOnComplete} onClose={mockOnClose} />
      </GlobalStateProvider>
    );

    // Complete signup and move to companion selection
    fireEvent.click(screen.getByText('Complete Sign Up'));

    // Select a companion twice
    fireEvent.click(screen.getByText('Select Companion'));
    fireEvent.click(screen.getByText('Select Companion'));

    await waitFor(() => {
      expect(mockUpdateCompanion).toHaveBeenCalledTimes(1);
    });

    expect(mockOnComplete).toHaveBeenCalledTimes(1);
  });
}); 