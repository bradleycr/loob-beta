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
      const response = await fetch("/api/dumps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: dumpText,
          userId,
          pseudonym,
        }),
      });

      if (!response.ok) throw new Error(`Server responded with ${response.status}`);

      setSaveSuccess(true);
      setDumpText("");
      
      if (onDumpComplete) {
        onDumpComplete();
      }
    } catch (err) {
      setError("Failed to save your thoughts. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-dump-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50"
    >
      <div className="relative w-full max-w-2xl p-6 bg-white rounded-lg shadow-xl">
        <h2 id="daily-dump-title" className="mb-4 text-2xl font-bold">
          Daily Dump
        </h2>
        <button
          aria-label="close"
          className="absolute top-4 right-4 text-gray-500 hover:text-gray-700"
          onClick={onClose}
        >
          ×
        </button>
        <button
          aria-label="view archive"
          className="mb-4 text-blue-600 hover:text-blue-800"
          onClick={() => setShowArchive(true)}
        >
          View Archive
        </button>
        <div className="space-y-4">
          {isRecording && (
            <div 
              role="status" 
              aria-label="recording status"
              className="text-red-500 font-medium"
            >
              Recording in progress...
            </div>
          )}
          {isProcessing && (
            <div 
              role="status" 
              aria-label="processing status"
              className="text-blue-500 font-medium"
            >
              Processing audio...
            </div>
          )}
          <div className="flex justify-center py-4">
            <AudioRecorder
              onRecordingComplete={handleRecordingComplete}
              onError={(err) => setError(err)}
            />
          </div>
          <textarea
            aria-label="dump text"
            className="w-full h-40 p-3 border rounded resize-none"
            placeholder="What's on your mind?"
            value={dumpText}
            onChange={(e) => setDumpText(e.target.value)}
            maxLength={2000}
          />
          <div role="status" className="text-sm text-gray-500" aria-live="polite">
            {dumpText.length}/2000 characters
          </div>
          {error && (
            <div role="alert" className="text-red-500">
              {error}
            </div>
          )}
          <div className="flex justify-end space-x-4">
            <button
              aria-label="save dump"
              className="btn-gradient"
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