import React from 'react';
import { Modal } from './ui/Modal';
import { TelegramLinkCode } from '@/types/telegram';
import { formatDistanceToNow } from 'date-fns';

interface TelegramLinkModalProps {
  telegramCode: TelegramLinkCode | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
}

export const TelegramLinkModal: React.FC<TelegramLinkModalProps> = ({
  telegramCode,
  isLoading,
  error,
  onClose,
}) => {
  const formatTimeRemaining = (expiresAt: string): string => {
    try {
      const expirationDate = new Date(expiresAt);
      return formatDistanceToNow(expirationDate, { addSuffix: true });
    } catch (e) {
      return 'unknown time';
    }
  };

  return (
    <Modal
      title="Link Telegram Account"
      onClose={onClose}
      className="max-w-md"
    >
      <div className="p-4">
        {error ? (
          <div className="text-red-400 mb-4 p-3 bg-red-900/30 rounded-md">
            {error}
          </div>
        ) : isLoading ? (
          <div className="text-center py-8 text-gray-400">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
            Generating code...
          </div>
        ) : telegramCode ? (
          <>
            <div className="text-sm text-gray-300 mb-3">
              Your linking code {telegramCode.expiresAt && `(expires ${formatTimeRemaining(telegramCode.expiresAt)})`}:
            </div>
            <div className="bg-gray-800 p-4 rounded-md font-mono text-lg text-center mb-4 border border-gray-700">
              {telegramCode.code}
            </div>
            <div className="text-sm text-gray-400 mb-6">
              <ol className="list-decimal pl-5 space-y-2">
                <li>Open Telegram and search for <span className="font-semibold">@LoobAI_bot</span></li>
                <li>Start a conversation with the bot by sending <span className="font-semibold">/start</span></li>
                <li>Send the command <span className="font-semibold">/link</span> followed by your code</li>
                <li>Once linked, you'll receive a confirmation message</li>
              </ol>
            </div>
            <button 
              className="base-button w-full"
              onClick={() => {
                // Generate new code function would be called here
                // For now we just close the modal
                onClose();
              }}
            >
              Done
            </button>
          </>
        ) : (
          <div className="text-center py-8 text-gray-400">
            No code available. Please try again.
          </div>
        )}
      </div>
    </Modal>
  );
}; 