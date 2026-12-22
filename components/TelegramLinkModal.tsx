import React, { useState } from 'react';
import { Modal } from './ui/Modal';
import { TelegramLinkCode } from '@/types/telegram';
import { formatDistanceToNow } from 'date-fns';

interface TelegramLinkModalProps {
  telegramCode: TelegramLinkCode | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
  /** Issue a fresh code without closing the modal. */
  onRegenerate?: () => void;
}

export const TelegramLinkModal: React.FC<TelegramLinkModalProps> = ({
  telegramCode,
  isLoading,
  error,
  onClose,
  onRegenerate,
}) => {
  const [copied, setCopied] = useState(false);

  const formatTimeRemaining = (expiresAt: string): string => {
    try {
      const expirationDate = new Date(expiresAt);
      return formatDistanceToNow(expirationDate, { addSuffix: true });
    } catch (e) {
      return 'unknown time';
    }
  };

  const linkCommand = telegramCode ? `/link ${telegramCode.code}` : '';
  const botUsername =
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || 'LoobAppBot';

  const copyCommand = async () => {
    if (!linkCommand) return;
    try {
      await navigator.clipboard.writeText(linkCommand);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      return;
    } catch {
      // Fall through to the legacy copy path when the Clipboard API is
      // unavailable (non-secure context / denied permission).
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = linkCommand;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Copy failed — the command stays visible so it can be typed by hand.
    }
  };

  return (
    <Modal
      title="Link Telegram Account"
      onClose={onClose}
      className="max-w-md w-full"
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
                <li>Open Telegram and search for <span className="font-semibold">@{botUsername}</span></li>
                <li>Start a conversation with the bot by sending <span className="font-semibold">/start</span></li>
                <li>
                  Send this command to the bot:
                  <div className="mt-2 flex items-center gap-2">
                    <code className="flex-1 bg-gray-800 border border-gray-700 rounded px-2 py-1 font-mono text-white select-all">
                      {linkCommand}
                    </code>
                    <button
                      type="button"
                      onClick={copyCommand}
                      className="text-xs px-2 py-1 rounded border border-gray-600 text-gray-300 hover:text-white hover:border-gray-400 transition-colors"
                    >
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </li>
                <li>Once linked, you&apos;ll receive a confirmation message in Telegram</li>
              </ol>
            </div>
            <div className="sticky bottom-0 bg-gray-900 pt-3 pb-1 flex gap-2">
              {onRegenerate && (
                <button
                  type="button"
                  className="base-button flex-1"
                  onClick={onRegenerate}
                >
                  Get a new code
                </button>
              )}
              <button
                type="button"
                className="base-button flex-1"
                onClick={onClose}
              >
                Done
              </button>
            </div>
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
