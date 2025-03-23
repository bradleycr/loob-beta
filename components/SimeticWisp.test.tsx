import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { SimeticWisp } from './SimeticWisp';

// Mock Three.js
jest.mock('three', () => ({
  Scene: jest.fn(),
  PerspectiveCamera: jest.fn(),
  WebGLRenderer: jest.fn(() => ({
    setPixelRatio: jest.fn(),
    setSize: jest.fn(),
    render: jest.fn(),
  })),
  Points: jest.fn(),
  BufferGeometry: jest.fn(() => ({
    setAttribute: jest.fn(),
    dispose: jest.fn(),
  })),
  Float32BufferAttribute: jest.fn(),
  ShaderMaterial: jest.fn(() => ({
    dispose: jest.fn(),
  })),
  Color: jest.fn(),
  AmbientLight: jest.fn(),
  AdditiveBlending: 2,
}));

// Mock dat.gui
jest.mock('dat.gui', () => ({
  GUI: jest.fn(() => ({
    destroy: jest.fn(),
    addFolder: jest.fn(() => ({
      add: jest.fn(() => ({
        onChange: jest.fn(),
      })),
      addColor: jest.fn(() => ({
        onChange: jest.fn(),
      })),
      open: jest.fn(),
    })),
  })),
}));

describe('SimeticWisp', () => {
  beforeEach(() => {
    // Mock window methods
    global.requestAnimationFrame = jest.fn();
    global.cancelAnimationFrame = jest.fn();
    
    // Mock AudioContext
    global.AudioContext = jest.fn(() => ({
      createAnalyser: jest.fn(() => ({
        connect: jest.fn(),
        disconnect: jest.fn(),
        getByteFrequencyData: jest.fn(),
      })),
      createMediaStreamSource: jest.fn(),
      close: jest.fn(),
    }));

    // Mock getUserMedia
    global.navigator.mediaDevices = {
      getUserMedia: jest.fn().mockResolvedValue({}),
    };

    // Mock localStorage
    const localStorageMock = {
      getItem: jest.fn(),
      setItem: jest.fn(),
      clear: jest.fn()
    };
    global.localStorage = localStorageMock;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders without errors', () => {
    render(<SimeticWisp onClose={() => {}} />);
    expect(screen.getByText('Simetic Wisp')).toBeInTheDocument();
  });

  it('renders the canvas element', () => {
    render(<SimeticWisp onClose={() => {}} />);
    const canvas = screen.getByRole('canvas');
    expect(canvas).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', () => {
    const onClose = jest.fn();
    render(<SimeticWisp onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('Close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('saves settings when save button is clicked', () => {
    render(<SimeticWisp onClose={() => {}} />);
    fireEvent.click(screen.getByText('Save Settings'));
    expect(localStorage.setItem).toHaveBeenCalled();
  });

  it('updates wisp settings when GUI controls are changed', async () => {
    render(<SimeticWisp onClose={() => {}} />);
    
    // Wait for GUI to be initialized
    await screen.findByText('Wisp Settings');

    // Simulate changing audio sensitivity
    fireEvent.change(screen.getByLabelText('Audio Sensitivity'), { target: { value: 2.5 } });
    expect(screen.getByLabelText('Audio Sensitivity')).toHaveValue(2.5);

    // Simulate changing noise scale
    fireEvent.change(screen.getByLabelText('Noise Scale'), { target: { value: 0.5 } });
    expect(screen.getByLabelText('Noise Scale')).toHaveValue(0.5);

    // Add more tests for other GUI controls
  });

  it('saves wisp settings to localStorage', async () => {
    render(<SimeticWisp onClose={() => {}} />);

    // Wait for GUI to be initialized
    await screen.findByText('Wisp Settings');

    // Simulate changing settings
    fireEvent.change(screen.getByLabelText('Audio Sensitivity'), { target: { value: 2.5 } });
    fireEvent.change(screen.getByLabelText('Noise Scale'), { target: { value: 0.5 } });

    // Simulate clicking the save button
    fireEvent.click(screen.getByText('Save Settings'));

    // Check if settings are saved to localStorage
    expect(localStorage.setItem).toHaveBeenCalledWith('wispSettings', expect.any(String));
  });

  // Add more tests for audio reactivity, loading settings from localStorage, etc.
}); 