import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../test/setup';
import { POAPMinting, Props } from '../POAPMinting';

// Mock the react-qr-code module
jest.mock('react-qr-code', () => ({
  __esModule: true,
  default: () => <div data-testid="mock-qr-code">QR Code</div>
}));

// Mock axios
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    post: jest.fn().mockResolvedValue({ data: { success: true } }),
    get: jest.fn().mockResolvedValue({ data: { success: true } })
  }
}));

// Mock canvas and media elements
window.HTMLMediaElement.prototype.play = jest.fn();
const mockStream = {
  getTracks: jest.fn().mockReturnValue([{ stop: jest.fn() }])
};
global.navigator.mediaDevices = {
  getUserMedia: jest.fn().mockResolvedValue(mockStream)
} as any;

// Mock canvas for frame capture
const mockDataURL = 'data:image/jpeg;base64,mockbase64data';
const mockCanvasContext = {
  drawImage: jest.fn(),
};

HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue(mockCanvasContext);
HTMLCanvasElement.prototype.toDataURL = jest.fn().mockReturnValue(mockDataURL);

describe('POAPMinting', () => {
  const mockProps: Props = {
    onClose: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without crashing', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    expect(screen.getByText('Real-time POAP Minting')).toBeInTheDocument();
  });

  it('displays stream controls', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    expect(screen.getByText('Start Stream')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
  });

  it('displays QR placeholder initially', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    expect(screen.getByText('Generate QR to continue')).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    fireEvent.click(screen.getByText('×'));
    expect(mockProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('starts stream when Start Stream button is clicked', async () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    const startButton = screen.getByText('Start Stream');
    
    fireEvent.click(startButton);
    
    await waitFor(() => {
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ video: true });
    });
  });

  it('should stop the stream when Stop Stream is clicked', async () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Start stream first
    const startButton = screen.getByText('Start Stream');
    fireEvent.click(startButton);
    
    await waitFor(() => {
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled();
    });
    
    // Now test stopping the stream
    const stopButton = screen.getByText('Stop Stream');
    fireEvent.click(stopButton);
    
    await waitFor(() => {
      expect(mockStream.getTracks).toHaveBeenCalled();
      expect(mockStream.getTracks()[0].stop).toHaveBeenCalled();
    });
  });

  it('shows settings panel when Settings button is clicked', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    const settingsButton = screen.getByText('Settings');
    
    fireEvent.click(settingsButton);
    
    expect(screen.getByText('POAP Settings')).toBeInTheDocument();
    expect(screen.getByText('Event Name')).toBeInTheDocument();
    expect(screen.getByText('Save & Setup Event')).toBeInTheDocument();
  });

  it('closes settings panel when Close button is clicked', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Open settings
    fireEvent.click(screen.getByText('Settings'));
    expect(screen.getByText('POAP Settings')).toBeInTheDocument();
    
    // Close settings
    fireEvent.click(screen.getByText('Close'));
    expect(screen.queryByText('POAP Settings')).not.toBeInTheDocument();
  });

  it('has Generate QR Code button disabled initially', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    const generateButton = screen.getByText('Generate QR Code');
    expect(generateButton).toBeDisabled();
  });

  it('shows POAP status section', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    expect(screen.getByText('POAP Status')).toBeInTheDocument();
    expect(screen.getByText('Event ID:')).toBeInTheDocument();
    expect(screen.getByText('Available Mint Links:')).toBeInTheDocument();
    expect(screen.getByText('Minted POAPs:')).toBeInTheDocument();
  });

  it('starts with no minted POAPs displayed', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    expect(screen.queryByText('Minted Moments')).not.toBeInTheDocument();
  });

  it('setup event flow works', async () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Open settings
    fireEvent.click(screen.getByText('Settings'));
    
    // Change event name
    const eventNameInput = screen.getByPlaceholderText('Event Name');
    fireEvent.change(eventNameInput, { target: { value: 'Test Event' } });
    
    // Setup event
    fireEvent.click(screen.getByText('Save & Setup Event'));
    
    // Settings should close automatically
    await waitFor(() => {
      expect(screen.queryByText('POAP Settings')).not.toBeInTheDocument();
    });
  });

  it('should enable Generate QR Code button after setting up event and starting stream', async () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Open settings and setup event
    fireEvent.click(screen.getByText('Settings'));
    const eventNameInput = screen.getByPlaceholderText('Event Name');
    fireEvent.change(eventNameInput, { target: { value: 'Test Event' } });
    fireEvent.click(screen.getByText('Save & Setup Event'));
    
    await waitFor(() => {
      expect(screen.queryByText('POAP Settings')).not.toBeInTheDocument();
    });
    
    // Start stream
    fireEvent.click(screen.getByText('Start Stream'));
    
    await waitFor(() => {
      const generateButton = screen.getByText('Generate QR Code');
      expect(generateButton).not.toBeDisabled();
    });
  });

  it('should generate QR code when button is clicked', async () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Setup event first
    fireEvent.click(screen.getByText('Settings'));
    const eventNameInput = screen.getByPlaceholderText('Event Name');
    fireEvent.change(eventNameInput, { target: { value: 'Test Event' } });
    fireEvent.click(screen.getByText('Save & Setup Event'));
    
    await waitFor(() => {
      expect(screen.queryByText('POAP Settings')).not.toBeInTheDocument();
    });
    
    // Start stream
    fireEvent.click(screen.getByText('Start Stream'));
    
    await waitFor(() => {
      const generateButton = screen.getByText('Generate QR Code');
      expect(generateButton).not.toBeDisabled();
    });
    
    // Generate QR code
    fireEvent.click(screen.getByText('Generate QR Code'));
    
    await waitFor(() => {
      expect(screen.getByTestId('mock-qr-code')).toBeInTheDocument();
    });
  });

  it('should simulate QR scan and mint a POAP', async () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Setup event first
    fireEvent.click(screen.getByText('Settings'));
    const eventNameInput = screen.getByPlaceholderText('Event Name');
    fireEvent.change(eventNameInput, { target: { value: 'Test Event' } });
    fireEvent.click(screen.getByText('Save & Setup Event'));
    
    await waitFor(() => {
      expect(screen.queryByText('POAP Settings')).not.toBeInTheDocument();
    });
    
    // Start stream
    fireEvent.click(screen.getByText('Start Stream'));
    
    await waitFor(() => {
      const generateButton = screen.getByText('Generate QR Code');
      expect(generateButton).not.toBeDisabled();
    });
    
    // Generate QR code
    fireEvent.click(screen.getByText('Generate QR Code'));
    
    await waitFor(() => {
      expect(screen.getByTestId('mock-qr-code')).toBeInTheDocument();
    });
    
    // Simulate scan
    fireEvent.click(screen.getByText('Simulate Scan'));
    
    // Wait for POAP to be minted
    await waitFor(() => {
      expect(screen.getByText('Minted Moments')).toBeInTheDocument();
    }, { timeout: 3000 });
  });

  it('updates capture delay when changed in settings', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Open settings
    fireEvent.click(screen.getByText('Settings'));
    
    // Find the capture delay input using just the role
    const delayInput = screen.getByRole('spinbutton');
    
    // Change the value
    fireEvent.change(delayInput, { target: { value: '5' } });
    
    // Check if the value was updated
    expect(delayInput).toHaveValue(5);
  });

  // New tests to improve coverage

  it('handles stream connection error', async () => {
    // Mock getUserMedia to reject
    (navigator.mediaDevices.getUserMedia as jest.Mock).mockRejectedValueOnce(new Error('Stream error'));
    
    renderWithProviders(<POAPMinting {...mockProps} />);
    const startButton = screen.getByText('Start Stream');
    
    fireEvent.click(startButton);
    
    await waitFor(() => {
      expect(screen.getByText('Stream inactive')).toBeInTheDocument();
    });
  });

  it('handles event name changes in settings', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Open settings
    fireEvent.click(screen.getByText('Settings'));
    
    // Find the event name input
    const eventNameInput = screen.getByPlaceholderText('Event Name');
    
    // Change the value
    fireEvent.change(eventNameInput, { target: { value: 'Custom Event Name' } });
    
    // Check if the value was updated
    expect(eventNameInput).toHaveValue('Custom Event Name');
  });

  it('handles invalid capture delay input', () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Open settings
    fireEvent.click(screen.getByText('Settings'));
    
    // Find the capture delay input
    const delayInput = screen.getByRole('spinbutton');
    
    // Change to invalid value (empty string)
    fireEvent.change(delayInput, { target: { value: '' } });
    
    // Should default to 3
    expect(delayInput).toHaveValue(3);
  });

  it('disables QR code generation when no mint links are available', async () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Start stream without setting up event
    fireEvent.click(screen.getByText('Start Stream'));
    
    await waitFor(() => {
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled();
    });
    
    // Generate QR Code button should still be disabled
    const generateButton = screen.getByText('Generate QR Code');
    expect(generateButton).toBeDisabled();
  });

  it('disables Simulate Scan button when QR code is not generated', async () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Setup event
    fireEvent.click(screen.getByText('Settings'));
    fireEvent.click(screen.getByText('Save & Setup Event'));
    
    await waitFor(() => {
      expect(screen.queryByText('POAP Settings')).not.toBeInTheDocument();
    });
    
    // Start stream
    fireEvent.click(screen.getByText('Start Stream'));
    
    // Simulate Scan button should be disabled
    const simulateButton = screen.getByText('Simulate Scan');
    expect(simulateButton).toBeDisabled();
  });

  it('displays correct mint links count in status section', async () => {
    renderWithProviders(<POAPMinting {...mockProps} />);
    
    // Setup event
    fireEvent.click(screen.getByText('Settings'));
    fireEvent.click(screen.getByText('Save & Setup Event'));
    
    await waitFor(() => {
      // Should show 5 mint links (the default in the component)
      expect(screen.getByText('5 / 5')).toBeInTheDocument();
    });
  });
}); 