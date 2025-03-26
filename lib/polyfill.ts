/**
 * Browser API polyfills for server-side rendering
 * This file provides mock implementations for browser-only APIs when running on the server
 */

// Make sure the global object is defined
const globalObj = typeof globalThis !== 'undefined' ? globalThis : 
                 typeof global !== 'undefined' ? global : 
                 typeof window !== 'undefined' ? window : 
                 typeof self !== 'undefined' ? self : ({} as any);

// Only apply polyfills on the server (or during build)
if (typeof window === 'undefined') {
  try {
    // Mock self (critical for many libraries)
    if (typeof globalObj.self === 'undefined') {
      (globalObj as any).self = globalObj;
    }
    
    // Mock window
    if (typeof globalObj.window === 'undefined') {
      (globalObj as any).window = globalObj;
    }
    
    // Mock document with minimal implementation
    if (typeof globalObj.document === 'undefined') {
      (globalObj as any).document = {
        createElement: () => ({}),
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener: () => {},
        removeEventListener: () => {},
        // Add more document methods as needed
      };
    }
    
    // Mock navigator with minimal implementation
    if (typeof globalObj.navigator === 'undefined') {
      (globalObj as any).navigator = {
        userAgent: 'node',
        language: 'en-US',
        // Add more navigator properties as needed
      };
    }
    
    // Mock location if needed
    if (typeof globalObj.location === 'undefined') {
      (globalObj as any).location = { 
        href: 'http://localhost:3000',
        origin: 'http://localhost:3000',
        protocol: 'http:',
        host: 'localhost:3000'
      };
    }
    
    // Patch process.browser for older libraries
    if (typeof globalObj.process !== 'undefined' && globalObj.process && typeof (globalObj.process as any).browser === 'undefined') {
      (globalObj.process as any).browser = false;
    }
    
    console.log('Server-side polyfills applied successfully');
  } catch (error) {
    console.error('Error applying polyfills:', error);
  }
}

export {}; 