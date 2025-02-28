import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { SplashScreen } from '../SplashScreen';
import { renderWithProviders, renderWithProvidersAsync } from '../../test/setup';
import { act } from 'react-dom/test-utils';

// Mock GlobalStateContext
jest.mock('../GlobalStateContext', () => ({
  useGlobalState: () => ({
    setUserState: jest.fn(),
    setSessionId: jest.fn(),
    userId: null,
    isAnonymous: false
  })
}));

// Mock framer-motion to avoid animation issues in tests
jest.mock('framer-motion', () => {
  const actual = jest.requireActual('framer-motion');
  return {
    ...actual,
    AnimatePresence: ({ children }) => children,
    motion: {
      div: ({ children, className, ...props }) => (
        <div 
          data-testid={className ? `motion-${className}` : 'motion-div'} 
          className={className || ''} 
          {...props}
        >
          {children}
        </div>
      ),
      img: ({ children, ...props }) => (
        <img data-testid="motion-img" {...props}>{children}</img>
      ),
    },
  };
});

// Mock fetch API
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({ success: true }),
  })
) as jest.Mock;

describe('SplashScreen', () => {
  // Clear all mocks before each test
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Clean up after each test
  afterEach(() => {
    jest.clearAllTimers();
  });

  it('renders without crashing', async () => {
    const mockOnClose = jest.fn();
    
    // Use async render with act
    await act(async () => {
      renderWithProviders(<SplashScreen onClose={mockOnClose} />);
    });
    
    // Check if component rendered - use a more specific selector
    expect(screen.getByTestId('motion-splashScreen')).toBeInTheDocument();
  });

  it('renders the Loob logo', async () => {
    const mockOnClose = jest.fn();
    
    await act(async () => {
      renderWithProviders(<SplashScreen onClose={mockOnClose} />);
    });
    
    // Check for the logo
    expect(screen.getByAltText('Loob Logo')).toBeInTheDocument();
  });

  it('transitions to login phase after delay', async () => {
    const mockOnClose = jest.fn();
    
    // Use fake timers to control timing
    jest.useFakeTimers();
    
    // Render the component
    await act(async () => {
      renderWithProviders(<SplashScreen onClose={mockOnClose} />);
    });
    
    // Verify we're in the intro phase first
    expect(screen.getByTestId('motion-content intro')).toBeInTheDocument();
    
    // Advance timers and flush promises
    await act(async () => {
      jest.advanceTimersByTime(3000); // Advance past the 2000ms timeout
    });
    
    // Wait for the login phase content to appear
    await waitFor(() => {
      // Look for the login container instead of specific text
      expect(screen.getByTestId('motion-content login')).toBeInTheDocument();
    }, { timeout: 1000 });
    
    // Now verify specific elements in the login phase
    expect(screen.getByPlaceholderText('Enter your pseudonym')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your password')).toBeInTheDocument();
    
    // Restore real timers
    jest.useRealTimers();
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   const mockOnClose = jest.fn();
  //   renderWithProviders(<SplashScreen onClose={mockOnClose} />);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
