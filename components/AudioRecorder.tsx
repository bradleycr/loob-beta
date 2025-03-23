import React, { useState, useRef, useEffect } from "react";
import styles from "./AudioRecorder.module.css";
import { checkPermission, requestMicrophonePermission, getPermissionInstructions } from '../utils/permissions';
import { useGlobalState } from './GlobalStateContext';
import debounce from 'lodash/debounce';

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

  const handleCancelRecording = () => {
    cleanupRecording();
    onCancel?.();
  };

  /**
   * Sets up audio analysis for visualization
   * Includes automatic cleanup of audio context resources
   */
  const analyzeAudio = (audioContext: AudioContext, stream: MediaStream) => {
    try {
      const analyser = audioContext.createAnalyser();
      const microphone = audioContext.createMediaStreamSource(stream);
      
      // Enhanced settings for better visualization
      analyser.fftSize = 128; // Reduced for smoother performance
      analyser.minDecibels = -85;
      analyser.maxDecibels = -10;
      analyser.smoothingTimeConstant = 0.75;

      microphone.connect(analyser);
      analyserRef.current = analyser;

      const updateWaveform = () => {
        if (!analyserRef.current || !isRecording) return;

        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);

        const bars: number[] = [];
        const barCount = 20; // Fixed number of bars for consistency
        const segmentLength = Math.floor(dataArray.length / barCount);

        for (let i = 0; i < barCount; i++) {
          let sum = 0;
          let count = 0;
          
          const startIdx = Math.floor(i * segmentLength);
          const endIdx = Math.min(startIdx + segmentLength, dataArray.length);
          
          for (let j = startIdx; j < endIdx; j++) {
            // Simplified frequency weighting focused on voice frequencies
            const frequency = (j / dataArray.length) * 24000;
            const weight = frequency < 300 ? 2.0 : // Focus on voice frequencies
                         frequency < 1000 ? 1.5 : 
                         frequency < 2000 ? 1.0 : 
                         0.5;
            sum += dataArray[j] * weight;
            count++;
          }

          // More responsive normalization
          const normalizedValue = Math.pow((sum / count) / 255, 0.6) * 100;
          // Ensure good visibility with reasonable range
          const smoothedValue = Math.max(10, Math.min(85, normalizedValue));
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

  // Update useEffect for waveform visualization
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

        // Debounce window resize event
        const debouncedResize = debounce(() => {
          const barCount = Math.min(64, Math.max(32, Math.floor(window.innerWidth / 12)));
          const segmentLength = Math.floor(dataArray.length / barCount);
          // ... update bar rendering ...
        }, 100);

        window.addEventListener('resize', debouncedResize);

        // Use requestAnimationFrame for efficient animation
        const animateWaveform = () => {
          // ... update waveform bars ...
          animationFrameRef.current = requestAnimationFrame(animateWaveform);
        };

        animateWaveform();

        return () => {
          window.removeEventListener('resize', debouncedResize);
          if (animationFrameRef.current !== null) {
            cancelAnimationFrame(animationFrameRef.current);
          }
        };
      };

      updateWaveform();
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

  // Instrument iOS-specific code paths with logging
  const initializeRecording = async () => {
    try {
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

      if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
        console.log('Initializing recording on iOS');
        console.log('Supported audio formats:', browserSupport.supportedMimeTypes);
        console.log('Selected audio format:', mimeType);
        // ... iOS-specific setup ...
      }

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      setRecordingFormat(mimeType);

      // Enhanced waveform analysis settings
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048; // Increased for better frequency resolution
      analyser.minDecibels = -90;
      analyser.maxDecibels = -10;
      analyser.smoothingTimeConstant = 0.85;

      const microphone = audioContext.createMediaStreamSource(stream);
      microphone.connect(analyser);
      analyserRef.current = analyser;

      const updateWaveform = () => {
        if (!analyserRef.current) return;

        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);

        const bars: number[] = [];
        const barCount = Math.min(128, Math.max(64, Math.floor(window.innerWidth / 8)));
        const segmentLength = Math.floor(dataArray.length / barCount);

        for (let i = 0; i < barCount; i++) {
          let sum = 0;
          let count = 0;
          
          const startIdx = Math.floor(i * segmentLength);
          const endIdx = Math.min(startIdx + segmentLength, dataArray.length);
          
          for (let j = startIdx; j < endIdx; j++) {
            // Enhanced frequency weighting for more natural visualization
            const frequency = (j / dataArray.length) * 24000; // Assuming 48kHz sample rate
            const weight = frequency < 60 ? 2.5 : // Sub-bass boost
                         frequency < 250 ? 2.0 : // Bass boost
                         frequency < 2000 ? 1.5 : // Mid boost
                         frequency < 6000 ? 1.2 : // High-mid
                         0.8; // High frequencies
            sum += dataArray[j] * weight;
            count++;
          }

          // Improved normalization with logarithmic scaling for better dynamics
          const normalizedValue = Math.pow((sum / count) / 255, 0.7) * 100;
          // Ensure minimum height for better visibility
          const smoothedValue = Math.max(15, Math.min(95, normalizedValue * 1.3));
          bars.push(smoothedValue);
        }

        setWaveformBars(bars);
        animationFrameRef.current = requestAnimationFrame(updateWaveform);
      };

      updateWaveform();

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
    } catch (error) {
      console.error('Error initializing recording:', error);
      // ... handle error ...
    }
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

  // Expand iOS error handling
  const handleIOSError = (error: Error) => {
    if (error.name === 'NotAllowedError') {
      setError('Microphone access denied. Please grant permission in iOS settings.');
    } else if (error.name === 'AbortError') {
      setError('Recording interrupted. Please try again.');
    } else {
      setError('An error occurred while recording on iOS. Please try again.');
    }
  };

  // Refactor promises to async/await
  const startRecording = async () => {
    try {
      await initializeRecording();
      // ... start recording ...
    } catch (error) {
      console.error('Error starting recording:', error);
      handleIOSError(error);
    }
  };

  return (
    <div className={`${styles.container} ${isRecording ? styles.recording : ''} ${className}`} data-testid="audio-recorder">
      {/* Simplified error message */}
      {error && (
        <div className={styles.errorMessage} role="alert">
          {error.includes('permission') ? 'Microphone access needed' : 'Recording failed'}
          {permissionState === 'denied' && (
            <div className="mt-1 text-xs text-red-700">
              {getPermissionInstructions('microphone')}
            </div>
          )}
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
        <div className={styles.waveformContainer} data-testid="waveform-container">
          <div className={styles.waveform}>
            {waveformBars.map((height, index) => (
              <div
                key={index}
                data-testid="waveform-bar"
                className={styles.waveformBar}
                style={{
                  transform: `scaleY(${height / 100})`,
                  opacity: Math.max(0.4, height / 100),
                  backgroundColor: `rgb(248, ${180 + (height/2)}, ${180 + (height/2)})` // Dynamic color based on amplitude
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
            onClick={handleCancelRecording}
            aria-label="Cancel recording"
          >
            <CloseIcon />
          </button>
        )}
        <button
          className={styles.confirmButton}
          aria-label={isRecording ? "Stop recording" : "Start recording"}
          onClick={isRecording ? handleStopRecording : startRecording}
          disabled={!browserSupport.hasMediaRecorder || !browserSupport.hasAudioSupport || error !== null}
        >
          {isRecording ? (
            <StopIcon className="w-5 h-5" />
          ) : (
            <MicIcon className="w-5 h-5" />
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
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    viewBox="0 0 24 24" 
    fill="currentColor" 
    className={className}
  >
    <path d="M12 15c1.93 0 3.5-1.57 3.5-3.5V5c0-1.93-1.57-3.5-3.5-3.5S8.5 3.07 8.5 5v6.5c0 1.93 1.57 3.5 3.5 3.5z"/>
    <path d="M20.5 12c0 4.42-3.58 8-8 8s-8-3.58-8-8h-2c0 5.52 4.48 10 10 10 2.76 0 5.26-1.12 7.07-2.93L21.9 20.4c.39.39 1.02.39 1.41 0 .39-.39.39-1.02 0-1.41l-2.33-2.33A9.94 9.94 0 0022.5 12h-2z"/>
  </svg>
);

const StopIcon = ({ className }: { className?: string }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    viewBox="0 0 24 24" 
    fill="currentColor" 
    className={className}
  >
    <path d="M6 6h12v12H6z"/>
  </svg>
);

const CloseIcon = ({ className }: { className?: string }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    viewBox="0 0 24 24" 
    fill="currentColor" 
    className={className}
  >
    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
  </svg>
);

const CheckIcon = ({ className }: { className?: string }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    viewBox="0 0 24 24" 
    fill="currentColor" 
    className={className}
  >
    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
  </svg>
);

const MicrophoneIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
  </svg>
);
