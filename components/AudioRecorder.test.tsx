'use client';

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { AudioRecorder } from './AudioRecorder';
import { GlobalStateProvider } from './GlobalStateContext';
import * as permissions from '../utils/permissions';

// Mock permissions
jest.mock('../utils/permissions', () => ({
  checkPermission: jest.fn(),
  requestMicrophonePermission: jest.fn(),
  getPermissionInstructions: jest.fn()
}));

// Mock MediaRecorder
class MockMediaRecorder {
  start = jest.fn();
  stop = jest.fn();
  state = 'inactive';
  ondataavailable = jest.fn();
  onstop = jest.fn();
  
  constructor() {
    setTimeout(() => {
      // Simulate recording data
      if (this.ondataavailable) {
        this.ondataavailable({ data: new Blob(['test audio data'], { type: 'audio/webm' }) });
      }
      // Set state to recording
      this.state = 'recording';
    }, 100);
  }
}

// Mock navigator.mediaDevices
const mockMediaDevices = {
  getUserMedia: jest.fn().mockResolvedValue({
    getTracks: () => [{ stop: jest.fn(), enabled: true }]
  })
};

// Mock audio context
class MockAudioContext {
  createAnalyser = jest.fn().mockReturnValue({
    connect: jest.fn(),
    disconnect: jest.fn(),
    fftSize: 0,
    getByteFrequencyData: jest.fn(array => {
      // Fill with some test values
      for (let i = 0; i < array.length; i++) {
        array[i] = Math.floor(Math.random() * 255);
      }
    }),
    frequencyBinCount: 128
  });
  
  createMediaStreamSource = jest.fn().mockReturnValue({
    connect: jest.fn(),
    disconnect: jest.fn()
  });
  
  close = jest.fn();
}

// Setup global mocks before tests
beforeAll(() => {
  // Mock navigator
  Object.defineProperty(global, 'navigator', {
    value: {
      mediaDevices: mockMediaDevices,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
    },
    writable: true
  });
  
  // Mock MediaRecorder
  global.MediaRecorder = MockMediaRecorder;
  global.MediaRecorder.isTypeSupported = jest.fn(type => type === 'audio/webm');
  
  // Mock AudioContext
  global.AudioContext = MockAudioContext;
  global.webkitAudioContext = MockAudioContext;
  
  // Mock requestAnimationFrame and cancelAnimationFrame
  global.requestAnimationFrame = jest.fn(cb => setTimeout(cb, 0));
  global.cancelAnimationFrame = jest.fn(id => clearTimeout(id));
  
  // Mock checkPermission
  (permissions.checkPermission as jest.Mock).mockResolvedValue('granted');
});

afterEach(() => {
  jest.clearAllMocks();
});

// Mock GlobalStateProvider for tests
const MockGlobalStateProvider: React.FC<{children: React.ReactNode}> = ({ children }) => {
  const [isRecording, setIsRecording] = React.useState(false);
  return (
    <GlobalStateProvider value={{ isRecording, setIsRecording, activeCompanion: null }}>
      {children}
    </GlobalStateProvider>
  );
};

