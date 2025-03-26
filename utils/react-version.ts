import { version as reactVersion } from 'react';

/**
 * Utility functions to help with React version compatibility
 */

/**
 * Check if the app is running React 19 or newer
 */
export const isReact19OrNewer = (): boolean => {
  try {
    const majorVersion = parseInt(reactVersion.split('.')[0], 10);
    return majorVersion >= 19;
  } catch (e) {
    // If version can't be determined, assume it's not React 19
    return false;
  }
};

/**
 * Get the major React version number
 */
export const getReactMajorVersion = (): number => {
  try {
    return parseInt(reactVersion.split('.')[0], 10);
  } catch (e) {
    return 0;
  }
};

/**
 * Get the full React version string
 */
export const getReactVersion = (): string => {
  return reactVersion;
};

/**
 * Shim for React 19 features in earlier versions
 * Add compatibility layers as needed
 */
export const React19Compat = {
  // Add compatibility layers as needed
  // Example:
  // useActionState: React.useActionState || function() { /* fallback implementation */ },
};

export default {
  isReact19OrNewer,
  getReactMajorVersion,
  getReactVersion,
  React19Compat
}; 