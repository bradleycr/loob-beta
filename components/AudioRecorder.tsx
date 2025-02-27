import React, { useState, useRef, useEffect } from "react";
import styles from "./AudioRecorder.module.css";
import { checkPermission, requestMicrophonePermission, getPermissionInstructions } from '../utils/permissions';
import { useGlobalState } from './GlobalStateContext';

interface AudioRecorderProps {
  onRecordingComplete: (audioBlob: Blob) => void;
  onError?: (error: string) => void;
  className?: string;
  startRecording?: () => void;
  stopRecording?: () => void;
  onCancel?: () => void;
  autoStart?: boolean;
}

// Add WebKit AudioContext type
declare global {
  interface Window {
    webkitAudioContext: typeof AudioContext;
  }
}

// Constants for audio chunking
const CHUNK_DURATION = 30000; // 30 seconds per chunk
const MAX_RECORDING_DURATION = 300000; // 5 minutes
const CHUNK_INTERVAL = 1000; // Get data every second
const CHUNK_SIZE = 1024 * 16; // 16KB chunks for better memory management

/**
 * AudioRecorder Component
 * A mobile-friendly audio recording component with visual feedback
 * and comprehensive error handling for various device scenarios.
 */
export const AudioRecorder: React.FC<AudioRecorderProps> = ({
  onRecordingComplete,
  onError,
  className = "",
  startRecording: onStartRecording,
  stopRecording: onStopRecording,
  onCancel,
  autoStart = false,
}) => {
  const { isRecording, setIsRecording } = useGlobalState();
  const [error, setError] = useState<string | null>(null);
  const [browserSupport, setBrowserSupport] = useState({
    hasMediaRecorder: false,
    hasAudioSupport: false,
    supportedMimeTypes: [] as string[]
  });
  const [waveformBars, setWaveformBars] = useState<Array<number>>([]);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [recordingDuration, setRecordingDuration] = useState<number>(0);
  const [recordingFormat, setRecordingFormat] = useState<string>('');
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingStartTimeRef = useRef<number | null>(null);
  const recordingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const currentChunkStartTime = useRef<number>(0);
  const chunkIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const [permissionState, setPermissionState] = useState<PermissionState>('prompt');

  const animationFrameRef = useRef<number | null>(null);

  const isMobile = () => {
    return /iPhone|iPad|iPod|Android|Mobile|webOS/i.test(navigator.userAgent);
  };

  /**
   * Function to format duration as MM:SS
   */
  const formatDuration = (ms: number) => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  /**
   * Safely cleans up all audio resources and resets state
   * Called during component unmount and after recording stops
   */
  const cleanupRecording = () => {
    try {
      // Clear all intervals
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }

      if (chunkIntervalRef.current) {
        clearInterval(chunkIntervalRef.current);
        chunkIntervalRef.current = null;
      }

      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }

      // Stop and cleanup MediaRecorder
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch (e) {
          console.debug('MediaRecorder was already stopped');
        }
      }
      mediaRecorderRef.current = null;

      // Stop all tracks and release stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => {
          try {
            track.stop();
            track.enabled = false;
          } catch (e) {
            console.debug('Track was already stopped');
          }
        });
        streamRef.current = null;
      }

      // Disconnect and cleanup analyzer
      if (analyserRef.current) {
        try {
          analyserRef.current.disconnect();
        } catch (e) {
          console.debug('Analyser was already disconnected');
        }
        analyserRef.current = null;
      }

      // Reset all state
      setIsRecording(false);
      setWaveformBars([]);
      setRecordingDuration(0);
      recordingStartTimeRef.current = null;
      currentChunkStartTime.current = 0;
      chunksRef.current = [];
      setStatusMessage('');
      setError(null);
    } catch (e) {
      console.error('Error during cleanup:', e);
      // Force reset of critical states even if cleanup fails
      setIsRecording(false);
      mediaRecorderRef.current = null;
      streamRef.current = null;
    }
  };

  /**
   * Sets up audio analysis for visualization
   * Includes automatic cleanup of audio context resources
   */
  const analyzeAudio = (audioContext: AudioContext, stream: MediaStream) => {
    try {
      const analyser = audioContext.createAnalyser();
      const microphone = audioContext.createMediaStreamSource(stream);
      
      // Enhanced settings for more responsive visualization
      analyser.fftSize = 256;
      analyser.minDecibels = -90;
      analyser.maxDecibels = -10;
      analyser.smoothingTimeConstant = 0.65; // Adjusted for better responsiveness

      microphone.connect(analyser);
      analyserRef.current = analyser;

      const updateWaveform = () => {
        if (!analyserRef.current) return;

        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);

        const bars: number[] = [];
        const barCount = Math.min(64, Math.max(32, Math.floor(window.innerWidth / 12)));
        const segmentLength = Math.floor(dataArray.length / barCount);

        for (let i = 0; i < barCount; i++) {
          let sum = 0;
          let count = 0;
          
          const startIdx = Math.floor(i * segmentLength);
          const endIdx = Math.min(startIdx + segmentLength, dataArray.length);
          
          for (let j = startIdx; j < endIdx; j++) {
            // Enhanced frequency weighting for better visualization
            const weight = j < dataArray.length / 4 ? 2.0 : // Bass boost
                         j < dataArray.length / 2 ? 1.5 : // Mid boost
                         0.8; // High frequencies
            sum += dataArray[j] * weight;
            count++;
          }

          // Improved normalization and scaling
          const normalizedValue = Math.pow((sum / count) / 255, 0.8) * 100;
          const smoothedValue = Math.max(15, Math.min(98, normalizedValue * 1.2));
          bars.push(smoothedValue);
        }

        setWaveformBars(bars);
        animationFrameRef.current = requestAnimationFrame(updateWaveform);
      };

      updateWaveform();

      return () => {
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
        try {
          analyser.disconnect();
          microphone.disconnect();
        } catch (e) {
          console.warn('Error disconnecting audio nodes:', e);
        }
      };
    } catch (e) {
      console.error('Error setting up audio analysis:', e);
      throw e;
    }
  };

  const getSupportedMimeType = (): string | null => {
    // Special case for iOS - prefer mp4/aac
    if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
      if (MediaRecorder.isTypeSupported('audio/mp4')) {
        return 'audio/mp4';
      }
      if (MediaRecorder.isTypeSupported('audio/aac')) {
        return 'audio/aac';
      }
      // Fallback to m4a which is common on iOS
      if (MediaRecorder.isTypeSupported('audio/x-m4a')) {
        return 'audio/x-m4a';
      }
    }

    // For other mobile devices
    if (isMobile()) {
      const mobileMimeTypes = [
        'audio/mp4',
        'audio/aac',
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/wav'
      ];
      return mobileMimeTypes.find(type => MediaRecorder.isTypeSupported(type)) || null;
    }

    // Desktop formats
    const desktopMimeTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/wav'
    ];
    return desktopMimeTypes.find(type => MediaRecorder.isTypeSupported(type)) || null;
  };

  useEffect(() => {
    const checkBrowserSupport = async () => {
      const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
      const hasAudioSupport = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
      const supportedMimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/wav']
        .filter(type => hasMediaRecorder && MediaRecorder.isTypeSupported(type));

      setBrowserSupport({
        hasMediaRecorder,
        hasAudioSupport,
        supportedMimeTypes
      });

      if (navigator.permissions && navigator.permissions.query) {
        try {
          const result = await navigator.permissions.query({ name: 'microphone' as PermissionName });
          setPermissionState(result.state);
          
          result.addEventListener('change', () => {
            setPermissionState(result.state);
          });
        } catch (e) {
          console.debug('Permission query not supported');
        }
      }
    };

    checkBrowserSupport();
  }, []);

  // Add this useEffect to check permissions on mount and when component becomes visible
  useEffect(() => {
    const checkMicPermission = async () => {
      const state = await checkPermission('microphone');
      setPermissionState(state);
      
      // If permission is denied, set error with instructions
      if (state === 'denied') {
        setError(getPermissionInstructions('microphone'));
      }
    };

    checkMicPermission();

    // Check permission when tab becomes visible
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        checkMicPermission();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Add device detection helper
  const getDeviceInfo = () => {
    const ua = navigator.userAgent;
    const iOS = /iPad|iPhone|iPod/.test(ua);
    const android = /Android/.test(ua);
    const mobile = /Mobile|webOS/.test(ua);
    const safari = /Safari/.test(ua) && !/Chrome/.test(ua);
    const chrome = /Chrome/.test(ua);

    return {
      iOS,
      android,
      mobile,
      safari,
      chrome,
      userAgent: ua
    };
  };

  /**
   * Initiates audio recording with error handling for various scenarios
   * Handles mobile-specific permission requests and browser compatibility
   */
  const handleStartRecording = async () => {
    try {
      await initializeRecording();
      onStartRecording?.();
      setIsRecording(true);
      setError(null);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to start recording";
      setError(errorMessage);
      onError?.(errorMessage);
    }
  };

  const handleStopRecording = async () => {
    try {
      const audioBlob = await finalizeRecording();
      onStopRecording?.();
      setIsRecording(false);
      if (audioBlob) {
        onRecordingComplete(audioBlob);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to stop recording";
      setError(errorMessage);
      onError?.(errorMessage);
    }
  };

  /**
   * Helper function to provide user-friendly error messages
   */
  const getErrorMessage = (error: any): string => {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return isIOS 
        ? 'Microphone access denied. On iOS, go to Settings > Safari > Microphone and enable access.'
        : 'Microphone permission was denied. Please allow microphone access to record audio.';
    } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return 'No microphone was found on your device.';
    } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return isIOS
        ? 'Cannot access microphone. Please close other apps that might be using it.'
        : 'Your microphone is busy or not accessible.';
    } else if (error.name === 'SecurityError') {
      return isIOS
        ? 'Recording requires a secure connection (HTTPS) and microphone permissions.'
        : 'Recording audio is not allowed in this context. Please ensure you\'re using HTTPS.';
    } else if (error.name === 'AbortError') {
      return 'Recording was interrupted. Please try again.';
    }
    return error.message || 'An unexpected error occurred while accessing the microphone.';
  };

  // Replace the useEffect for waveform visualization with this updated version
  useEffect(() => {
    if (isRecording && analyserRef.current) {
      const updateWaveform = () => {
        const analyser = analyserRef.current;
        if (!analyser) return;

        // Use consistent settings with the main analyzer
        analyser.fftSize = 256;
        analyser.minDecibels = -90;
        analyser.maxDecibels = -10;
        analyser.smoothingTimeConstant = 0.65;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        // Use getByteFrequencyData consistently
        analyser.getByteFrequencyData(dataArray);

        const bars: number[] = [];
        const barCount = Math.min(64, Math.max(32, Math.floor(window.innerWidth / 12))); // Responsive bar count
        const segmentLength = Math.floor(dataArray.length / barCount);

        for (let i = 0; i < barCount; i++) {
          let sum = 0;
          let count = 0;
          
          const startIdx = Math.floor(i * segmentLength);
          const endIdx = Math.min(startIdx + segmentLength, dataArray.length);
          
          for (let j = startIdx; j < endIdx; j++) {
            // Use the same frequency weighting for consistent visualization
            const weight = j < dataArray.length / 4 ? 2.0 : 
                         j < dataArray.length / 2 ? 1.5 : 
                         0.8;
            sum += dataArray[j] * weight;
            count++;
          }

          // Use the same normalization for consistent visualization
          const normalizedValue = Math.pow((sum / count) / 255, 0.8) * 100;
          const smoothedValue = Math.max(15, Math.min(98, normalizedValue * 1.2));
          bars.push(smoothedValue);
        }

        setWaveformBars(bars);
        animationFrameRef.current = requestAnimationFrame(updateWaveform);
      };

      updateWaveform();
      return () => {
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
      };
    } else {
      setWaveformBars([]); // Clear waveform when not recording
    }
  }, [isRecording]);

  // Cleanup on component unmount
  useEffect(() => {
    return () => {
      cleanupRecording();
    };
  }, []);

  const initializeRecording = async () => {
    if (isRecording) {
      console.warn('Recording already in progress');
      return;
    }

    // Check browser support
    if (!browserSupport.hasMediaRecorder || !browserSupport.hasAudioSupport) {
      throw new Error('Your browser does not support audio recording');
    }

    // Request microphone permission
    const permissionState = await checkPermission('microphone');
    if (permissionState === 'denied') {
      throw new Error(getPermissionInstructions('microphone'));
    }

    // Get audio stream
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;

    // Create audio context and analyzer
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    analyzeAudio(audioContext, stream);

    // Set up MediaRecorder with supported format
    const mimeType = getSupportedMimeType();
    if (!mimeType) {
      throw new Error('No supported audio format found');
    }

    const recorder = new MediaRecorder(stream, { mimeType });
    mediaRecorderRef.current = recorder;
    setRecordingFormat(mimeType);

    // Set up recording handlers
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    // Start recording
    recorder.start();
    recordingStartTimeRef.current = Date.now();

    // Set up duration tracking
    recordingIntervalRef.current = setInterval(() => {
      if (recordingStartTimeRef.current) {
        const duration = Date.now() - recordingStartTimeRef.current;
        setRecordingDuration(duration);

        if (duration >= MAX_RECORDING_DURATION) {
          finalizeRecording();
        }
      }
    }, 1000);
  };

  const finalizeRecording = async (): Promise<Blob | null> => {
    if (!mediaRecorderRef.current || !isRecording) {
      return null;
    }

    return new Promise((resolve, reject) => {
      if (!mediaRecorderRef.current) {
        reject(new Error('No recording in progress'));
        return;
      }

      mediaRecorderRef.current.onstop = () => {
        const audioBlob = new Blob(chunksRef.current, { type: recordingFormat });
        cleanupRecording();
        resolve(audioBlob);
      };

      mediaRecorderRef.current.stop();
    });
  };

  return (
    <div className={`${styles.container} ${isRecording ? styles.recording : ''}`}>
      {/* Simplified error message */}
      {error && (
        <div className={styles.errorMessage} role="alert">
          {error.includes('permission') ? 'Microphone access needed' : 'Recording failed'}
        </div>
      )}

      {/* Simplified status message */}
      {statusMessage && (
        <div className={styles.statusContainer}>
          <div className={styles.statusMessage}>
            {statusMessage.includes('Recording...') ? 'Recording...' : statusMessage}
          </div>
        </div>
      )}

      <div className={styles.recordingContainer}>
        <div className={styles.waveformContainer}>
          <div className={styles.waveform}>
            {waveformBars.map((height, index) => (
              <div
                key={index}
                className={styles.waveformBar}
                style={{
                  height: `${height}%`,
                  opacity: Math.max(0.4, height / 100)
                }}
              />
            ))}
          </div>
        </div>
        <div className={styles.duration}>
          {formatDuration(recordingDuration)}
        </div>
      </div>

      <div className={styles.buttonsContainer}>
        {isRecording && (
          <button
            className={styles.cancelButton}
            onClick={handleStopRecording}
            aria-label="Cancel recording"
          >
            <CloseIcon />
          </button>
        )}
        <button
          className="confirmButton"
          aria-label={isRecording ? "Stop recording" : "Start recording"}
          onClick={isRecording ? handleStopRecording : handleStartRecording}
          disabled={!browserSupport.hasMediaRecorder || !browserSupport.hasAudioSupport || error !== null}
        >
          {isRecording ? (
            <StopIcon className="w-6 h-6" />
          ) : (
            <MicrophoneIcon className="w-6 h-6" />
          )}
        </button>
      </div>

      {!browserSupport.hasMediaRecorder && (
        <div className={styles.browserSupport}>
          Your browser doesn't support audio recording.
          Please try Chrome, Firefox, or Safari.
        </div>
      )}
    </div>
  );
};

const MicIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
  </svg>
);

const StopIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 6h12v12H6z" />
  </svg>
);

const CloseIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
  </svg>
);

const CheckIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
  </svg>
);

const MicrophoneIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
  </svg>
);