describe('AudioRecorder Component', () => {
  // Basic rendering test
  test('renders the audio recorder', () => {
    render(
      <MockGlobalStateProvider>
        <AudioRecorder onRecordingComplete={jest.fn()} />
      </MockGlobalStateProvider>
    );
    
    expect(screen.getByTestId('audio-recorder')).toBeInTheDocument();
  });
  
  // Test start/stop recording
  test('handles start and stop recording', async () => {
    const onRecordingComplete = jest.fn();
    
    render(
      <MockGlobalStateProvider>
        <AudioRecorder onRecordingComplete={onRecordingComplete} />
      </MockGlobalStateProvider>
    );
    
    // Click start recording button
    const recordButton = screen.getByRole('button', { name: /start recording/i });
    fireEvent.click(recordButton);
    
    // Wait for recording to start
    await waitFor(() => {
      expect(mockMediaDevices.getUserMedia).toHaveBeenCalledWith({ audio: expect.any(Object) });
    });
    
    // Simulate recording for a bit
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 500));
    });
    
    // Should now show stop button
    const stopButton = screen.getByRole('button', { name: /stop recording/i });
    fireEvent.click(stopButton);
    
    // Should call onRecordingComplete
    await waitFor(() => {
      expect(onRecordingComplete).toHaveBeenCalledWith(expect.any(Blob));
    });
  });
  
  // Test for permission denied
  test('handles microphone permission denied', async () => {
    // Override permission mock for this test
    (permissions.checkPermission as jest.Mock).mockResolvedValueOnce('denied');
    (permissions.getPermissionInstructions as jest.Mock).mockReturnValueOnce('Allow microphone access in settings');
    
    render(
      <MockGlobalStateProvider>
        <AudioRecorder onRecordingComplete={jest.fn()} />
      </MockGlobalStateProvider>
    );
    
    // Click start recording button
    const recordButton = screen.getByRole('button', { name: /start recording/i });
    fireEvent.click(recordButton);
    
    // Should show error message
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/microphone access needed/i);
    });
  });
  
  // Test for unsupported browser
  test('displays message when browser not supported', async () => {
    // Temporarily remove MediaRecorder support
    const originalMediaRecorder = global.MediaRecorder;
    delete global.MediaRecorder;
    
    render(
      <MockGlobalStateProvider>
        <AudioRecorder onRecordingComplete={jest.fn()} />
      </MockGlobalStateProvider>
    );
    
    // Should show browser not supported message
    expect(screen.getByText(/browser doesn't support audio recording/i)).toBeInTheDocument();
    
    // Restore MediaRecorder
    global.MediaRecorder = originalMediaRecorder;
  });
  
  // Test long recording with chunking
  test('handles long recordings with chunking', async () => {
    const onRecordingComplete = jest.fn();
    
    // Mock long recording with multiple data chunks
    const originalMediaRecorder = global.MediaRecorder;
    global.MediaRecorder = class extends MockMediaRecorder {
      constructor() {
        super();
        
        // Simulate multiple chunks
        setTimeout(() => {
          this.state = 'recording';
          for (let i = 0; i < 5; i++) {
            setTimeout(() => {
              if (this.ondataavailable) {
                this.ondataavailable({ 
                  data: new Blob([`chunk ${i+1} data`], { type: 'audio/webm' }) 
                });
              }
            }, i * 100);
          }
        }, 100);
      }
    };
    
    render(
      <MockGlobalStateProvider>
        <AudioRecorder onRecordingComplete={onRecordingComplete} />
      </MockGlobalStateProvider>
    );
    
    // Start recording
    const recordButton = screen.getByRole('button', { name: /start recording/i });
    fireEvent.click(recordButton);
    
    // Wait for recording to start
    await waitFor(() => {
      expect(mockMediaDevices.getUserMedia).toHaveBeenCalled();
    });
    
    // Simulate long recording (3 seconds)
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 3000));
    });
    
    // Stop recording
    const stopButton = screen.getByRole('button', { name: /stop recording/i });
    fireEvent.click(stopButton);
    
    // Should call onRecordingComplete with the combined blob
    await waitFor(() => {
      expect(onRecordingComplete).toHaveBeenCalled();
      // The combined blob should have all chunks
      const capturedBlob = onRecordingComplete.mock.calls[0][0];
      expect(capturedBlob).toBeInstanceOf(Blob);
    });
    
    // Restore original MediaRecorder
    global.MediaRecorder = originalMediaRecorder;
  });
  
  // Test iOS-specific behavior
  test('has special handling for iOS devices', async () => {
    // Mock iOS device
    const originalUserAgent = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)',
      writable: true
    });
    
    // Mock iOS audio format support
    global.MediaRecorder.isTypeSupported = jest.fn(type => 
      type === 'audio/mp4' || type === 'audio/aac'
    );
    
    const onRecordingComplete = jest.fn();
    
    render(
      <MockGlobalStateProvider>
        <AudioRecorder onRecordingComplete={onRecordingComplete} />
      </MockGlobalStateProvider>
    );
    
    // Start recording
    const recordButton = screen.getByRole('button', { name: /start recording/i });
    fireEvent.click(recordButton);
    
    // Check that it's using iOS-specific formats
    await waitFor(() => {
      expect(global.MediaRecorder.isTypeSupported).toHaveBeenCalledWith('audio/mp4');
    });
    
    // Simulate recording for a bit
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 500));
    });
    
    // Stop recording
    const stopButton = screen.getByRole('button', { name: /stop recording/i });
    fireEvent.click(stopButton);
    
    // Should call onRecordingComplete with the iOS format
    await waitFor(() => {
      expect(onRecordingComplete).toHaveBeenCalled();
      const capturedBlob = onRecordingComplete.mock.calls[0][0];
      expect(capturedBlob.type).toMatch(/audio\/(mp4|aac)/);
    });
    
    // Restore original user agent
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUserAgent,
      writable: true
    });
  });
}); 