import { PromptSuggestionButton } from "./PromptSuggestionButton";
import { useGlobalState } from "../GlobalStateContext";
import { motion, AnimatePresence } from "framer-motion";
import React from 'react';

// Starter prompts are part of each companion's personality — see lib/companions.ts.
const companionPrompts: Record<string, string[]> = {
  logis: ['Help me plan an event', 'Find gear and people for my event', 'Start a Loobricate with me'],
  harmoni: ['Help me plan a welcoming gathering', 'Find a space that feels right', 'Update my Loobricate'],
  ash: ['Help me plan a meetup', 'Find people and gear nearby', 'Add something to the Loobrary'],
  scout: ['Find something in the Loobrary', 'Find resources for my event', 'Add an item I can lend'],
  nexus: ['Find collaborators for my event', 'Find something in the Loobrary', 'Start a Loobricate with me'],
  civis: ['Plan a community event together', 'Find a space in the Loobrary', 'Update my Loobricate'],
};

const defaultPrompts = [
  "Plan an event",
  "Find something in the Loobrary",
  "Add something to the Loobrary"
];

interface PromptSuggestionsRowProps {
  onPromptClick: (prompt: string) => void;
  hasMessages?: boolean;
}

const PromptSuggestionsRow: React.FC<PromptSuggestionsRowProps> = ({ onPromptClick, hasMessages = false }) => {
  const { activeCompanion } = useGlobalState();
  const activeId = typeof activeCompanion === 'string' ? activeCompanion : null;
  const prompts = (activeId && companionPrompts[activeId]) || defaultPrompts;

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
