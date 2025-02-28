export function cn(...classes: (string | undefined | null | false)[]) {
    return classes.filter(Boolean).join(' ');
  }
  
  export function getButtonClasses({
    variant = 'primary',
    size = 'md',
    className = '',
  }: {
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
    size?: 'sm' | 'md' | 'lg';
    className?: string;
  }) {
    const { buttonBase, buttonVariants, buttonSizes } = require('../styles/components').default;
    return cn(
      buttonBase,
      buttonVariants[variant],
      buttonSizes[size],
      className
    );
  }
  
  export function getInputClasses({
    size = 'md',
    state,
    className = '',
  }: {
    size?: 'sm' | 'md' | 'lg';
    state?: 'error' | 'success';
    className?: string;
  }) {
    const { inputBase, inputSizes, inputStates } = require('../styles/components').default;
    return cn(
      inputBase,
      inputSizes[size],
      state && inputStates[state],
      className
    );
  }
  
  export function getModalClasses({
    className = '',
  }: {
    className?: string;
  }) {
    const { modalOverlay, modalContainer, modalTitle, modalContent } = require('../styles/components').default;
    return {
      overlay: cn(modalOverlay),
      container: cn(modalContainer, className),
      title: cn(modalTitle),
      content: cn(modalContent),
    };
  }
  
  export function getCardClasses({
    className = '',
  }: {
    className?: string;
  }) {
    const { cardBase, cardHeader, cardContent, cardFooter } = require('../styles/components').default;
    return {
      base: cn(cardBase, className),
      header: cn(cardHeader),
      content: cn(cardContent),
      footer: cn(cardFooter),
    };
  }
  
  export function getTagClasses({
    color = 'primary',
    className = '',
  }: {
    color?: 'primary' | 'secondary' | 'neutral';
    className?: string;
  }) {
    const { tagBase, tagColors } = require('../styles/components').default;
    return cn(
      tagBase,
      tagColors[color],
      className
    );
  } 