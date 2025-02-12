import PromptSuggestionButton from "./PromptSuggestionButton";
import { useGlobalState } from "../GlobalStateContext";

const companionPrompts = {
  'logis': [
    "Help me plan an event layout",
    "Track equipment inventory",
    "Create a budget breakdown",
    "Optimize event schedule"
  ],
  'harmoni': [
    "I want to contribute to science",
    "Suggest music for the vibe",
    "Safety guidelines for the space",
    "Integration practices"
  ],
  'nexus': [
    "Find collaboration opportunities",
    "Share resources with others",
    "Map community connections",
    "Build decentralized networks"
  ],
  'base-loob': [
    "Show me around the app",
    "Discover new companions",
    "Learn about features",
    "Connect with community"
  ]
};

// Default prompts for anonymous users
const defaultPrompts = [
  "Show me around the app",
  "Find local events",
  "Learn about features",
  "Connect with community"
];

const PromptSuggestionRow = ({ onPromptClick }) => {
  const { activeCompanion, isAnonymous } = useGlobalState();
  
  const prompts = (!isAnonymous && activeCompanion?.id) 
    ? companionPrompts[activeCompanion.id] || defaultPrompts
    : defaultPrompts;
  
  return (
    <div className="flex flex-row flex-wrap items-center justify-center gap-3 py-6 px-2 opacity-90">
      {prompts.map((prompt, index) => (
        <PromptSuggestionButton
          key={`suggestion-${index}`}
          text={prompt}
          onClick={() => onPromptClick(prompt)}
        />
      ))}
    </div>
  );
};

export default PromptSuggestionRow;
