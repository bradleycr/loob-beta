'use client';

import React, { useState, useRef, useEffect } from "react";
import styles from "./AudioRecorder.module.css";
import { checkPermission, requestMicrophonePermission, getPermissionInstructions } from '../utils/permissions';
import { useGlobalState } from './GlobalStateContext';
import debounce from 'lodash/debounce';
import { isBrowser, getSafeMediaRecorder, getSafeUserMedia } from '../utils/client-utils';

interface AudioRecorderProps {
  onRecordingComplete: (audioBlob: Blob) => void;
  onError?: (error: string) => void;
  className?: string;
  startRecording?: () => void;
  stopRecording?: () => void;
  onCancel?: () => void;
  autoStart?: boolean;
  mediaRecorder?: typeof MediaRecorder; // Optional prop for injection
}

// Add WebKit AudioContext type safely
declare global {
  interface Window {
    webkitAudioContext: typeof AudioContext;
  }
}

// Constants for audio chunking and longer recordings
const CHUNK_DURATION = 60000; // 60 seconds per chunk - better for Whisper processing
const MAX_RECORDING_DURATION = 600000; // 10 minutes total recording 
const CHUNK_INTERVAL = 2000; // Get data every 2 seconds to reduce API calls
const CHUNK_SIZE = 1024 * 32; // 32KB chunks for better quality with manageable memory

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
  mediaRecorder: injectedMediaRecorder,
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

  const isMobileDevice = () => {
    if (!isBrowser()) return false;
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

      // Disconnect and cleanup analyzer - with extra safety check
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
          animationFrameRef.current = null;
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
    // Use injected MediaRecorder if provided, otherwise check if available in window
    const MediaRecorderClass = injectedMediaRecorder || (isBrowser() ? window.MediaRecorder : undefined);
    
    // First check if MediaRecorder is available
    if (typeof MediaRecorderClass === 'undefined') {
      console.warn('MediaRecorder not available in this browser');
      return null;
    }
    
    // Special case for iOS - prefer formats known to work on iOS with Whisper API
    if (isBrowser() && /iPad|iPhone|iPod/.test(navigator.userAgent)) {
      console.log('iOS device detected, prioritizing iOS-compatible formats for Whisper');
      
      // Try prioritized list of formats for iOS that work well with Whisper
      const iOSFormats = [
        'audio/mp4',
        'audio/m4a', // Add m4a explicitly
        'audio/x-m4a',
        'audio/aac',
        'video/mp4', // Sometimes iOS uses this for audio
        'audio/mpeg',
        'audio/mp3',
        'audio/wav'
      ];
      
      // Check each format in order
      for (const format of iOSFormats) {
        if (MediaRecorderClass.isTypeSupported(format)) {
          console.log(`Found supported iOS format for Whisper: ${format}`);
          return format;
        }
      }
      
      // Special fallback for iOS Safari which may not report format support correctly
      // audio/mp4 has the best compatibility with Whisper API for iOS
      console.log('No explicitly supported iOS format found, using audio/mp4 fallback for Whisper');
      return 'audio/mp4';
    }

    // For Android devices
    if (isBrowser() && /Android/.test(navigator.userAgent)) {
      console.log('Android device detected, prioritizing Android-compatible formats for Whisper');
      
      // Android prioritized formats - webm works best with Whisper
      const androidMimeTypes = [
        'audio/webm',
        'audio/webm;codecs=opus', // Good quality but check compatibility 
        'audio/ogg;codecs=opus',
        'audio/mp3',
        'audio/aac',
        'audio/wav'
      ];
      
      // Find first supported type
      for (const format of androidMimeTypes) {
        if (MediaRecorderClass.isTypeSupported(format)) {
          console.log(`Found supported Android format for Whisper: ${format}`);
          return format;
        }
      }
      
      // Fallback for Android
      console.log('No explicitly supported Android format found, using audio/webm fallback for Whisper');
      return 'audio/webm';
    }

    // For other mobile devices
    if (isMobileDevice()) {
      console.log('Other mobile device detected, prioritizing mobile-compatible formats for Whisper');
      
      // Mobile prioritized formats that work well with Whisper
      const mobileMimeTypes = [
        'audio/webm', // Best compatibility with Whisper for most mobile browsers
        'audio/webm;codecs=opus', 
        'audio/mp4',
        'audio/mp3',
        'audio/aac',
        'audio/ogg;codecs=opus',
        'audio/ogg',
        'audio/wav',
        'audio/mpeg'
      ];
      
      // Find first supported type
      for (const format of mobileMimeTypes) {
        if (MediaRecorderClass.isTypeSupported(format)) {
          console.log(`Found supported mobile format for Whisper: ${format}`);
          return format;
        }
      }
      
      // Fallback for generic mobile
      return 'audio/webm';
    }

    // Desktop formats (prioritize quality and Whisper compatibility)
    console.log('Desktop device detected, prioritizing quality formats for Whisper');
    const desktopMimeTypes = [
      'audio/webm', // Best overall for Whisper API
      'audio/webm;codecs=opus', 
      'audio/mp3',
      'audio/ogg;codecs=opus',
      'audio/mp4',
      'audio/wav',
      'audio/mpeg'
    ];
    
    // Find first supported desktop format
    for (const format of desktopMimeTypes) {
      if (MediaRecorderClass.isTypeSupported(format)) {
        console.log(`Found supported desktop format for Whisper: ${format}`);
        return format;
      }
    }

    // Ultimate fallback - accept whatever format the browser gives us
    console.warn('No explicitly supported format found, using audio/webm as default for Whisper');
    return 'audio/webm';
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

      // Request microphone permission with proper error handling
      try {
        const permissionState = await checkPermission('microphone');
        if (permissionState === 'denied') {
          throw new Error(getPermissionInstructions('microphone'));
        }

        if (permissionState === 'prompt') {
          // Explicitly request permission if needed
          await requestMicrophonePermission();
        }
      } catch (permError) {
        console.error('Permission error:', permError);
        throw new Error('Microphone access denied. Please allow access to use audio recording.');
      }

      // Get audio stream with optimized constraints for device
      const isIOS = isBrowser() && /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isMobile = isBrowser() && /Mobile|Android|webOS/.test(navigator.userAgent);
      
      // Configure audio constraints based on device type
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      };
      
      // iOS-specific optimizations
      if (isIOS) {
        console.log('Initializing recording with iOS optimizations');
        // iOS performs better with these specific settings
        audioConstraints.sampleRate = 44100;
        audioConstraints.channelCount = 1;
      } 
      // Mobile-specific optimizations
      else if (isMobile) {
        console.log('Initializing recording with mobile optimizations');
        // Lower quality is more reliable on mobile
        audioConstraints.sampleRate = 44100;
        audioConstraints.channelCount = 1;
      } 
      // Desktop optimizations
      else {
        console.log('Initializing recording with desktop optimizations');
        // Higher quality for desktop
        audioConstraints.sampleRate = 48000;
        audioConstraints.channelCount = 1;
      }
      
      console.log('Using audio constraints:', audioConstraints);
      
      // Get audio stream with optimized constraints
      let stream;
      try {
        // Use our safe wrapper instead of direct navigator.mediaDevices call
        stream = await getSafeUserMedia({
          audio: audioConstraints
        });
        
        if (!stream) {
          throw new Error('Could not initialize media stream');
        }
      } catch (streamError) {
        console.error('Stream error:', streamError);
        // Handle specific stream errors
        const error = streamError as DOMException;
        if (error.name === 'NotAllowedError') {
          throw new Error('Microphone permission was denied. Please allow access in your browser settings.');
        } else if (error.name === 'NotFoundError') {
          throw new Error('No microphone was found on your device.');
        } else if (error.name === 'NotReadableError') {
          throw new Error('Your microphone is being used by another application. Please close other apps and try again.');
        } else {
          throw new Error(`Could not access microphone: ${error.message}`);
        }
      }
      
      streamRef.current = stream;

      // Create audio context with safe disposal pattern
      let audioContext;
      try {
        const AudioContextClass = isBrowser() ? (window.AudioContext || window.webkitAudioContext) : null;
        if (!AudioContextClass) {
          throw new Error('AudioContext not supported in this environment');
        }
        audioContext = new AudioContextClass();
      } catch (ctxError) {
        console.error('Audio context error:', ctxError);
        throw new Error('Could not initialize audio processing. Your browser may not support this feature.');
      }

      try {
        analyzeAudio(audioContext, stream);
      } catch (analyzeError) {
        console.error('Audio analysis error:', analyzeError);
        // Continue with recording even if visualization fails
      }

      // Set up MediaRecorder with supported format
      const mimeType = getSupportedMimeType();
      if (!mimeType) {
        throw new Error('No supported audio format found');
      }

      // Log device and format information for debugging
      console.log('Recording setup:', {
        device: isIOS ? 'iOS' : isMobile ? 'Mobile' : 'Desktop',
        supportedFormats: browserSupport.supportedMimeTypes,
        selectedFormat: mimeType,
        sampleRate: audioConstraints.sampleRate,
        channelCount: audioConstraints.channelCount
      });

      // Configure recorder options based on device type
      let recorderOptions: MediaRecorderOptions = {
        mimeType,
        audioBitsPerSecond: isIOS || isMobile ? 128000 : 256000
      };
      
      // Use the injected MediaRecorder or get it from the window
      const MediaRecorderClass = injectedMediaRecorder || (isBrowser() ? window.MediaRecorder : undefined);
      if (!MediaRecorderClass) {
        throw new Error('MediaRecorder not available in this environment');
      }
      
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorderClass(stream, recorderOptions);
        console.log('MediaRecorder initialized with options:', recorderOptions);
      } catch (e) {
        console.warn('Failed to initialize with options, falling back to defaults', e);
        try {
          // Try without mimeType for maximum compatibility
          recorder = new MediaRecorderClass(stream, {
            audioBitsPerSecond: isIOS || isMobile ? 128000 : 256000
          });
          console.log('MediaRecorder initialized without mime type');
        } catch (fallbackError) {
          console.warn('Failed with audioBitsPerSecond only, using basic initialization', fallbackError);
          recorder = new MediaRecorderClass(stream);
          console.log('MediaRecorder initialized with default options');
        }
      }
      
      mediaRecorderRef.current = recorder;
      setRecordingFormat(mimeType);

      // Generate a unique session ID for this recording
      const sessionId = Date.now().toString();
      currentChunkStartTime.current = Date.now();
      chunksRef.current = [];
      
      // Enhanced waveform analysis settings
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      analyser.minDecibels = -90;
      analyser.maxDecibels = -10;
      analyser.smoothingTimeConstant = 0.85;

      const microphone = audioContext.createMediaStreamSource(stream);
      microphone.connect(analyser);
      analyserRef.current = analyser;

      // Setup waveform visualization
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
            const frequency = (j / dataArray.length) * 24000; 
            const weight = frequency < 60 ? 2.5 : 
                         frequency < 250 ? 2.0 : 
                         frequency < 2000 ? 1.5 : 
                         frequency < 6000 ? 1.2 : 
                         0.8;
            sum += dataArray[j] * weight;
            count++;
          }

          const normalizedValue = Math.pow((sum / count) / 255, 0.7) * 100;
          const smoothedValue = Math.max(15, Math.min(95, normalizedValue * 1.3));
          bars.push(smoothedValue);
        }

        setWaveformBars(bars);
        animationFrameRef.current = requestAnimationFrame(updateWaveform);
      };

      updateWaveform();

      // Setup chunking for longer recordings
      let currentChunkIndex = 0;
      
      // Add error handler for MediaRecorder
      recorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        setError('Recording error occurred. Please try again.');
        cleanupRecording();
      };
      
      // Set up recording handlers with improved chunking
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
          console.log(`Recorded chunk ${currentChunkIndex+1}, size: ${event.data.size} bytes`);
        }
      };

      // Start recording with timeslice for consistent chunk sizes
      recorder.start(CHUNK_INTERVAL);
      recordingStartTimeRef.current = Date.now();
      setStatusMessage('Recording...');

      // Set up duration tracking with chunk management
      recordingIntervalRef.current = setInterval(() => {
        if (recordingStartTimeRef.current) {
          const duration = Date.now() - recordingStartTimeRef.current;
          setRecordingDuration(duration);

          // Handle auto-stop for very long recordings
          if (duration >= MAX_RECORDING_DURATION) {
            console.log('Maximum recording duration reached, stopping');
            finalizeRecording();
          }
          
          // Enforce chunking for longer recordings
          const chunkDuration = Date.now() - currentChunkStartTime.current;
          if (chunkDuration > CHUNK_DURATION && mediaRecorderRef.current?.state === 'recording') {
            // If we're at a chunk boundary, restart the recorder for a new chunk
            currentChunkIndex++;
            console.log(`Chunk boundary reached, creating new chunk ${currentChunkIndex+1}`);
            
            // Store the start time for the next chunk
            currentChunkStartTime.current = Date.now();
          }
        }
      }, 1000);
      
      console.log('Recording successfully initialized');
    } catch (error) {
      console.error('Error initializing recording:', error);
      const errorMessage = error instanceof Error ? getErrorMessage(error) : 'Unknown error starting recording';
      setError(errorMessage);
      throw error;
    }
  };

  const finalizeRecording = async (): Promise<Blob | null> => {
    if (!mediaRecorderRef.current) {
      console.warn('No MediaRecorder available to finalize');
      return null;
    }

    return new Promise((resolve, reject) => {
      try {
        // If recorder is still recording, stop it
        if (mediaRecorderRef.current?.state === 'recording') {
          console.log('Stopping active recording...');
          
          mediaRecorderRef.current.onstop = () => {
            try {
              console.log(`Finalizing recording with ${chunksRef.current.length} chunks`);
              
              // For some edge cases on iOS, we may have no chunks - check first
              if (chunksRef.current.length === 0) {
                console.warn('No chunks collected during recording');
                cleanupRecording();
                reject(new Error('No audio data was recorded'));
                return;
              }
              
              // Get total recording size for logging
              const totalSize = chunksRef.current.reduce((size, chunk) => size + chunk.size, 0);
              console.log(`Total recorded audio size: ${totalSize} bytes`);
              
              // Device detection for optimal format selection
              const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
              const isMobile = /Mobile|Android|webOS/.test(navigator.userAgent);
              let finalMimeType = recordingFormat;
              
              // Ensure we have a valid MIME type that's compatible with Whisper API
              // Whisper handles these formats best: 'mp3', 'mp4', 'mpeg', 'mpga', 'm4a', 'wav', 'webm'
              if (!finalMimeType || finalMimeType === '') {
                // Use device-specific optimal formats for Whisper
                if (isIOS) {
                  finalMimeType = 'audio/mp4';
                } else if (isMobile) {
                  finalMimeType = 'audio/webm';
                } else {
                  finalMimeType = 'audio/webm';
                }
                console.log(`Empty MIME type detected, using ${finalMimeType} for Whisper compatibility`);
              }
              
              // Ensure format is optimal for current platform
              if (isIOS && !finalMimeType.includes('mp4') && !finalMimeType.includes('m4a')) {
                // iOS recordings work best with mp4/m4a format for Whisper
                finalMimeType = 'audio/mp4';
                console.log(`Optimizing iOS recording format to ${finalMimeType} for Whisper compatibility`);
              } else if (isMobile && !isIOS && !finalMimeType.includes('webm')) {
                // Android devices work best with webm for Whisper
                finalMimeType = 'audio/webm';
                console.log(`Optimizing Android recording format to ${finalMimeType} for Whisper compatibility`);
              }
              
              // Create the final blob with all chunks combined
              const audioBlob = new Blob(chunksRef.current, { type: finalMimeType });
              
              console.log('Recording finalized successfully:', {
                format: finalMimeType,
                size: audioBlob.size,
                chunkCount: chunksRef.current.length,
                duration: recordingDuration,
                isIOS,
                isMobile,
                originalFormat: recordingFormat
              });
              
              // If recording is too large, log a warning
              if (audioBlob.size > 25 * 1024 * 1024) {
                console.warn('WARNING: Audio recording exceeds 25MB limit for Whisper API');
              }
              
              // Clean up resources
              cleanupRecording();
              resolve(audioBlob);
            } catch (finalizeError) {
              console.error('Error creating final audio blob:', finalizeError);
              cleanupRecording();
              reject(finalizeError);
            }
          };
          
          // Catch any errors during the stop operation
          mediaRecorderRef.current.onerror = (event) => {
            console.error('MediaRecorder error during finalization:', event);
            cleanupRecording();
            reject(new Error('Error finalizing recording'));
          };
          
          // Stop the recording
          mediaRecorderRef.current.stop();
        } else {
          // If recorder is not recording (unusual case)
          console.warn('MediaRecorder not in recording state during finalization');
          
          // If we have chunks, we can still try to create a blob
          if (chunksRef.current.length > 0) {
            const audioBlob = new Blob(chunksRef.current, { type: recordingFormat || 'audio/webm' });
            cleanupRecording();
            resolve(audioBlob);
          } else {
            cleanupRecording();
            reject(new Error('No recording was in progress'));
          }
        }
      } catch (error) {
        console.error('Unexpected error in finalizeRecording:', error);
        cleanupRecording();
        reject(error);
      }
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
      handleIOSError(error as Error);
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
