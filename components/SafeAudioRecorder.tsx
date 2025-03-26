'use client';

import React from 'react';
import { AudioRecorder } from './AudioRecorder';
import { isBrowser } from '../utils/client-utils';

type AudioRecorderProps = React.ComponentProps<typeof AudioRecorder>;

/**
 * SafeAudioRecorder component
 * 
 * A wrapper for AudioRecorder that ensures it only runs in the browser
 * Compatible with both React 18 and 19
 */
export const SafeAudioRecorder: React.FC<Omit<AudioRecorderProps, 'mediaRecorder'>> = (props) => {
  const [isClient, setIsClient] = React.useState(false);

  // Use effect to safely determine client-side on mount
  React.useEffect(() => {
    setIsClient(true);
  }, []);

  // Skip rendering on server or during hydration
  if (!isClient) {
    return null;
  }

  // Pass the MediaRecorder constructor from window
  return <AudioRecorder {...props} mediaRecorder={window.MediaRecorder} />;
};

export default SafeAudioRecorder; 