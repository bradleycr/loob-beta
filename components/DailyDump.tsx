"use client";

import React, { useState, useRef, useEffect } from "react";
import { AudioRecorder } from "./AudioRecorder";
import { useGlobalState } from './GlobalStateContext';
import { DailyDumpArchive } from './DailyDumpArchive';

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
  const [showArchive, setShowArchive] = useState(false);

  useEffect(() => {
    if (transcription) {
      setDumpText(transcription);
    }
  }, [transcription]);

  // Early return if not open
  if (!isOpen) return null;

  // Show archive if requested
  if (showArchive) {
    return <DailyDumpArchive onClose={() => setShowArchive(false)} />;
  }

  // Handle audio recording completion
  const handleRecordingComplete = async (audioBlob: Blob) => {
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

  // Handle recording errors
  const handleRecordingError = (error: string) => {
    setError(error);
    setIsRecording(false);
    setIsProcessing(false);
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
              aria-label="view archive"
              className="btn-secondary"
              onClick={() => setShowArchive(true)}
            >
              View Archive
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
        <div className="settings-content">
          <div className="welcome-message mb-6 text-gray-200">
            <p className="mb-2">
              Welcome to your personal thought space! This is a safe place designed for you to unload whatever's on your mind today.
            </p>
            <p>
              Think of it as your digital journal - a place to capture your thoughts, feelings, and experiences. 
              By sharing, you help your companions understand you better, enabling them to grow and evolve alongside you.
            </p>
          </div>

          {isRecording && (
            <div 
              role="status" 
              aria-label="recording status"
              className="processing-message"
            >
              Recording in progress...
            </div>
          )}
          {isProcessing && (
            <div 
              role="status" 
              aria-label="processing status"
              className="processing-message"
            >
              Processing audio...
            </div>
          )}
          <div className="audio-section">
            <AudioRecorder
              onRecordingComplete={handleRecordingComplete}
              onError={(err) => setError(err)}
            />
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
          <div className="button-group">
            <button
              aria-label="save dump"
              className="btn-accent"
              onClick={handleSave}
              disabled={isSaving || !dumpText.trim()}
            >
              {isSaving ? 'Saving...' : 'Save Dump'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}; 