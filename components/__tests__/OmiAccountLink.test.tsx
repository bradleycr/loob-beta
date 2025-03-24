import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OmiAccountLink } from '../OmiAccountLink';
import { GlobalStateProvider } from '../GlobalStateContext';
import '@testing-library/jest-dom';

// Mock the GlobalStateContext hook
jest.mock('../GlobalStateContext', () => {
  const originalModule = jest.requireActual('../GlobalStateContext');
  
  return {
    ...originalModule,
    useGlobalState: () => ({
      userId: 'test-user-id',
    }),
    GlobalStateProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

// Mock the fetch function
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({ 
      success: true, 
      token: 'test-token', 
      expiresAt: new Date(Date.now() + 600000).toISOString() 
    }),
  })
) as jest.Mock;

// Mock the QRCode component
jest.mock('react-qr-code', () => ({
  __esModule: true,
  default: ({ value }: { value: string }) => (
    <div data-testid="qr-code">Mock QR Code: {value}</div>
  ),
}));

describe('OmiAccountLink Component', () => {
  const mockOnClose = jest.fn();
  
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderComponent = () => {
    return render(
      <GlobalStateProvider>
        <OmiAccountLink onClose={mockOnClose} />
      </GlobalStateProvider>
    );
  };

  it('renders the component correctly', () => {
    renderComponent();
    
    expect(screen.getByText('Link Your Omi Device')).toBeInTheDocument();
    expect(screen.getByText('Generate QR Code')).toBeInTheDocument();
  });

  it('generates a QR code when the button is clicked', async () => {
    const user = userEvent.setup();
    renderComponent();
    
    const generateButton = screen.getByText('Generate QR Code');
    await user.click(generateButton);
    
    // Check that fetch was called with the correct endpoint
    expect(global.fetch).toHaveBeenCalledWith('/api/omi-auth', expect.anything());
    
    // Wait for the QR code to be displayed
    await waitFor(() => {
      expect(screen.getByTestId('qr-code')).toBeInTheDocument();
    });
  });

  it('shows an error message when token generation fails', async () => {
    // Override the fetch mock for this test only
    (global.fetch as jest.Mock).mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        json: () => Promise.resolve({ 
          success: false, 
          message: 'Failed to generate token' 
        }),
      })
    );
    
    const user = userEvent.setup();
    renderComponent();
    
    const generateButton = screen.getByText('Generate QR Code');
    await user.click(generateButton);
    
    // Wait for the error message to be displayed
    await waitFor(() => {
      expect(screen.getByText('Failed to generate token')).toBeInTheDocument();
    });
  });

  it('calls onClose when the close button is clicked', async () => {
    const user = userEvent.setup();
    renderComponent();
    
    const closeButton = screen.getByRole('button', { name: /close/i });
    await user.click(closeButton);
    
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('formats time remaining correctly', async () => {
    // Set up the component with a token and expiration time
    jest.useFakeTimers();
    const expirationTime = new Date(Date.now() + 600000).toISOString(); // 10 minutes from now
    
    (global.fetch as jest.Mock).mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ 
          success: true, 
          token: 'test-token', 
          expiresAt: expirationTime
        }),
      })
    );
    
    const user = userEvent.setup();
    renderComponent();
    
    const generateButton = screen.getByText('Generate QR Code');
    await user.click(generateButton);
    
    // Wait for the QR code and timer to be displayed
    await waitFor(() => {
      expect(screen.getByTestId('qr-code')).toBeInTheDocument();
      expect(screen.getByText(/expires in/i)).toBeInTheDocument();
    });
    
    // Advance time by 1 minute and check that the timer updates
    act(() => {
      jest.advanceTimersByTime(60000);
    });
    
    // Since we've advanced by 1 minute, we should see "9 minutes" remaining
    await waitFor(() => {
      expect(screen.getByText(/expires in 9 minutes/i)).toBeInTheDocument();
    });
    
    jest.useRealTimers();
  });
}); 