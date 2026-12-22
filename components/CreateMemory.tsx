"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useGlobalState } from './GlobalStateContext';
import { MemoryBank } from './MemoryBank';
import { ImmersiveAudioRecorder } from './ImmersiveAudioRecorder';
import './CreateMemory.css';

interface CreateMemoryProps {
  onClose: () => void;
  onDumpComplete?: () => void;
  isOpen: boolean;
}

export const CreateMemory: React.FC<CreateMemoryProps> = ({ onClose, onDumpComplete, isOpen }) => {
  const {
    userId,
    pseudonym,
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
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (transcription) {
      setDumpText(transcription);
      setTranscription("");
    }
  }, [transcription, setTranscription]);

  // Prevent background scrolling while the modal is open
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setTimeout(() => {
      if (saveSuccess) closeRef.current?.focus();
      else textareaRef.current?.focus();
    }, 60);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [isOpen, saveSuccess]);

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
    } catch {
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
      // First save the memory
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
          source: 'loob',
          type: 'memory'
        }),
      });

      if (!companionResponse.ok) {
        console.warn('Companion processing warning:', await companionResponse.text());
        // Don't throw error here - we still want to count the dump as successful
      }

      setSaveSuccess(true);
      setDumpText("");
    } catch (err) {
      setError("Failed to save your memory. Please try again.");
      console.error('Error saving memory:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const finishSuccess = () => {
    setSaveSuccess(false);
    if (onDumpComplete) onDumpComplete();
    else onClose();
  };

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

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="um-overlay"
      onMouseDown={(e) => {
        (e.currentTarget as HTMLDivElement).dataset.down = e.target === e.currentTarget ? '1' : '0';
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.dataset.down === '1') onClose();
        e.currentTarget.dataset.down = '0';
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-memory-title"
        className="um-panel"
      >
        <header className="um-head">
          <div>
            <p className="um-eyebrow">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a6 6 0 0 0-4 10.5V16a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.5A6 6 0 0 0 12 3Z" />
                <path d="M10 21h4M9.5 19h5" />
              </svg>
              Mind unload
            </p>
            <h2 id="create-memory-title" className="um-title">
              {saveSuccess ? 'Mind unloaded' : 'Put it down for a moment'}
            </h2>
          </div>
          {!saveSuccess && (
            <button
              ref={closeRef}
              type="button"
              aria-label="close"
              className="um-close"
              onClick={onClose}
            >
              ✕
            </button>
          )}
        </header>

        {saveSuccess ? (
          <div className="um-success">
            <div className="um-success-art" aria-hidden="true">
              <svg viewBox="0 0 140 140">
                <defs>
                  <radialGradient id="um-success-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#ffc857" stopOpacity="0.36" />
                    <stop offset="100%" stopColor="#ffc857" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx="70" cy="70" r="62" fill="url(#um-success-glow)" />
                <circle cx="70" cy="70" r="42" fill="rgba(255, 200, 87, 0.1)" stroke="rgba(255, 200, 87, 0.44)" strokeWidth="1.5" strokeDasharray="3 6" />
                <circle cx="70" cy="70" r="30" fill="none" stroke="#ff9ca4" strokeWidth="2.2" />
                <path d="m57 70.5 9 9 18-19" fill="none" stroke="#ffc857" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M110 34l1.6 4.4L116 40l-4.4 1.6L110 46l-1.6-4.4L104 40l4.4-1.6Z" fill="#ffc857" opacity="0.8" />
                <circle cx="30" cy="42" r="2" fill="#ffd9d4" opacity="0.75" />
                <circle cx="112" cy="96" r="2.4" fill="#ff9ca4" opacity="0.7" />
              </svg>
            </div>
            <p className="um-success-copy">
              That&apos;s out of your head and tucked safely into your memory bank.
              Your daily quest is ready.
            </p>
            <button
              ref={closeRef}
              type="button"
              className="um-btn um-btn--primary"
              onClick={finishSuccess}
            >
              Back to my profile
            </button>
          </div>
        ) : (
          <div className="um-body">
            <p className="um-lead">
              Appointments, worries, half-formed thoughts. Let them out here — messy is fine.
            </p>

            <div className="um-composer">
              <textarea
                ref={textareaRef}
                aria-label="memory text"
                className="um-textarea"
                placeholder="What's circling in your head right now?"
                value={dumpText}
                onChange={(e) => setDumpText(e.target.value)}
                maxLength={2000}
              />
              <div className="um-composer-bar">
                <button
                  type="button"
                  onClick={() => setShowImmersiveRecorder(true)}
                  className="um-voice"
                  aria-label="Record voice message"
                >
                  <span className="um-voice-dot" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12 15c1.93 0 3.5-1.57 3.5-3.5V5c0-1.93-1.57-3.5-3.5-3.5S8.5 3.07 8.5 5v6.5c0 1.93 1.57 3.5 3.5 3.5z" />
                      <path d="M12 16.5c-2.76 0-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-2.58c3.39-.49 6-3.39 6-6.92h-2c0 2.76-2.24 5-5 5z" />
                    </svg>
                  </span>
                  <span>{isProcessing ? 'Transcribing…' : 'Speak instead'}</span>
                </button>
                <div role="status" className="um-count" aria-live="polite">
                  {dumpText.length}<span>/2000</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="um-bank-link"
              aria-label="view memory bank"
              onClick={() => setShowMemoryBank(true)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
              </svg>
              <span>View Memory Bank</span>
              <svg className="um-bank-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>

            {error && (
              <div role="alert" className="um-error">
                {error}
              </div>
            )}

            <div className="um-actions">
              <button
                type="button"
                aria-label="save memory"
                className="um-btn um-btn--primary"
                onClick={handleSave}
                disabled={!dumpText.trim() || isSaving}
              >
                {isSaving ? (
                  <>
                    <span className="um-spinner" aria-hidden="true" />
                    Unloading…
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" />
                      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z" />
                    </svg>
                    Save Memory
                  </>
                )}
              </button>
              <button
                type="button"
                className="um-btn um-btn--ghost"
                onClick={onClose}
              >
                Not now
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
