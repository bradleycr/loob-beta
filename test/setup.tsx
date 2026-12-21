import '@testing-library/jest-dom';
import { render, RenderOptions } from '@testing-library/react';
import { GlobalStateProvider } from '../components/GlobalStateContext';
import { ModalProvider } from '../components/ModalContext';
import { HeaderProvider } from '../components/HeaderContext';
import 'openai/shims/node';
import 'groq-sdk/shims/node';
import React, { ReactElement } from 'react';
import { act } from 'react-dom/test-utils';

// Set up global Jest timeout for all tests
jest.setTimeout(10000);

// Polyfill for setImmediate in browser environment
if (typeof setImmediate === 'undefined') {
  global.setImmediate = ((callback: (...args: any[]) => void, ...args: any[]) =>
    setTimeout(callback, 0, ...args)) as unknown as typeof setImmediate;
}

// Clean up after each test
afterEach(() => {
  // Clear all mocks
  jest.clearAllMocks();
  
  // Clean up any pending timers
  jest.useRealTimers();
  
  // Clean up any pending promises
  return new Promise(resolve => setTimeout(resolve, 0));
});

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

// Mock Response for Next.js
global.Response = class Response {
  status: number;
  statusText: string;
  headers: Headers;
  body: any;
  
  constructor(body?: any, options?: any) {
    this.status = options?.status || 200;
    this.statusText = options?.statusText || '';
    this.headers = new Headers(options?.headers);
    this.body = body;
  }
  
  json() {
    return Promise.resolve(typeof this.body === 'string' ? JSON.parse(this.body) : this.body);
  }
  
  text() {
    return Promise.resolve(this.body);
  }
  
  clone() {
    return new Response(this.body, {
      status: this.status,
      statusText: this.statusText,
      headers: this.headers
    });
  }
} as any;

// Mock Headers for Response
global.Headers = class Headers {
  private headers: Record<string, string> = {};
  
  constructor(init?: Record<string, string> | Headers) {
    if (init) {
      if (init instanceof Headers) {
        // Copy headers
        Object.keys(init).forEach(key => {
          this.headers[key] = init[key];
        });
      } else {
        // Copy from object
        Object.keys(init).forEach(key => {
          this.headers[key] = init[key];
        });
      }
    }
  }
  
  append(name: string, value: string) {
    this.headers[name] = value;
  }
  
  delete(name: string) {
    delete this.headers[name];
  }
  
  get(name: string) {
    return this.headers[name] || null;
  }
  
  has(name: string) {
    return name in this.headers;
  }
  
  set(name: string, value: string) {
    this.headers[name] = value;
  }
} as any;

// Mock NextResponse
jest.mock('next/server', () => {
  return {
    NextResponse: {
      json: jest.fn((body, options) => {
        return new Response(JSON.stringify(body), options);
      }),
      redirect: jest.fn((url) => {
        return new Response(null, {
          status: 302,
          headers: { Location: url }
        });
      }),
      next: jest.fn(() => {
        return new Response(null);
      }),
      rewrite: jest.fn((url) => {
        return new Response(null, {
          headers: { 'x-middleware-rewrite': url }
        });
      })
    }
  };
});

// Mock WebSocket for groq-sdk
global.WebSocket = jest.fn(() => ({
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  send: jest.fn(),
  close: jest.fn()
})) as any;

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
    // Individual tests often mock a context module with only the hook it uses.
    // In that case the provider export is undefined; skip just that provider
    // instead of crashing with "Element type is invalid".
    let content: React.ReactNode = children;
    if (HeaderProvider) {
      content = <HeaderProvider>{content}</HeaderProvider>;
    }
    if (ModalProvider) {
      content = <ModalProvider>{content}</ModalProvider>;
    }
    if (GlobalStateProvider) {
      content = <GlobalStateProvider initialState={initialState}>{content}</GlobalStateProvider>;
    }
    return <>{content}</>;
  };

  return render(ui, { wrapper: Wrapper, ...options });
};

// Add a new async version that wraps with act
export const renderWithProvidersAsync = async (
  ui: ReactElement,
  initialState = {},
  options?: Omit<RenderOptions, 'wrapper'>
) => {
  let result;
  await act(async () => {
    result = renderWithProviders(ui, initialState, options);
  });
  
  return result!;
};

// Re-export everything
export * from '@testing-library/react';

// Helper function to wait for state updates to complete
export const waitForStateUpdates = async (timeout = 100): Promise<void> => {
  return new Promise((resolve) => {
    setTimeout(resolve, timeout);
  });
};

// Helper function to test components with async state updates
export const testComponentWithStateUpdates = async (
  renderFn: () => void,
  assertions: () => void,
  timeout = 100
): Promise<void> => {
  await act(async () => {
    renderFn();
    await waitForStateUpdates(timeout);
  });
  
  assertions();
};

