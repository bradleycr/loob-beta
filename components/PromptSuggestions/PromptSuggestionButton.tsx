export const PromptSuggestionButton = ({ text, onClick }) => {
  return (
    <button
      onClick={onClick}
      type="button"
      className="prompt-suggestion-btn text-sm font-medium py-2 px-4 rounded-full
        bg-[#383b4e] border border-white/25 text-[#fff1e8]
        shadow-[0_4px_14px_rgba(0,0,0,0.3)]
        hover:bg-[#484c66] hover:border-[#ffb88c]/60 hover:text-white hover:-translate-y-0.5
        active:translate-y-0
        transition-all duration-200 ease-in-out
        focus:outline-none focus:ring-2 focus:ring-pink-200/50
        overflow-hidden whitespace-nowrap"
    >
      {text}
    </button>
  );
};

