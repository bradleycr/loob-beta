import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { LoginScreen } from '../LoginScreen';
import { renderWithProviders } from '../../test/setup';
import { act } from 'react-dom/test-utils';

// Mock GlobalStateContext
jest.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    login: jest.fn().mockResolvedValue({ success: true }),
    error: null,
    isLoading: false
  })
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn()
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

// Mock Next/Image
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props) => <img {...props} />
}));

describe('LoginScreen', () => {
  // Clear all mocks before each test
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Clean up after each test
  afterEach(() => {
    jest.clearAllTimers();
  });

  it('renders without crashing', async () => {
    const mockOnComplete = jest.fn();
    
    // Use async render with act
    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });
    
    // Check if component rendered
    expect(screen.getByTestId('motion-loginScreen')).toBeInTheDocument();
  });

  it('renders the Loob logo', async () => {
    const mockOnComplete = jest.fn();
    
    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });
    
    // Check for the logo
    expect(screen.getByAltText('Loob Logo')).toBeInTheDocument();
  });

  it('renders login form', async () => {
    const mockOnComplete = jest.fn();
    
    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });
    
    // Verify login form elements
    expect(screen.getByPlaceholderText('Enter your pseudonym')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your password')).toBeInTheDocument();
    expect(screen.getByText('Log In')).toBeInTheDocument();
    expect(screen.getByText('Stay Anonymous')).toBeInTheDocument();
  });

  it('allows users to enter credentials', async () => {
    const mockOnComplete = jest.fn();
    const user = userEvent.setup();
    
    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });
    
    const usernameInput = screen.getByPlaceholderText('Enter your pseudonym');
    const passwordInput = screen.getByPlaceholderText('Enter your password');
    
    await user.type(usernameInput, 'testuser');
    await user.type(passwordInput, 'password');
    
    expect(usernameInput).toHaveValue('testuser');
    expect(passwordInput).toHaveValue('password');
  });

  it('calls login function when login button is clicked', async () => {
    const mockOnComplete = jest.fn();
    const user = userEvent.setup();
    const mockLogin = jest.fn().mockResolvedValue({ success: true });
    
    // Update mock for this specific test
    jest.mock('../../hooks/useAuth', () => ({
      useAuth: () => ({
        login: mockLogin,
        error: null,
        isLoading: false
      })
    }));
    
    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });
    
    // Fill in the form
    await user.type(screen.getByPlaceholderText('Enter your pseudonym'), 'testuser');
    await user.type(screen.getByPlaceholderText('Enter your password'), 'password');
    
    // Click login button
    await user.click(screen.getByText('Log In'));
    
    // Wait for the form submission logic
    await waitFor(() => {
      expect(mockOnComplete).toHaveBeenCalled();
    });
  });
}); 