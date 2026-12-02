/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
    './hooks/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Syncnox brand — from theme.config.ts + logo SVG
        primary: {
          DEFAULT: '#5EC299',
          dark: '#131A16',
          light: '#5EC299',
        },
        brand: {
          green: '#5EC299',
          'green-dark': '#4AB087',
          'green-muted': 'rgba(94,194,153,0.30)',
        },
        bg: {
          deep: '#0A0E0C',
          mid: '#131A16',
          card: '#131A16',
          input: '#131A16',
          'input-focus': '#1B2420',
        },
        border: {
          subtle: 'rgba(255,255,255,0.08)',
          focus: '#5EC299',
        },
        text: {
          primary: '#F2F5F3',
          secondary: '#9AA6A0',
          muted: 'rgba(255,255,255,0.40)',
        },
        error: '#F2726E',
        warning: '#F2B84B',
      },
      fontFamily: {
        sans: ['Inter', 'System'],
      },
    },
  },
  plugins: [],
};
