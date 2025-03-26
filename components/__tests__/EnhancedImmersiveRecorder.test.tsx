'use client';

import { screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/setup';
import { EnhancedImmersiveRecorder } from '../EnhancedImmersiveRecorder';
import { act } from 'react-dom/test-utils';
import '@testing-library/jest-dom';

// Mock the intentParser service
jest.mock('../../services/intentParser', () => ({
  parseTranscription: jest.fn().mockResolvedValue({
    intent: 'want-to-know',
    processedText: 'Test memory content',
    keywords: ['test', 'memory']
  }),
  shouldSaveAsMemory: jest.fn().mockReturnValue(true),
  createMemoryEntry: jest.fn().mockReturnValue({
    userId: 'test-user',
    type: 'want-to-know',
    content: 'Test memory content',
    keywords: ['test', 'memory'],
    createdAt: expect.any(String)
  }),
  parseTranscriptionIntent: jest.fn().mockImplementation((text, intent) => {
    return {
      intent: intent,
      processedText: text,
      keywords: ['test', 'memory']
    };
  })
}));

// Mock Web Audio API
beforeAll(() => {
  global.MediaRecorder = jest.fn().mockImplementation(() => ({
    start: jest.fn(),
    stop: jest.fn(),
    ondataavailable: jest.fn(),
    onstop: jest.fn(),
    state: 'inactive'
  }));

  global.AudioContext = jest.fn().mockImplementation(() => ({
    createAnalyser: () => ({
      connect: jest.fn(),
      disconnect: jest.fn(),
      fftSize: 256,
      frequencyBinCount: 128,
      getByteFrequencyData: jest.fn((array) => {
        // Mock frequency data for visualization
        for (let i = 0; i < array.length; i++) {
          array[i] = Math.floor(Math.random() * 255);
        }
      })
    }),
    createMediaStreamSource: jest.fn().mockReturnValue({
      connect: jest.fn(),
      disconnect: jest.fn()
    })
  }));

  // Mock navigator.mediaDevices
  Object.defineProperty(global.navigator, 'mediaDevices', {
    value: {
      getUserMedia: jest.fn().mockResolvedValue({
        getTracks: () => [{
          stop: jest.fn(),
          enabled: true
        }]
      })
    },
    configurable: true
  });

  // Mock fetch for transcriptions
  global.fetch = jest.fn().mockImplementation((url) => {
    if (url.includes('/api/transcribe')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ transcription: "This is a test transcription" })
      });
    }
    
    if (url.includes('/api/memories')) {
      return Promise.resolve({
        ok: true, 
        json: () => Promise.resolve({ 
          id: 'test-memory-id',
          type: 'want-to-know',
          content: 'Test memory content',
          keywords: ['test', 'memory'],
          createdAt: new Date().toISOString()
        })
      });
    }
    
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({})
    });
  });
});

// Mock for MediaRecorder
let chunksRef: Blob[] = [];

