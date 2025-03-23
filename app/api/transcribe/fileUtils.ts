/**
 * File utility functions for the transcription API
 */

/**
 * Maps MIME types to file extensions for audio files
 */
export function getFileExtension(mimeType: string): string {
  const mimeToExt: { [key: string]: string } = {
    'audio/webm': 'webm',
    'audio/mp4': 'm4a',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
    'audio/x-m4a': 'm4a',
    'audio/aac': 'aac',
    'audio/webm;codecs=opus': 'webm',
    'audio/ogg': 'ogg',
    'audio/ogg;codecs=opus': 'ogg',
    'video/mp4': 'm4a', // iOS sometimes sends this for audio
    'audio/mp4a-latm': 'm4a', // Another iOS format
    'audio/x-wav': 'wav',
    '': 'm4a' // For cases when iOS doesn't provide a MIME type
  };

  // Default to m4a for unknown types on iOS, webm otherwise
  const ext = mimeToExt[mimeType];
  if (!ext) {
    console.log(`⚠️ Unknown MIME type: ${mimeType}, attempting to infer format`);
    // If it contains "mp4" anywhere in the string, it's likely an mp4/m4a
    if (mimeType.includes('mp4')) return 'm4a';
    // Default to webm
    return 'webm';
  }
  return ext;
} 