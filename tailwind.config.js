// Warm-only palette: cool Tailwind families resolve to Loob's ember, rose and stone ramps.
const colors = require('tailwindcss/colors');

const warmStone = colors.stone;
const warmEmber = colors.orange;
const warmRose = colors.rose;
const warmGreen = colors.emerald;

// Define default design tokens directly in the config
const defaultDesignTokens = {
  colors: {
    primary: '#ff8f9f',
    secondary: '#ff9d6e',
    accent: '#ffb07a',
    background: '#120b0d',
    text: '#fff8f2',
  },
  spacing: {},
  typography: {
    fontFamily: {
      sans: ['Inter', 'system-ui', 'sans-serif'],
    },
    fontSize: {},
  },
  shadows: {},
  borderRadius: {},
};

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        ...defaultDesignTokens.colors,
        // No cool families anywhere in the app.
        gray: warmStone,
        slate: warmStone,
        zinc: warmStone,
        neutral: warmStone,
        stone: warmStone,
        blue: warmEmber,
        sky: warmEmber,
        cyan: warmEmber,
        indigo: warmRose,
        purple: warmRose,
        violet: warmRose,
        fuchsia: warmRose,
        teal: warmGreen,
      },
      spacing: defaultDesignTokens.spacing,
      fontFamily: defaultDesignTokens.typography.fontFamily,
      fontSize: defaultDesignTokens.typography.fontSize,
      boxShadow: defaultDesignTokens.shadows,
      borderRadius: defaultDesignTokens.borderRadius,
      transitionProperty: {
        'DEFAULT': 'color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, filter, backdrop-filter',
      },
      transitionTimingFunction: {
        'DEFAULT': 'cubic-bezier(0.4, 0, 0.2, 1)',
      },
      transitionDuration: {
        'DEFAULT': '150ms',
        'slow': '300ms',
        'fast': '100ms',
      },
      // Mobile and PWA optimizations
      screens: {
        'xs': '320px',
        'sm': '640px',
        'md': '768px', 
        'lg': '1024px',
        'xl': '1280px',
        '2xl': '1536px',
      },
      height: {
        'screen-small': '100svh',
        'screen-large': '100lvh',
        'screen-dynamic': '100dvh',
      },
      minHeight: {
        'screen-small': '100svh',
        'screen-large': '100lvh',
        'screen-dynamic': '100dvh',
      },
      maxHeight: {
        'screen-small': '100svh',
        'screen-large': '100lvh',
        'screen-dynamic': '100dvh',
      },
      // Safe area insets for notched devices
      padding: {
        'safe-top': 'env(safe-area-inset-top)',
        'safe-right': 'env(safe-area-inset-right)',
        'safe-bottom': 'env(safe-area-inset-bottom)',
        'safe-left': 'env(safe-area-inset-left)',
      },
      // Touch-friendly utilities
      spacing: {
        'touch': '1rem', // Minimum size for touch targets
      }
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
    require('@tailwindcss/forms'),
    require('@tailwindcss/aspect-ratio'),
  ],
};
