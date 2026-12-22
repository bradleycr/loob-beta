'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}

/**
 * Accessible modal shell.
 *
 * Renders through a portal on `document.body` so it is never clipped by a
 * scrollable/transformed ancestor (e.g. the Settings panel), closes on Escape
 * or backdrop click, and moves/restores focus around the dialog.
 */
export const Modal: React.FC<ModalProps> = ({
  title,
  onClose,
  children,
  className = '',
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  // Keep the latest onClose without re-running the mount effect (which would
  // steal focus back into the dialog on every re-render).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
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
  }, [mounted]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 ui-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={`bg-gray-900 text-white rounded-xl shadow-2xl max-h-[90vh] flex flex-col outline-none ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="flex items-center justify-between p-6 border-b border-gray-800">
            <h2 id={titleId} className="text-2xl font-semibold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="text-gray-400 hover:text-white transition-colors text-2xl w-9 h-9 flex items-center justify-center rounded-md"
            >
              ×
            </button>
          </div>
        )}

        <div className={`${!title ? 'pt-4' : ''} overflow-auto flex-1`}>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};
