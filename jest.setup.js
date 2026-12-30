// Polyfill web Fetch/Stream APIs that jsdom does not provide.
// Route handlers import `next/server` at module load time, which needs Request/Response globals.
const { TextEncoder: NodeTextEncoder, TextDecoder: NodeTextDecoder } = require('node:util');
const nodeStreamWeb = require('node:stream/web');
if (typeof global.TextEncoder === 'undefined') global.TextEncoder = NodeTextEncoder;
if (typeof global.TextDecoder === 'undefined') global.TextDecoder = NodeTextDecoder;
for (const key of ['ReadableStream', 'WritableStream', 'TransformStream', 'TextEncoderStream', 'TextDecoderStream']) {
  if (typeof global[key] === 'undefined') global[key] = nodeStreamWeb[key];
}
if (typeof global.structuredClone === 'undefined') {
  global.structuredClone = (value) => JSON.parse(JSON.stringify(value));
}
if (typeof global.atob === 'undefined' && typeof Buffer !== 'undefined') {
  global.atob = (b64) => Buffer.from(b64, 'base64').toString('binary');
  global.btoa = (bin) => Buffer.from(bin, 'binary').toString('base64');
}
const edgeRuntime = require('next/dist/compiled/@edge-runtime/ponyfill');
const webGlobals = [
  'fetch', 'Request', 'Response', 'Headers',
  'ReadableStream', 'WritableStream', 'TransformStream',
  'TextEncoder', 'TextDecoder', 'TextEncoderStream', 'TextDecoderStream',
];
for (const key of webGlobals) {
  if (typeof global[key] === 'undefined' && typeof edgeRuntime[key] !== 'undefined') {
    global[key] = edgeRuntime[key];
  }
}

// Provide test-safe Supabase configuration for modules that validate env vars at import time.
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
}
if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-supabase-anon-key';
}

// Browser-only setup: suites marked @jest-environment node skip this block.
if (typeof window !== 'undefined') {
  // Add custom jest matchers from jest-dom
  require('@testing-library/jest-dom');

  // Mock window.matchMedia
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation(query => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(), // deprecated
      removeListener: jest.fn(), // deprecated
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });

  // Mock IntersectionObserver
  const mockIntersectionObserver = jest.fn();
  mockIntersectionObserver.mockReturnValue({
    observe: () => null,
    unobserve: () => null,
    disconnect: () => null
  });
  window.IntersectionObserver = mockIntersectionObserver;

  // Mock ResizeObserver
  window.ResizeObserver = jest.fn().mockImplementation(() => ({
    observe: jest.fn(),
    unobserve: jest.fn(),
    disconnect: jest.fn(),
  }));

  // Mock window.scrollTo
  window.scrollTo = jest.fn();
}

// Suppress console errors/warnings in tests
const originalError = console.error;
const originalWarn = console.warn;

beforeAll(() => {
  console.error = (...args) => {
    if (
      typeof args[0] === 'string' &&
      args[0].includes('Warning: ReactDOM.render is no longer supported')
    ) {
      return;
    }
    originalError.call(console, ...args);
  };
  
  console.warn = (...args) => {
    if (
      typeof args[0] === 'string' &&
      (args[0].includes('componentWillReceiveProps') ||
       args[0].includes('componentWillMount'))
    ) {
      return;
    }
    originalWarn.call(console, ...args);
  };
});

afterAll(() => {
  console.error = originalError;
  console.warn = originalWarn;
});