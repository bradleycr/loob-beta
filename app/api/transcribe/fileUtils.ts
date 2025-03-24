/**
 * File utility functions for the transcription API
 */

/**
 * Maps MIME types to file extensions for audio files
 * Optimized for Whisper API compatibility
 */
export function getFileExtension(mimeType: string): string {
  // Comprehensive mime type mapping with Whisper-compatible extensions
  const mimeToExt: { [key: string]: string } = {
    // Standard audio formats
    'audio/webm': 'webm',
    'audio/mp4': 'm4a',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
    'audio/x-m4a': 'm4a',
    'audio/aac': 'aac',
    'audio/ogg': 'ogg',
    
    // Mobile-specific formats
    'audio/webm;codecs=opus': 'webm',
    'audio/ogg;codecs=opus': 'ogg',
    
    // iOS-specific formats
    'video/mp4': 'm4a',        // iOS sometimes sends this for audio
    'audio/mp4a-latm': 'm4a',  // Another iOS format
    'audio/x-wav': 'wav',
    'audio/m4a': 'm4a',        // Explicit m4a format
    'audio/mp3': 'mp3',        // Explicit mp3 format
    'audio/x-aac': 'aac',      // Alternative AAC format
    
    // Android-specific formats
    'audio/3gpp': '3gpp',      // Old Android format
    'audio/amr': 'amr',        // Another Android format
    'audio/amr-wb': 'amr',     // Wideband AMR
    
    // Empty type fallbacks
    '': 'm4a',                 // For cases when iOS doesn't provide a MIME type
    'application/octet-stream': 'webm' // Generic binary data
  };

  // Default to m4a for unknown types on iOS, webm otherwise
  const ext = mimeToExt[mimeType];
  const isIOS = mimeType.includes('mp4') || mimeType.includes('m4a') || mimeType.includes('aac');
  
  if (!ext) {
    console.log(`⚠️ Unknown MIME type: ${mimeType}, attempting to infer format`);
    
    // If it contains format hints in the string, use them for extension
    if (mimeType.includes('mp4') || mimeType.includes('m4a')) return 'm4a';
    if (mimeType.includes('mp3') || mimeType.includes('mpeg')) return 'mp3';
    if (mimeType.includes('wav')) return 'wav';
    if (mimeType.includes('aac')) return 'aac';
    if (mimeType.includes('ogg')) return 'ogg';
    if (mimeType.includes('webm')) return 'webm';
    
    // Default to webm for most devices, m4a for iOS-like signatures
    return isIOS ? 'm4a' : 'webm';
  }
  
  return ext;
} 