'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGlobalState } from './GlobalStateContext';

interface OmiAccountLinkProps {
  onClose: () => void;
  onSuccess?: () => void;
}

/**
 * Instructions for linking an Omi account.
 *
 * Linking happens in the Omi app: it opens Loob's /omi-browser-link?uid=… page,
 * where you confirm your Loob username and enter a verification code that we
 * email you. There is no server call to make from here, so this modal only
 * explains the flow and hands you your username to paste.
 */
export const OmiAccountLink = ({ onClose, onSuccess }: OmiAccountLinkProps) => {
  const { user } = useGlobalState();
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const username = user?.pseudonym || '';

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [mounted, onClose]);

  const copyUsername = async () => {
    if (!username) return;
    try {
      await navigator.clipboard.writeText(username);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable; the username is visible to type by hand.
    }
  };

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 ui-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Link Omi Account"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="bg-gray-900 rounded-xl max-w-md w-full max-h-[90vh] overflow-y-auto border border-gray-800 outline-none"
      >
        <div className="flex items-center justify-between p-4 border-b border-gray-800">
          <h2 className="text-lg font-semibold text-white">Link Omi Account</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-white transition-colors text-2xl"
          >
            ×
          </button>
        </div>

        <div className="p-6">
          <ol className="text-left space-y-4 mb-6">
            <li className="flex items-start">
              <span className="flex-shrink-0 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-sm mr-3">1</span>
              <span className="text-gray-300">Open the Omi app on your phone</span>
            </li>
            <li className="flex items-start">
              <span className="flex-shrink-0 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-sm mr-3">2</span>
              <span className="text-gray-300">Go to Settings and open the Loob integration</span>
            </li>
            <li className="flex items-start">
              <span className="flex-shrink-0 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-sm mr-3">3</span>
              <span className="text-gray-300">
                Tap &quot;Link Account&quot;. It opens a Loob page in your browser: enter the username below,
                then type the code we email you.
              </span>
            </li>
          </ol>

          <div className="bg-gray-800/60 border border-gray-700 rounded-lg p-4 mb-6">
            <div className="text-xs uppercase tracking-wide text-gray-400 mb-1">Your Loob username</div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-white font-mono truncate" data-testid="omi-link-username">
                {username || 'Not signed in'}
              </span>
              {username && (
                <button
                  type="button"
                  onClick={copyUsername}
                  className="flex-shrink-0 text-xs px-2 py-1 rounded border border-gray-600 text-gray-300 hover:text-white hover:border-gray-400 transition-colors"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onSuccess || onClose}
            className="w-full bg-gray-800 hover:bg-gray-700 text-white py-2 px-4 rounded-lg transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default OmiAccountLink;
