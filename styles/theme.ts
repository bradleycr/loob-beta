// Modern design system tokens
export const theme = {
  colors: {
    // Surface colors
    surface: {
      primary: 'var(--surface-primary, rgba(23, 23, 23, 0.98))',
      secondary: 'var(--surface-secondary, rgba(32, 32, 32, 0.95))',
      overlay: 'var(--surface-overlay, rgba(0, 0, 0, 0.85))',
    },
    // Brand colors with modern pastels
    brand: {
      peach: {
        light: '#FFE5D9',
        DEFAULT: '#FFB5A7',
        dark: '#FF8C7E',
      },
      rose: {
        light: '#FCD5CE',
        DEFAULT: '#F9A8B9',
        dark: '#F48BA2',
      },
    },
    // Semantic colors
    text: {
      primary: 'var(--text-primary, rgba(255, 255, 255, 0.95))',
      secondary: 'var(--text-secondary, rgba(255, 255, 255, 0.7))',
      tertiary: 'var(--text-tertiary, rgba(255, 255, 255, 0.5))',
    },
    border: {
      light: 'var(--border-light, rgba(255, 255, 255, 0.08))',
      DEFAULT: 'var(--border-default, rgba(255, 255, 255, 0.12))',
      strong: 'var(--border-strong, rgba(255, 255, 255, 0.16))',
    },
  },
  effects: {
    blur: {
      sm: 'blur(8px)',
      DEFAULT: 'blur(12px)',
      lg: 'blur(16px)',
    },
    glow: {
      sm: '0 2px 8px rgba(255, 181, 167, 0.2)',
      DEFAULT: '0 4px 12px rgba(255, 181, 167, 0.3)',
      lg: '0 8px 16px rgba(255, 181, 167, 0.4)',
    },
  },
  spacing: {
    xs: '0.5rem',
    sm: '0.75rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
  },
  radii: {
    sm: '0.375rem',
    DEFAULT: '0.5rem',
    lg: '0.75rem',
    xl: '1rem',
    full: '9999px',
  },
};

// Modern glass effect with better contrast and readability
export const createGlassEffect = (intensity: 'light' | 'medium' | 'heavy' = 'medium') => {
  const alphaMap = {
    light: { bg: 0.3, border: 0.08 },
    medium: { bg: 0.5, border: 0.12 },
    heavy: { bg: 0.7, border: 0.16 },
  };

  return {
    backgroundColor: `rgba(23, 23, 23, ${alphaMap[intensity].bg})`,
    backdropFilter: `${theme.effects.blur.DEFAULT} saturate(180%)`,
    WebkitBackdropFilter: `${theme.effects.blur.DEFAULT} saturate(180%)`,
    borderRadius: theme.radii.lg,
    border: `1px solid rgba(255, 255, 255, ${alphaMap[intensity].border})`,
    boxShadow: theme.effects.glow.DEFAULT,
  };
};

// Modern component styles
export const componentStyles = {
  modal: {
    overlay: `
      absolute inset-0 
      bg-[#121212]/95
      flex items-center justify-center 
      z-10
    `,
    container: `
      relative
      bg-[#1a1a1a]
      border border-[#2a2a2a]
      rounded-xl
      p-6 
      max-w-md w-full mx-4
      text-[#e5e5e5]
      shadow-xl
      z-20
    `,
    header: `
      text-2xl font-medium mb-6
      text-[#e5e5e5]
    `,
    content: `
      text-[#a3a3a3]
      space-y-4
    `,
  },
  button: {
    base: `
      inline-flex items-center justify-center
      px-6 py-3
      rounded-lg
      font-medium
      transition-all duration-200
      bg-[#2a2a2a]
      hover:bg-[#333333]
      text-[#e5e5e5]
      border border-[#404040]
      min-h-[2.75rem]
    `,
  },
  input: {
    base: `
      w-full
      bg-[#1a1a1a]
      text-[#e5e5e5]
      border border-[#2a2a2a]
      rounded-lg
      px-4
      min-h-[44px]
      transition-all duration-200
      focus:border-[#404040]
      focus:outline-none
      placeholder:text-[#666666]
    `,
  },
};

export default theme; 