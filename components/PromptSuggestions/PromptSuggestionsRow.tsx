import { PromptSuggestionButton } from "./PromptSuggestionButton";
import { useGlobalState } from "../GlobalStateContext";
import { motion, AnimatePresence } from "framer-motion";
import React from 'react';

// Starter prompts are part of each companion's personality — see lib/companions.ts.
const companionPrompts: Record<string, string[]> = {
  logis: ['Draft a plan for my week', 'Help me organise a small gathering', 'What should I do first?'],
  harmoni: ["I'm new somewhere and feel awkward", 'Help me read the vibe of a group', 'I need a calmer evening'],
  ash: ['Where can I meet creative people here?', 'I want to find my people', 'How do I approach a new group?'],
  scout: ['Find resources for a project', 'Compare my options', 'Where do I start looking?'],
  nexus: ['Who should I meet for this idea?', 'Find collaborators for my project', 'How do I introduce these two people?'],
  civis: ['Help me frame a proposal', 'How should we decide this together?', 'Steelman the other side'],
};

const defaultPrompts = [
  "Who are you?",
  "Help me find my people",
  "What can I do here?"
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
    <div className="flex flex-col gap-4">
      {/* Regular prompt suggestions - only show when no messages */}
      <AnimatePresence>
        {!hasMessages && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="flex flex-row flex-wrap items-center justify-center gap-3 py-6 px-2 opacity-90"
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
