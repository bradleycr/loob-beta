import '@testing-library/jest-dom';
import { render, RenderOptions } from '@testing-library/react';
import { GlobalStateProvider } from '../components/GlobalStateContext';
import { ModalProvider } from '../components/ModalContext';
import { HeaderProvider } from '../components/HeaderContext';
import 'openai/shims/node';
import 'groq-sdk/shims/node';
import React, { ReactElement } from 'react';

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: any) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...props} alt={props.alt || ''} />;
  },
}));

// Mock maplibre-gl
jest.mock('maplibre-gl', () => ({
  Map: class {
    remove() {}
    on() {}
    off() {}
    addControl() {}
    dragPan = {
      enable: jest.fn(),
      disable: jest.fn()
    };
    touchZoomRotate = {
      enable: jest.fn(),
      disable: jest.fn()
    };
  },
  NavigationControl: class {
    constructor() {}
  },
  Marker: class {
    constructor() {
      return {
        setLngLat: () => ({ addTo: () => {} }),
        remove: () => {}
      };
    }
  },
  Popup: class {
    constructor() {
      return {
        setLngLat: () => ({ setHTML: () => ({ addTo: () => {} }) }),
        remove: () => {}
      };
    }
  }
}));

// Mock window.URL.createObjectURL
if (typeof window !== 'undefined') {
  window.URL.createObjectURL = jest.fn();
  window.URL.revokeObjectURL = jest.fn();
}

// Mock fetch for OpenAI and groq-sdk
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({}),
    text: () => Promise.resolve(''),
    blob: () => Promise.resolve(new Blob()),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
  })
) as jest.Mock;

// Mock Request for OpenAI and groq-sdk
global.Request = jest.fn() as any;

// Mock WebSocket for groq-sdk
global.WebSocket = jest.fn() as any;

// Mock TextEncoder/TextDecoder if not available
if (typeof TextEncoder === 'undefined') {
  global.TextEncoder = require('util').TextEncoder;
}
if (typeof TextDecoder === 'undefined') {
  global.TextDecoder = require('util').TextDecoder;
}

// Mock IntersectionObserver
class IntersectionObserverMock {
  readonly root: Element | null = null;
  readonly rootMargin: string = '';
  readonly thresholds: ReadonlyArray<number> = [];
  
  constructor() {
    this.observe = jest.fn();
    this.unobserve = jest.fn();
    this.disconnect = jest.fn();
  }
  
  observe = jest.fn();
  unobserve = jest.fn();
  disconnect = jest.fn();
}

Object.defineProperty(window, 'IntersectionObserver', {
  writable: true,
  configurable: true,
  value: IntersectionObserverMock
});

// Mock ResizeObserver
class ResizeObserverMock {
  constructor() {
    this.observe = jest.fn();
    this.unobserve = jest.fn();
    this.disconnect = jest.fn();
  }
  
  observe = jest.fn();
  unobserve = jest.fn();
  disconnect = jest.fn();
}

Object.defineProperty(window, 'ResizeObserver', {
  writable: true,
  configurable: true,
  value: ResizeObserverMock
});

// Mock matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: jest.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

// Mock function for next/navigation
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
    back: jest.fn(),
    forward: jest.fn(),
  })),
  useSearchParams: jest.fn(() => new URLSearchParams()),
  usePathname: jest.fn(() => '/'),
}));

// Default mock state
export const defaultMockState = {
  isRecording: false,
  isProcessing: false,
  audioUrl: null,
  transcription: '',
  memories: [],
  error: null,
  setIsRecording: jest.fn(),
  setIsProcessing: jest.fn(),
  setAudioUrl: jest.fn(),
  setTranscription: jest.fn(),
  setMemories: jest.fn(),
  setError: jest.fn(),
};

// Custom renderer that includes providers
export const renderWithProviders = (
  ui: ReactElement,
  initialState = {},
  options?: Omit<RenderOptions, 'wrapper'>
) => {
  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    return (
      <GlobalStateProvider initialState={initialState}>
        <ModalProvider>
          <HeaderProvider>
            {children}
          </HeaderProvider>
        </ModalProvider>
      </GlobalStateProvider>
    );
  };

  return render(ui, { wrapper: Wrapper, ...options });
};

// Re-export everything
export * from '@testing-library/react'; 