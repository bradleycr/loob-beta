/**
 * Browser API polyfills for server-side rendering
 * This file provides mock implementations for browser-only APIs when running on the server
 */

// Only apply polyfills on the server
if (typeof window === 'undefined') {
  // Create mock global objects if they don't exist
  
  // Mock self
  if (typeof global.self === 'undefined') {
    (global as any).self = global;
  }
  
  // Mock window
  if (typeof global.window === 'undefined') {
    (global as any).window = global;
  }
  
  // Mock document with minimal implementation
  if (typeof global.document === 'undefined') {
    (global as any).document = {
      createElement: () => ({}),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
      // Add more document methods as needed
    };
  }
  
  // Mock navigator with minimal implementation
  if (typeof global.navigator === 'undefined') {
    (global as any).navigator = {
      userAgent: 'node',
      language: 'en-US',
      // Add more navigator properties as needed
    };
  }
  
  // Add any additional browser APIs that might be needed
  console.log('Server-side polyfills applied');
}

export {}; 