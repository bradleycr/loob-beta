import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { SplashScreen } from '../SplashScreen';
import { renderWithProviders } from '../../test/setup';

// Mock GlobalStateContext
jest.mock('../GlobalStateContext', () => ({
  useGlobalState: () => ({
    setUserState: jest.fn(),
    setSessionId: jest.fn(),
    userId: null,
    isAnonymous: false
  })
}));

// Mock fetch API
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({ success: true }),
  })
) as jest.Mock;

describe('SplashScreen', () => {
  it('renders without crashing', () => {
    const mockOnClose = jest.fn();
    renderWithProviders(<SplashScreen onClose={mockOnClose} />);
    // Basic assertion to check if component renders
    expect(screen.getByText(/Welcome to Loob/i)).toBeInTheDocument();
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
