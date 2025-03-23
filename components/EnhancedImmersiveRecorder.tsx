import React, { useState, useEffect } from 'react';
import { ImmersiveAudioRecorder } from './ImmersiveAudioRecorder';
import { useGlobalState } from './GlobalStateContext';
import { parseTranscriptionIntent, shouldSaveAsMemory, createMemoryEntry, IntentType } from '@/services/intentParser';
import './EnhancedImmersiveRecorder.css';

interface EnhancedImmersiveRecorderProps {
  isOpen: boolean;
  onClose: () => void;
  onMemoryCreated?: (memory: any) => void;
}

export const EnhancedImmersiveRecorder: React.FC<EnhancedImmersiveRecorderProps> = ({
  isOpen,
  onClose,
  onMemoryCreated
}) => {
  // Component state
  const [phase, setPhase] = useState<'options' | 'recording' | 'processing' | 'confirmation'>('options');
  const [selectedOption, setSelectedOption] = useState<IntentType | null>(null);
  const [showRecorder, setShowRecorder] = useState(false);
  const [transcription, setTranscription] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memoryData, setMemoryData] = useState<any | null>(null);
  
  // Get user data from global state
  const { userId, activeCompanion } = useGlobalState();
  
  // Early return if not open
  if (!isOpen) return null;
  
  // Reset component when closed
  useEffect(() => {
    if (!isOpen) {
      resetComponentState();
    }
  }, [isOpen]);

  // Clean up function to reset all state
  const resetComponentState = () => {
    setPhase('options');
    setSelectedOption(null);
    setShowRecorder(false);
    setTranscription('');
    setIsProcessing(false);
    setError(null);
    setMemoryData(null);
  };
  
  // Handle option selection
  const handleOptionSelect = (option: IntentType) => {
    setSelectedOption(option);
    setPhase('recording');
    setShowRecorder(true);
  };
  
  // Handle recorder close
  const handleRecorderClose = () => {
    resetComponentState();
    onClose();
  };
  
  // Handle audio recording completion
  const handleRecordingComplete = async (audioBlob: Blob) => {
    if (!selectedOption) {
      setError('No option selected');
      setShowRecorder(false);
      setPhase('options');
      return;
    }
    
    // Start processing
    setShowRecorder(false);
    setPhase('processing');
    setIsProcessing(true);
    
    try {
      // Create a properly typed blob for iOS compatibility
      // Safari/iOS often doesn't set the correct MIME type
      const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
      
      // Create a new blob with the correct MIME type if needed
      let processedBlob = audioBlob;
      if (!audioBlob.type || audioBlob.type === '' || isIOS) {
        const mimeType = isIOS ? 'audio/mp4' : 'audio/webm';
        processedBlob = new Blob([audioBlob], { type: mimeType });
        console.log(`Repackaged audio blob with MIME type: ${mimeType}`);
      }

      console.log('Audio recording complete:', { 
        originalType: audioBlob.type,
        processedType: processedBlob.type,
        size: processedBlob.size,
        isIOS 
      });
      
      // Create form data for the audio
      const formData = new FormData();
      
      // Add a file extension to help the server identify the format
      const extension = isIOS ? '.m4a' : '.webm';
      formData.append('audio', processedBlob, `recording${extension}`);
      
      // Send audio for transcription
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        throw new Error(`Transcription failed: ${response.status}`);
      }
      
      // Get transcription data
      const data = await response.json();
      const transcriptionText = data.transcription;
      setTranscription(transcriptionText);
      
      // Parse the transcription based on selected intent
      const parsedIntent = await parseTranscriptionIntent(
        transcriptionText,
        selectedOption
      );
      
      // Check if this should be saved as a memory
      if (shouldSaveAsMemory(parsedIntent.intent, parsedIntent.processedText)) {
        // Create memory object
        const memory = createMemoryEntry(
          userId || 'anonymous',
          parsedIntent.intent,
          parsedIntent.processedText,
          parsedIntent.keywords
        );
        
        // Save memory to database
        const saveResponse = await fetch('/api/memories', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(memory)
        });
        
        if (!saveResponse.ok) {
          const errorData = await saveResponse.json();
          throw new Error(`Failed to save memory: ${errorData.error || saveResponse.status}`);
        }
        
        // Set memory data for confirmation
        setMemoryData({
          ...memory,
          ...(await saveResponse.json())
        });
        
        // Call callback if provided
        if (onMemoryCreated) {
          onMemoryCreated(memory);
        }
      }
      
      // Update phase to confirmation
      setPhase('confirmation');
    } catch (err) {
      console.error('Error processing recording:', err);
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
      setPhase('options');
    } finally {
      setIsProcessing(false);
    }
  };
  
  // Handle final completion and close
  const handleComplete = () => {
    resetComponentState();
    onClose();
  };
  
  // Render option selection phase with a horizontal row layout
  if (phase === 'options') {
    return (
      <div className="enhanced-recorder-overlay">
        <div className="options-horizontal-container">
          <button 
            className="option-card"
            onClick={() => handleOptionSelect('want-to-know')}
            aria-label="I want you to know"
          >
            <div className="option-icon">💭</div>
            <h3>I want you to know...</h3>
          </button>
          
          <button 
            className="option-card"
            onClick={() => handleOptionSelect('looking-for')}
            aria-label="I'm looking for"
          >
            <div className="option-icon">🔍</div>
            <h3>I'm looking for...</h3>
          </button>
          
          <button 
            className="option-card"
            onClick={() => handleOptionSelect('something-else')}
            aria-label="Something else"
          >
            <div className="option-icon">✨</div>
            <h3>Something else</h3>
          </button>
          
          <button 
            className="close-overlay-button floating"
            onClick={onClose}
            aria-label="Close"
          >
            <span>×</span>
          </button>
        </div>
      </div>
    );
  }
  
  // Update the recording phase to use our own custom UI instead of ImmersiveAudioRecorder
  if (phase === 'recording') {
    return (
      <div className="enhanced-recorder-overlay recording-phase">
        <button 
          className="close-overlay-button recording-close"
          onClick={() => {
            resetComponentState();
            onClose();
          }}
          aria-label="Cancel recording"
        >
          <span>×</span>
        </button>
        
        <ImmersiveAudioRecorder 
          isOpen={true}
          onClose={() => {
            resetComponentState();
            onClose();
          }}
          onRecordingComplete={handleRecordingComplete}
          className="enhanced-recorder-integration"
        />
        
        {selectedOption && (
          <div className="recording-type-indicator">
            {selectedOption === 'want-to-know' && '💭 I want you to know...'}
            {selectedOption === 'looking-for' && '🔍 I\'m looking for...'}
            {selectedOption === 'something-else' && '✨ Something else...'}
          </div>
        )}
      </div>
    );
  }
  
  // Show processing state with a minimal, sleek design
  if (phase === 'processing') {
    return (
      <div className="enhanced-recorder-overlay">
        <div className="modal-floating-card">
          <div className="processing-content">
            <div className="processing-spinner"></div>
            <h3>Processing your audio</h3>
          </div>
        </div>
      </div>
    );
  }
  
  // Show confirmation phase with the same sleek design
  if (phase === 'confirmation') {
    return (
      <div className="enhanced-recorder-overlay">
        <div className="modal-floating-card confirmation-card">
          <div className="recorder-header">
            <h2>Is this what you meant?</h2>
            <button 
              className="close-overlay-button small"
              onClick={handleComplete}
              aria-label="Close"
            >
              <span>×</span>
            </button>
          </div>
          
          <div className="confirmation-content">
            <div className="memory-preview">
              <div className="memory-type">
                {selectedOption === 'want-to-know' && '💭 I want you to know'}
                {selectedOption === 'looking-for' && '🔍 I\'m looking for'}
                {selectedOption === 'something-else' && '✨ Something else'}
              </div>
              
              <div className="memory-text">
                {transcription}
              </div>
            </div>
            
            <div className="confirmation-actions">
              <button 
                className="action-button confirm"
                onClick={handleComplete}
              >
                Yes, save this
              </button>
              
              <button 
                className="action-button retry"
                onClick={() => {
                  resetComponentState();
                  setPhase('options');
                }}
              >
                No, try again
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
  
  // Show error state with minimal design
  if (error) {
    return (
      <div className="enhanced-recorder-overlay">
        <div className="modal-floating-card error-card">
          <div className="recorder-header">
            <h2>Error</h2>
            <button 
              className="close-overlay-button small" 
              onClick={handleComplete}
              aria-label="Close"
            >
              <span>×</span>
            </button>
          </div>
          
          <div className="error-content">
            <div className="error-icon">❌</div>
            <p>{error}</p>
            <button 
              className="action-button retry"
              onClick={() => {
                setError(null);
                setPhase('options');
              }}
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }
  
  // Fallback for any other state
  return null;
}; 