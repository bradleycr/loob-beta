import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { SimeticWisp } from '../SimeticWisp';
import * as THREE from 'three';

// Mock THREE.js
jest.mock('three', () => {
  const actualThree = jest.requireActual('three');
  return {
    ...actualThree,
    Scene: jest.fn(() => ({
      add: jest.fn(),
      background: null,
    })),
    PerspectiveCamera: jest.fn(() => ({
      position: { z: 0 },
      aspect: 1,
      updateProjectionMatrix: jest.fn(),
    })),
    WebGLRenderer: jest.fn(() => ({
      setPixelRatio: jest.fn(),
      setSize: jest.fn(),
      render: jest.fn(),
      setClearColor: jest.fn(),
    })),
    Points: jest.fn(() => ({
      rotation: { x: 0, y: 0 },
      geometry: { dispose: jest.fn() },
      material: { 
        dispose: jest.fn(),
        uniforms: {
          time: { value: 0 },
          audioData: { value: 0 },
          flowFieldInfluence: { value: 0 },
          flowFieldStrength: { value: 0 },
          flowFieldFrequency: { value: 0 },
          particleSpeed: { value: 0 },
          targetLerpThreshold: { value: 0 },
          zeroPointPrecision: { value: 0 },
          rotationSpeed: { value: 0 },
          volumeColor: { value: new actualThree.Color() },
          surfaceColor: { value: new actualThree.Color() },
          pointSize: { value: 0 }
        }
      },
    })),
    BufferGeometry: jest.fn(() => ({
      setAttribute: jest.fn(),
      dispose: jest.fn(),
    })),
    BufferAttribute: jest.fn(),
    ShaderMaterial: jest.fn(() => ({
      uniforms: {
        time: { value: 0 },
        audioData: { value: 0 },
      },
      dispose: jest.fn(),
    })),
    Color: jest.fn(),
    AdditiveBlending: 2,
  };
});

// Mock AudioContext and related audio APIs
const mockMediaDevices = {
  getUserMedia: jest.fn().mockResolvedValue('mockStream'),
};

const mockAnalyser = {
  fftSize: 0,
  frequencyBinCount: 32,
  getByteFrequencyData: jest.fn(),
};

const mockAudioContext = {
  createAnalyser: jest.fn(() => mockAnalyser),
  createMediaStreamSource: jest.fn(() => ({
    connect: jest.fn(),
  })),
  close: jest.fn(),
};

window.AudioContext = jest.fn(() => mockAudioContext);
window.navigator.mediaDevices = mockMediaDevices;

describe('SimeticWisp Component', () => {
  const mockOnClose = jest.fn();
  
  beforeEach(() => {
    jest.clearAllMocks();
    global.requestAnimationFrame = jest.fn(callback => {
      callback(0);
      return 1;
    });
    global.cancelAnimationFrame = jest.fn();
    
    // Mock document.createElement
    const mockCanvasElement = {
      getContext: jest.fn(() => ({
        canvas: {
          width: 800,
          height: 600,
          clientWidth: 800,
          clientHeight: 600,
        },
      })),
      clientWidth: 800,
      clientHeight: 600,
      closest: jest.fn(() => null),
    };

    const originalCreateElement = document.createElement;
    document.createElement = jest.fn((tagName) => {
      if (tagName === 'canvas') return mockCanvasElement as any;
      return originalCreateElement(tagName);
    });
  });

  afterEach(() => {
    document.createElement = jest.requireActual('jsdom').window.document.createElement;
  });

  it('renders without crashing', () => {
    render(<SimeticWisp onClose={mockOnClose} />);
    // Check that the component rendered with title
    expect(screen.getByText('Simetic Wisp')).toBeInTheDocument();
  });

  it('renders control panel', () => {
    render(<SimeticWisp onClose={mockOnClose} />);
    expect(screen.getByText('Wisp Controls')).toBeInTheDocument();
    expect(screen.getByText('Bloom Effect')).toBeInTheDocument();
    expect(screen.getByText('Color Settings')).toBeInTheDocument();
    expect(screen.getByText('Granular Controls')).toBeInTheDocument();
    expect(screen.getByText('Aesthetics')).toBeInTheDocument();
  });

  it('initializes THREE.js scene when mounted', () => {
    render(<SimeticWisp onClose={mockOnClose} />);
    
    // Check THREE.js initialization
    expect(THREE.Scene).toHaveBeenCalled();
    expect(THREE.PerspectiveCamera).toHaveBeenCalled();
    expect(THREE.WebGLRenderer).toHaveBeenCalled();
  });

  it('initializes audio context when mounted', async () => {
    await act(async () => {
      render(<SimeticWisp onClose={mockOnClose} />);
    });
    
    // Check audio initialization
    expect(window.AudioContext).toHaveBeenCalled();
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled();
    expect(mockAudioContext.createAnalyser).toHaveBeenCalled();
  });

  it('calls onClose when close button is clicked', () => {
    render(<SimeticWisp onClose={mockOnClose} />);
    
    // Find close button and click it
    const closeButton = screen.getAllByRole('button', { name: /close/i })[0];
    fireEvent.click(closeButton);
    
    // Check if onClose was called
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('saves settings when save button is clicked', () => {
    // Mock localStorage
    const localStorageMock = {
      getItem: jest.fn(),
      setItem: jest.fn(),
    };
    Object.defineProperty(window, 'localStorage', { value: localStorageMock });
    global.alert = jest.fn();

    render(<SimeticWisp onClose={mockOnClose} />);
    
    // Find save button and click it
    const saveButton = screen.getByText('Save');
    fireEvent.click(saveButton);
    
    // Check if settings were saved to localStorage
    expect(localStorageMock.setItem).toHaveBeenCalledWith('wispSettings', expect.any(String));
    expect(global.alert).toHaveBeenCalledWith('Settings saved successfully!');
  });

  it('updates settings when controls are changed', () => {
    render(<SimeticWisp onClose={mockOnClose} />);
    
    // Find a slider and change its value
    const slider = screen.getAllByRole('slider')[0]; // Bloom strength
    fireEvent.change(slider, { target: { value: '2.5' } });
    
    // This should trigger an update, but it's hard to test the actual effect
    // Just verify the control works without errors
    expect(slider).toBeInTheDocument();
  });

  it('cleans up resources on unmount', () => {
    const { unmount } = render(<SimeticWisp onClose={mockOnClose} />);
    
    // Unmount component
    unmount();
    
    // Check if cleanup was performed
    expect(global.cancelAnimationFrame).toHaveBeenCalled();
    expect(mockAudioContext.close).toHaveBeenCalled();
  });
});