// Mock canvas API
class CanvasRenderingContext2DMock {
  canvas: HTMLCanvasElement;
  fillStyle: any = '#000000';
  strokeStyle: any = '#000000';
  lineWidth: number = 1;
  globalAlpha: number = 1;
  font: string = '10px sans-serif';
  textAlign: string = 'start';
  textBaseline: string = 'alphabetic';
  shadowBlur: number = 0;
  shadowColor: string = 'transparent';
  lineCap: string = 'butt';
  lineJoin: string = 'miter';
  
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }
  
  clearRect = jest.fn();
  fillRect = jest.fn();
  fillText = jest.fn();
  beginPath = jest.fn();
  closePath = jest.fn();
  moveTo = jest.fn();
  lineTo = jest.fn();
  quadraticCurveTo = jest.fn();
  bezierCurveTo = jest.fn();
  arc = jest.fn();
  arcTo = jest.fn();
  ellipse = jest.fn();
  rect = jest.fn();
  fill = jest.fn();
  stroke = jest.fn();
  clip = jest.fn();
  setLineDash = jest.fn();
  getLineDash = jest.fn(() => []);
  createLinearGradient = jest.fn(() => ({ addColorStop: jest.fn() }));
  createRadialGradient = jest.fn(() => ({ addColorStop: jest.fn() }));
  createPattern = jest.fn(() => null);
  getImageData = jest.fn(() => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }));
  putImageData = jest.fn();
  setTransform = jest.fn();
  resetTransform = jest.fn();
  transform = jest.fn();
  strokeRect = jest.fn();
  strokeText = jest.fn();
  measureText = jest.fn().mockReturnValue({ width: 100 });
  save = jest.fn();
  restore = jest.fn();
  translate = jest.fn();
  rotate = jest.fn();
  scale = jest.fn();
  drawImage = jest.fn();
}

// Mock HTMLCanvasElement.prototype.getContext
HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, contextType: string) {
  if (contextType === '2d') {
    return new CanvasRenderingContext2DMock(this) as unknown as CanvasRenderingContext2D;
  }
  return null;
} as typeof HTMLCanvasElement.prototype.getContext;

// Mock webcam API
class MediaStreamMock {
  getTracks = jest.fn().mockReturnValue([{ stop: jest.fn(), kind: 'video' }]);
  getVideoTracks = jest.fn().mockReturnValue([{ stop: jest.fn() }]);
  getAudioTracks = jest.fn().mockReturnValue([{ stop: jest.fn() }]);
  addTrack = jest.fn();
  removeTrack = jest.fn();
  addEventListener = jest.fn();
  removeEventListener = jest.fn();
}

// Mock navigator.mediaDevices
Object.defineProperty(global.navigator, 'mediaDevices', {
  value: {
    getUserMedia: jest.fn().mockResolvedValue(new MediaStreamMock()),
    enumerateDevices: jest.fn().mockResolvedValue([
      { kind: 'videoinput', deviceId: 'mock-camera-id' }
    ])
  },
  writable: true,
  configurable: true
});

// Mock window.alert
window.alert = jest.fn();

// Mock Astra client - use the correct path
jest.mock('../lib/astradb', () => {
  // Create mock data for tests
  const mockEntries = [
    {
      _id: 'entry-1',
      loobricateId: 'loobricate-1',
      title: 'Test Entry 1',
      description: 'Test Description 1',
      offeringType: 'talent',
      photoUrls: ['https://test-url.com/image1.jpg'],
      tags: ['test', 'talent'],
      userId: 'user-1',
      dataType: 'userEntry',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      _id: 'entry-2',
      loobricateId: 'loobricate-1',
      title: 'Test Entry 2',
      description: 'Test Description 2',
      offeringType: 'venue',
      photoUrls: ['https://test-url.com/image2.jpg'],
      tags: ['test', 'venue'],
      userId: 'user-2',
      dataType: 'userEntry',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  // Create mock collection functions
  const mockCollection = {
    find: jest.fn().mockImplementation((filter = {}) => {
      // Filter the mock entries based on the filter object
      let filteredEntries = [...mockEntries];
      
      if (filter.offeringType) {
        filteredEntries = filteredEntries.filter(entry => entry.offeringType === filter.offeringType);
      }
      
      if (filter.createdBy) {
        filteredEntries = filteredEntries.filter(entry => entry.userId === filter.createdBy);
      }
      
      if (filter.loobricateId) {
        filteredEntries = filteredEntries.filter(entry => (entry as { loobricateId?: string }).loobricateId === filter.loobricateId);
      }
      
      return Promise.resolve({ data: filteredEntries });
    }),
    findOne: jest.fn().mockResolvedValue(null),
    insertOne: jest.fn().mockImplementation((data) => {
      return Promise.resolve({ insertedId: 'new-entry-id' });
    }),
    updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    deleteOne: jest.fn().mockResolvedValue({ deletedCount: 1 }),
    aggregate: jest.fn().mockResolvedValue({ data: [] })
  };
  
  // Create the mock AstraDB client
  const mockAstraDb = {
    collection: jest.fn().mockReturnValue(mockCollection)
  };
  
  return {
    astraDb: mockAstraDb,
    getCollection: jest.fn().mockImplementation((collectionName) => {
      return Promise.resolve(mockCollection);
    }),
    initializeCollection: jest.fn().mockResolvedValue(undefined)
  };
}); 