describe('EnhancedImmersiveRecorder', () => {
  const mockProps = {
    isOpen: true,
    onClose: jest.fn(),
    onMemoryCreated: jest.fn()
  };

  // Mock navigator.userAgent for testing iOS behavior
  const originalUserAgent = navigator.userAgent;
  
  beforeEach(() => {
    jest.clearAllMocks();
    chunksRef = [];
    
    // Reset the userAgent to default
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUserAgent,
      configurable: true
    });
  });
  
  afterEach(() => {
    // Reset to original value
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUserAgent,
      configurable: true
    });
  });
  
  // Mock for simulating iOS devices
  const mockIosUserAgent = () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
      configurable: true
    });
  };

  it('renders initial phase with horizontal option layout correctly', () => {
    renderWithProviders(<EnhancedImmersiveRecorder {...mockProps} />);
    
    // Check for option cards in horizontal layout
    expect(screen.getByText('I want you to know...')).toBeInTheDocument();
    expect(screen.getByText('I\'m looking for...')).toBeInTheDocument();
    expect(screen.getByText('Something else')).toBeInTheDocument();
    
    // Check for close button
    expect(screen.getByRole('button', { name: /close/i })).toBeInTheDocument();
  });

  it('transitions to recording phase when an option is clicked', async () => {
    renderWithProviders(<EnhancedImmersiveRecorder {...mockProps} />);
    
    // Click an option card
    const wantToKnowButton = screen.getByRole('button', { name: /I want you to know/i });
    await act(async () => {
      fireEvent.click(wantToKnowButton);
    });
    
    // Check for recording type indicator
    expect(screen.getByText('💭 I want you to know...')).toBeInTheDocument();
  });

  it('handles recording data for different device types', async () => {
    // Test with both default and iOS user agents
    const testCases = [
      { name: 'Default browser', setupMock: () => {} },
      { name: 'iOS device', setupMock: mockIosUserAgent }
    ];
    
    for (const testCase of testCases) {
      // Set up the appropriate user agent
      testCase.setupMock();
      
      renderWithProviders(<EnhancedImmersiveRecorder {...mockProps} />);
      
      // Start recording
      const wantToKnowButton = screen.getByRole('button', { name: /I want you to know/i });
      await act(async () => {
        fireEvent.click(wantToKnowButton);
      });
      
      // Create a blob with the appropriate type
      const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const mockBlob = new Blob(['test audio data'], { 
        type: isIOS ? 'audio/mp4' : 'audio/webm' 
      });
      const mockRecordingEvent = { data: mockBlob };
      
      // Simulate recording completion
      await act(async () => {
        const mediaRecorder = (global.MediaRecorder as jest.Mock).mock.results[0].value;
        mediaRecorder.ondataavailable(mockRecordingEvent);
        
        // Find and click stop recording through the ImmersiveAudioRecorder
        const stopButton = screen.getByRole('button', { name: /stop recording/i });
        fireEvent.click(stopButton);
        
        // Simulate the onStop event
        mediaRecorder.onstop();
      });
      
      // Check for processing text
      expect(screen.getByText('Processing your audio')).toBeInTheDocument();
      
      // Clean up
      cleanup();
    }
  });

  it('displays processing spinner during processing phase', async () => {
    renderWithProviders(<EnhancedImmersiveRecorder {...mockProps} />);
    
    // Start recording
    const wantToKnowButton = screen.getByRole('button', { name: /I want you to know/i });
    await act(async () => {
      fireEvent.click(wantToKnowButton);
    });
    
    // Mock a recording event
    const mockBlob = new Blob(['test audio data'], { type: 'audio/webm' });
    const mockRecordingEvent = { data: mockBlob };
    
    // Simulate recording data available and completion
    await act(async () => {
      const mediaRecorder = (global.MediaRecorder as jest.Mock).mock.results[0].value;
      mediaRecorder.ondataavailable(mockRecordingEvent);
      
      // Find and click stop recording through the ImmersiveAudioRecorder
      const stopButton = screen.getByRole('button', { name: /stop recording/i });
      fireEvent.click(stopButton);
      
      // Simulate the onStop event
      mediaRecorder.onstop();
    });
    
    // Check for processing text
    expect(screen.getByText('Processing your audio')).toBeInTheDocument();
  });

  it('shows confirmation UI with memory preview', async () => {
    renderWithProviders(<EnhancedImmersiveRecorder {...mockProps} />);
    
    // Start and complete recording process
    await act(async () => {
      // Start recording by selecting an option
      fireEvent.click(screen.getByRole('button', { name: /I want you to know/i }));
      
      // Mock recording data
      const mockBlob = new Blob(['test audio data'], { type: 'audio/webm' });
      const mockRecordingEvent = { data: mockBlob };
      
      // Simulate recording data available
      const mediaRecorder = (global.MediaRecorder as jest.Mock).mock.results[0].value;
      mediaRecorder.ondataavailable(mockRecordingEvent);
      
      // Stop recording
      fireEvent.click(screen.getByRole('button', { name: /stop recording/i }));
      
      // Simulate the onStop event
      mediaRecorder.onstop();
    });
    
    // Wait for confirmation UI
    await waitFor(() => {
      expect(screen.getByText('Is this what you meant?')).toBeInTheDocument();
    });
    
    // Check for confirmation buttons
    expect(screen.getByRole('button', { name: /yes, save this/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /no, try again/i })).toBeInTheDocument();
    
    // Check for memory preview
    expect(screen.getByText('This is a test transcription')).toBeInTheDocument();
  });

  it('calls onMemoryCreated when confirmed', async () => {
    renderWithProviders(<EnhancedImmersiveRecorder {...mockProps} />);
    
    // Start and complete recording process
    await act(async () => {
      // Start recording
      fireEvent.click(screen.getByRole('button', { name: /start recording/i }));
      
      // Mock recording data
      const mockBlob = new Blob(['test audio data'], { type: 'audio/webm' });
      const mockRecordingEvent = { data: mockBlob };
      
      // Simulate recording data available
      const mediaRecorder = (global.MediaRecorder as jest.Mock).mock.results[0].value;
      mediaRecorder.ondataavailable(mockRecordingEvent);
      
      // Stop recording
      fireEvent.click(screen.getByRole('button', { name: /stop recording/i }));
      
      // Simulate the onStop event
      mediaRecorder.onstop();
    });
    
    // Wait for processing to complete
    await waitFor(() => {
      expect(screen.getByText(/Is this what you meant?/i)).toBeInTheDocument();
    });
    
    // Confirm memory creation
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /yes, save this/i }));
    });
    
    // Wait for memory to be created
    await waitFor(() => {
      expect(mockProps.onMemoryCreated).toHaveBeenCalledWith(expect.objectContaining({
        id: 'test-memory-id',
        type: 'want-to-know',
        content: 'Test memory content'
      }));
    });
  });

  it('goes back to initial phase when trying again', async () => {
    renderWithProviders(<EnhancedImmersiveRecorder {...mockProps} />);
    
    // Start and complete recording process
    await act(async () => {
      // Start recording
      fireEvent.click(screen.getByRole('button', { name: /start recording/i }));
      
      // Mock recording data
      const mockBlob = new Blob(['test audio data'], { type: 'audio/webm' });
      const mockRecordingEvent = { data: mockBlob };
      
      // Simulate recording data available
      const mediaRecorder = (global.MediaRecorder as jest.Mock).mock.results[0].value;
      mediaRecorder.ondataavailable(mockRecordingEvent);
      
      // Stop recording
      fireEvent.click(screen.getByRole('button', { name: /stop recording/i }));
      
      // Simulate the onStop event
      mediaRecorder.onstop();
    });
    
    // Wait for processing to complete
    await waitFor(() => {
      expect(screen.getByText(/Is this what you meant?/i)).toBeInTheDocument();
    });
    
    // Choose to try again
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /no, try again/i }));
    });
    
    // Should be back at initial phase
    expect(screen.getByText('What would you like to share?')).toBeInTheDocument();
  });

  it('closes the recorder when close button is clicked', () => {
    renderWithProviders(<EnhancedImmersiveRecorder {...mockProps} />);
    
    // Click close button
    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);
    
    // Check that onClose was called
    expect(mockProps.onClose).toHaveBeenCalled();
  });

  it('displays error message when transcription fails', async () => {
    // Override the fetch mock to simulate a failed transcription
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockImplementation((url) => {
      if (url.includes('/api/transcribe')) {
        return Promise.resolve({
          ok: false,
          status: 500,
          json: () => Promise.resolve({ error: "Transcription failed" })
        });
      }
      return originalFetch(url);
    });
    
    renderWithProviders(<EnhancedImmersiveRecorder {...mockProps} />);
    
    // Start and complete recording process
    await act(async () => {
      // Start recording
      fireEvent.click(screen.getByRole('button', { name: /start recording/i }));
      
      // Mock recording data
      const mockBlob = new Blob(['test audio data'], { type: 'audio/webm' });
      const mockRecordingEvent = { data: mockBlob };
      
      // Simulate recording data available
      const mediaRecorder = (global.MediaRecorder as jest.Mock).mock.results[0].value;
      mediaRecorder.ondataavailable(mockRecordingEvent);
      
      // Stop recording
      fireEvent.click(screen.getByRole('button', { name: /stop recording/i }));
      
      // Simulate the onStop event
      mediaRecorder.onstop();
    });
    
    // Wait for error message to appear
    await waitFor(() => {
      expect(screen.getByText(/Sorry, I couldn't process your audio/i)).toBeInTheDocument();
    });
    
    // Restore the original fetch implementation
    global.fetch = originalFetch;
  });
}); 