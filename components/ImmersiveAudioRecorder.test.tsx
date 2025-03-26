'use client';

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ImmersiveAudioRecorder } from './ImmersiveAudioRecorder';
import { GlobalStateProvider } from './GlobalStateContext';

// Mock the WebGL and AudioContext APIs
const mockCanvasContext = {
  getImageData: jest.fn(),
  putImageData: jest.fn(),
  drawImage: jest.fn(),
  fillRect: jest.fn(),
  clearRect: jest.fn(),
  fill: jest.fn(),
  beginPath: jest.fn(),
  closePath: jest.fn(),
  arc: jest.fn(),
};

HTMLCanvasElement.prototype.getContext = jest.fn(() => mockCanvasContext);

// Mock MediaStream and MediaRecorder
global.MediaStream = jest.fn(() => ({
  getTracks: jest.fn(() => [
    { stop: jest.fn(), enabled: true },
  ]),
}));

global.MediaRecorder = jest.fn(() => ({
  start: jest.fn(),
  stop: jest.fn(),
  ondataavailable: jest.fn(),
  state: 'inactive',
  mimeType: 'audio/webm',
}));

// Mock THREE.js
jest.mock('three', () => ({
  Scene: jest.fn(() => ({
    add: jest.fn(),
    background: {},
    remove: jest.fn(),
  })),
  PerspectiveCamera: jest.fn(),
  WebGLRenderer: jest.fn(() => ({
    setPixelRatio: jest.fn(),
    setSize: jest.fn(),
    setClearColor: jest.fn(),
    render: jest.fn(),
    dispose: jest.fn(),
  })),
  Color: jest.fn(),
  Points: jest.fn(),
  BufferGeometry: jest.fn(() => ({
    setAttribute: jest.fn(),
    dispose: jest.fn(),
  })),
  BufferAttribute: jest.fn(),
  ShaderMaterial: jest.fn(() => ({
    dispose: jest.fn(),
  })),
  AdditiveBlending: 'additive',
}));

// Mock AudioContext
window.AudioContext = jest.fn(() => ({
  createAnalyser: jest.fn(() => ({
    fftSize: 32,
    frequencyBinCount: 16,
    connect: jest.fn(),
    disconnect: jest.fn(),
    getByteFrequencyData: jest.fn(),
  })),
  createMediaStreamSource: jest.fn(() => ({
    connect: jest.fn(),
  })),
  close: jest.fn(),
}));

// Mock navigator.mediaDevices.getUserMedia
Object.defineProperty(global.navigator, 'mediaDevices', {
  value: {
    getUserMedia: jest.fn(() => Promise.resolve(new MediaStream())),
  },
  writable: true,
});

describe('ImmersiveAudioRecorder', () => {
  const mockOnClose = jest.fn();
  const mockOnRecordingComplete = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should not render when isOpen is false', () => {
    render(
      <GlobalStateProvider>
        <ImmersiveAudioRecorder
          isOpen={false}
          onClose={mockOnClose}
          onRecordingComplete={mockOnRecordingComplete}
        />
      </GlobalStateProvider>
    );

    // The component should not be in the document
    expect(screen.queryByText('Listening...')).not.toBeInTheDocument();
  });

  it('should render when isOpen is true', async () => {
    render(
      <GlobalStateProvider>
        <ImmersiveAudioRecorder
          isOpen={true}
          onClose={mockOnClose}
          onRecordingComplete={mockOnRecordingComplete}
        />
      </GlobalStateProvider>
    );

    // The component should be in the document
    await waitFor(() => {
      expect(screen.getByText('Listening...')).toBeInTheDocument();
    });

    // Check for control buttons
    expect(screen.getByRole('button', { name: /cancel recording/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /done recording/i })).toBeInTheDocument();
  });

  it('should call onClose when the cancel button is clicked', async () => {
    render(
      <GlobalStateProvider>
        <ImmersiveAudioRecorder
          isOpen={true}
          onClose={mockOnClose}
          onRecordingComplete={mockOnRecordingComplete}
        />
      </GlobalStateProvider>
    );

    // Find and click the cancel button
    const cancelButton = await screen.findByRole('button', { name: /cancel recording/i });
    fireEvent.click(cancelButton);

    // onClose should be called
    expect(mockOnClose).toHaveBeenCalled();
  });

  it('should start recording automatically when opened', async () => {
    render(
      <GlobalStateProvider>
        <ImmersiveAudioRecorder
          isOpen={true}
          onClose={mockOnClose}
          onRecordingComplete={mockOnRecordingComplete}
        />
      </GlobalStateProvider>
    );

    // getUserMedia should be called to request microphone access
    await waitFor(() => {
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ audio: true });
    });
  });

  it('should show the processing state when done button is clicked', async () => {
    // Mock MediaRecorder.prototype.onstop to simulate recording completion
    const mockBlob = new Blob([], { type: 'audio/webm' });
    
    render(
      <GlobalStateProvider>
        <ImmersiveAudioRecorder
          isOpen={true}
          onClose={mockOnClose}
          onRecordingComplete={mockOnRecordingComplete}
        />
      </GlobalStateProvider>
    );

    // Find and click the done button
    const doneButton = await screen.findByRole('button', { name: /done recording/i });
    fireEvent.click(doneButton);

    // It should show "Processing..." status
    await waitFor(() => {
      expect(screen.getByText('Processing...')).toBeInTheDocument();
    });
  });
}); 