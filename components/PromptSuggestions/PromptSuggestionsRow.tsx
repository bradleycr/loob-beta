import { PromptSuggestionButton } from "./PromptSuggestionButton";
import { useGlobalState } from "../GlobalStateContext";
import { motion, AnimatePresence } from "framer-motion";
import React from 'react';
import { baseLoobCompanion, getCompanionById } from '@/lib/companions';

const defaultPrompts = baseLoobCompanion.prompts;

interface PromptSuggestionsRowProps {
  onPromptClick: (prompt: string) => void;
  hasMessages?: boolean;
}

const PromptSuggestionsRow: React.FC<PromptSuggestionsRowProps> = ({ onPromptClick, hasMessages = false }) => {
  const { activeCompanion } = useGlobalState();
  const activeId =
    typeof activeCompanion === 'string'
      ? activeCompanion
      : (activeCompanion as { id?: string } | null)?.id || null;
  const prompts = (activeId && getCompanionById(activeId)?.prompts) || defaultPrompts;

  return (
    <div className="chat-starters-wrap">
      {/* Regular prompt suggestions - only show when no messages */}
      <AnimatePresence>
        {!hasMessages && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="chat-starters-row"
          >
            {prompts.map((prompt, index) => (
              <PromptSuggestionButton
                key={`suggestion-${index}`}
                text={prompt}
                onClick={() => onPromptClick(prompt)}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export { PromptSuggestionsRow };
