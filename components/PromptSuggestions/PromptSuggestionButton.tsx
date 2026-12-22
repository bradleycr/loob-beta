export const PromptSuggestionButton = ({ text, onClick }) => {
  return (
    <button
      onClick={onClick}
      type="button"
      className="prompt-suggestion-btn text-sm font-medium py-2 px-4 rounded-full
        bg-white/[0.055] border border-white/12 text-[#ffeef2]
        hover:bg-white/[0.1] hover:border-[#ffb88c]/55 hover:text-white
        active:translate-y-px
        transition-all duration-200 ease-in-out
        focus:outline-none focus:ring-2 focus:ring-pink-200/50
        whitespace-nowrap"
    >
      {text}
    </button>
  );
};

