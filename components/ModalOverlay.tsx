import React from 'react';

interface ModalOverlayProps {
  onClose: () => void;
  isOpen: boolean;
  children: React.ReactNode;
}

export const ModalOverlay: React.FC<ModalOverlayProps> = ({ onClose, isOpen, children }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50"
      onClick={onClose}
      data-testid="modal-overlay"
    >
      <div 
        className="bg-[#1a1b26] rounded-lg w-full max-w-2xl overflow-hidden shadow-lg border border-gray-800 p-6 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
};
