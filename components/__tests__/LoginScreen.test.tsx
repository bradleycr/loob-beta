import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { LoginScreen } from '../LoginScreen';
import { renderWithProviders } from '../../test/setup';
import { act } from 'react-dom/test-utils';
import { useAuth } from '../../hooks/useAuth';

// Mock GlobalStateContext
jest.mock('../../hooks/useAuth', () => ({
  useAuth: jest.fn(),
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
  const mockLogin = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockLogin.mockResolvedValue({ success: true });
    (useAuth as jest.Mock).mockReturnValue({
      login: mockLogin,
      error: null,
      isLoading: false,
      refreshAuthState: jest.fn().mockResolvedValue(true),
    });
  });

  afterEach(() => {
    jest.clearAllTimers();
  });

  it('renders without crashing', async () => {
    const mockOnComplete = jest.fn();

    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });

    expect(screen.getByTestId('motion-loginScreen')).toBeInTheDocument();
  });

  it('renders the Loob logo', async () => {
    const mockOnComplete = jest.fn();

    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });

    expect(screen.getByAltText('Loob Logo')).toBeInTheDocument();
  });

  it('renders only the email magic-link form (no password fields)', async () => {
    const mockOnComplete = jest.fn();

    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });

    expect(screen.getByPlaceholderText('you@example.com')).toBeInTheDocument();
    expect(screen.getByText(/Email me a sign-in link/i)).toBeInTheDocument();
    expect(screen.queryByText('Continue as guest')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    expect(screen.queryByText('Log In')).not.toBeInTheDocument();
    expect(screen.queryByText(/Forgot password/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Create an account')).not.toBeInTheDocument();
  });

  it('allows users to enter their email', async () => {
    const mockOnComplete = jest.fn();
    const user = userEvent.setup();

    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });

    const emailInput = screen.getByPlaceholderText('you@example.com');
    await user.type(emailInput, 'testuser@example.com');

    expect(emailInput).toHaveValue('testuser@example.com');
  });

  it('offers no guest entry point by default', async () => {
    const mockOnComplete = jest.fn();

    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={mockOnComplete} />);
    });

    expect(screen.queryByRole('button', { name: /continue as guest/i })).not.toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();
    expect(mockOnComplete).not.toHaveBeenCalled();
  });

  it('links signed-out visitors to the public About tour', async () => {
    await act(async () => {
      renderWithProviders(<LoginScreen onComplete={jest.fn()} />);
    });

    const aboutLink = screen.getByRole('link', { name: /see how loob works/i });
    expect(aboutLink).toBeInTheDocument();
    expect(aboutLink).toHaveAttribute('href', '/about');
  });
});
