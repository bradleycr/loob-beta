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
    const components = require('../styles/components').default;
    return cn(
      components.button.base,
      components.button[variant],
      components.button.sizes[size],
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
    const components = require('../styles/components').default;
    return cn(
      components.input.base,
      components.input.sizes[size],
      state && components.input.states[state],
      className
    );
  }
  
  export function getModalClasses({
    className = '',
  }: {
    className?: string;
  }) {
    const components = require('../styles/components').default;
    return {
      overlay: cn(components.modal.overlay),
      container: cn(components.modal.container, className),
      title: cn(components.modal.title),
      content: cn(components.modal.content),
    };
  }
  
  export function getCardClasses({
    className = '',
  }: {
    className?: string;
  }) {
    const components = require('../styles/components').default;
    return {
      base: cn(components.card.base, className),
      header: cn(components.card.header),
      content: cn(components.card.content),
      footer: cn(components.card.footer),
    };
  }
  
  export function getTagClasses({
    color = 'primary',
    className = '',
  }: {
    color?: 'primary' | 'secondary' | 'neutral';
    className?: string;
  }) {
    const components = require('../styles/components').default;
    return cn(
      components.tag.base,
      components.tag.colors[color],
      className
    );
  } 