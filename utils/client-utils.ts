/**
 * Client-side utility functions
 * Safely handles browser-only features for React 18 compatibility
 */

/**
 * Safely check if code is running in browser environment
 */
export const isBrowser = (): boolean => {
  return typeof window !== 'undefined';
};

/**
 * Safe reference to window object
 * Will be undefined on server, proper window object in browser
 */
export const safeWindow = isBrowser() ? window : undefined;

/**
 * Safe reference to document object
 */
export const safeDocument = isBrowser() ? document : undefined;

/**
 * Safe reference to navigator object
 */
export const safeNavigator = isBrowser() ? navigator : undefined;

/**
 * Safely get local storage
 */
export const getLocalStorage = <T>(key: string, defaultValue: T): T => {
  if (!isBrowser()) return defaultValue;
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (error) {
    console.error('Error accessing localStorage:', error);
    return defaultValue;
  }
};

/**
 * Safely set local storage
 */
export const setLocalStorage = <T>(key: string, value: T): boolean => {
  if (!isBrowser()) return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error('Error setting localStorage:', error);
    return false;
  }
};

/**
 * Safe wrapper for MediaRecorder
 */
export const getSafeMediaRecorder = (): typeof MediaRecorder | null => {
  return isBrowser() ? window.MediaRecorder : null;
};

/**
 * Safe wrapper for getUserMedia
 */
export const getSafeUserMedia = async (constraints: MediaStreamConstraints): Promise<MediaStream | null> => {
  if (!isBrowser() || !navigator.mediaDevices?.getUserMedia) return null;
  try {
    return await navigator.mediaDevices.getUserMedia(constraints);
  } catch (error) {
    console.error('Error accessing media devices:', error);
    return null;
  }
};

export default {
  isBrowser,
  safeWindow,
  safeDocument,
  safeNavigator,
  getLocalStorage,
  setLocalStorage,
  getSafeMediaRecorder,
  getSafeUserMedia
}; 