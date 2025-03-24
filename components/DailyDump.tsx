"use client";

import React, { useState, useEffect } from "react";
import { useGlobalState } from './GlobalStateContext';
import { MemoryBank } from './MemoryBank';
import { ImmersiveAudioRecorder } from './ImmersiveAudioRecorder';

interface DailyDumpProps {
  onClose: () => void;
  onDumpComplete?: () => void;
  isOpen: boolean;
}

export const DailyDump: React.FC<DailyDumpProps> = ({ onClose, onDumpComplete, isOpen }) => {
  const {
    userId,
    pseudonym,
    isRecording,
    isProcessing,
    transcription,
    setIsRecording,
    setIsProcessing,
    setTranscription,
  } = useGlobalState();
  const [dumpText, setDumpText] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMemoryBank, setShowMemoryBank] = useState(false);
  const [showImmersiveRecorder, setShowImmersiveRecorder] = useState(false);

  useEffect(() => {
    if (transcription) {
      setDumpText(transcription);
    }
  }, [transcription]);

  // Early return if not open
  if (!isOpen) return null;

  // Show archive if requested
  if (showMemoryBank) {
    return <MemoryBank 
      onClose={() => setShowMemoryBank(false)} 
      setView={(view: string) => {
        setShowMemoryBank(false);
        if (onClose) onClose();
        // Assume parent has access to global navigation
        window.dispatchEvent(new CustomEvent('setView', { detail: { view } }));
      }} 
    />;
  }
  
  // Show immersive recorder if active
  if (showImmersiveRecorder) {
    return (
      <ImmersiveAudioRecorder 
        isOpen={showImmersiveRecorder}
        onClose={() => setShowImmersiveRecorder(false)}
        onRecordingComplete={handleImmersiveRecordingComplete}
      />
    );
  }

  // Handle immersive audio recording completion
  const handleImmersiveRecordingComplete = async (audioBlob: Blob) => {
    setIsRecording(false);
    setIsProcessing(true);
    setError(null);
    const formData = new FormData();
    formData.append("audio", audioBlob, "audio.webm");

    try {
      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error(`Server responded with ${response.status}`);
      const data = await response.json();
      setDumpText(data.transcription);
    } catch (err) {
      setError("Failed to transcribe audio. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle saving the dump
  const handleSave = async () => {
    if (!dumpText.trim()) return;

    setIsSaving(true);
    setError(null);

    try {
      // First save the dump
      const dumpResponse = await fetch("/api/daily-dumps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: dumpText,
          userId,
          pseudonym,
          timestamp: new Date().toISOString()
        }),
      });

      if (!dumpResponse.ok) throw new Error(`Server responded with ${dumpResponse.status}`);

      // Then send to companions for processing
      const companionResponse = await fetch("/api/companions/process-thought", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: dumpText,
          userId,
          pseudonym,
          timestamp: new Date().toISOString(),
          source: 'daily-dump',
          type: 'thought'
        }),
      });

      if (!companionResponse.ok) {
        console.warn('Companion processing warning:', await companionResponse.text());
        // Don't throw error here - we still want to count the dump as successful
      }

      setSaveSuccess(true);
      setDumpText("");
      
      if (onDumpComplete) {
        onDumpComplete();
      }
    } catch (err) {
      setError("Failed to save your thoughts. Please try again.");
      console.error('Error saving dump:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-dump-title"
      className="modal-overlay visible"
    >
      <div className="modal-content">
        <div className="modal-header">
          <h2 id="daily-dump-title" className="gradient-title text-2xl">
            Your Thought Space
          </h2>
          <div className="header-buttons">
            <button
              aria-label="view memory bank"
              className="btn-secondary"
              onClick={() => setShowMemoryBank(true)}
            >
              View Memory Bank
            </button>
            <button
              aria-label="close"
              className="close-button"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>

        <div className="modal-body">
          {saveSuccess ? (
            <div className="success-container">
              <div className="success-icon">✓</div>
              <p className="success-message">Your thoughts have been saved!</p>
              <button
                onClick={() => {
                  setSaveSuccess(false);
                  if (onDumpComplete) onDumpComplete();
                }}
                className="btn-primary"
              >
                Close
              </button>
            </div>
          ) : (
            <>
              <div className="audio-section">
                <div className="audio-controls-wrapper">
                  {/* Single audio recording button that opens the immersive recorder */}
                  <button 
                    onClick={() => setShowImmersiveRecorder(true)}
                    className="audio-recorder-button"
                    aria-label="Record voice message"
                  >
                    <div className="audio-button-content">
                      <svg 
                        xmlns="http://www.w3.org/2000/svg" 
                        viewBox="0 0 24 24" 
                        fill="currentColor" 
                        className="w-6 h-6"
                      >
                        <path d="M12 15c1.93 0 3.5-1.57 3.5-3.5V5c0-1.93-1.57-3.5-3.5-3.5S8.5 3.07 8.5 5v6.5c0 1.93 1.57 3.5 3.5 3.5z"/>
                        <path d="M12 16.5c-2.76 0-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-2.58c3.39-.49 6-3.39 6-6.92h-2c0 2.76-2.24 5-5 5z"/>
                      </svg>
                      <span className="ml-2">Record Your Thoughts</span>
                    </div>
                  </button>
                </div>
              </div>
              <div className="form-group">
                <textarea
                  aria-label="dump text"
                  className="form-control"
                  placeholder="What's on your mind?"
                  value={dumpText}
                  onChange={(e) => setDumpText(e.target.value)}
                  maxLength={2000}
                />
                <div role="status" className="character-count" aria-live="polite">
                  {dumpText.length}/2000 characters
                </div>
              </div>
              {error && (
                <div role="alert" className="error-message">
                  {error}
                </div>
              )}
              <div className="button-container">
                <button
                  aria-label="save"
                  className="btn-primary"
                  onClick={handleSave}
                  disabled={!dumpText.trim() || isSaving}
                >
                  {isSaving ? "Saving..." : "Save"}
                </button>
                <button
                  aria-label="cancel"
                  className="btn-secondary"
                  onClick={onClose}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      
      <style jsx>{`
        .audio-section {
          margin: 1rem 0;
        }
        
        .audio-controls-wrapper {
          display: flex;
          justify-content: center;
        }
        
        .audio-recorder-button {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 12px 24px;
          background: linear-gradient(to right, rgba(230, 179, 204, 0.2), rgba(255, 204, 179, 0.2));
          border: 1px solid rgba(230, 179, 204, 0.3);
          border-radius: 50px;
          color: #f5f5f5;
          font-weight: 500;
          transition: all 0.2s ease;
          width: auto;
          min-width: 220px;
          -webkit-tap-highlight-color: transparent; /* Remove tap highlight on mobile */
        }
        
        /* Only apply hover effects on non-touch devices */
        @media (hover: hover) {
          .audio-recorder-button:hover {
            background: linear-gradient(to right, rgba(230, 179, 204, 0.3), rgba(255, 204, 179, 0.3));
            transform: translateY(-2px);
            box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
          }
        }
        
        /* Active state for both mobile and desktop */
        .audio-recorder-button:active {
          background: linear-gradient(to right, rgba(230, 179, 204, 0.4), rgba(255, 204, 179, 0.4));
          transform: translateY(1px);
        }
        
        .audio-button-content {
          display: flex;
          align-items: center;
          justify-content: center;
        }
        
        .processing-message {
          text-align: center;
          margin: 1rem 0;
          padding: 8px;
          background-color: rgba(60, 60, 60, 0.3);
          border-radius: 8px;
          font-size: 0.9rem;
          color: #f5f5f5;
        }
        
        /* Mobile-specific styles */
        @media (max-width: 767px) {
          .modal-content {
            width: 95%;
            max-height: 90vh;
            overflow-y: auto;
            padding: 16px;
            border-radius: 12px;
          }
          
          .modal-header {
            padding: 12px 0;
          }
          
          .header-buttons {
            gap: 8px;
          }
          
          .close-button {
            width: 36px;
            height: 36px;
            font-size: 24px;
            display: flex;
            align-items: center;
            justify-content: center;
            background-color: rgba(60, 60, 60, 0.3);
            border-radius: 50%;
            margin-left: 8px;
          }
          
          .audio-recorder-button {
            width: 100%;
            min-width: unset;
            padding: 14px 20px;
          }
          
          .form-group textarea {
            min-height: 120px;
          }
        }
      `}</style>
    </div>
  );
}; 