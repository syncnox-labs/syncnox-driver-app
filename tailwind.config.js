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
          DEFAULT: '#30D158',
          dark: '#1C1C1E',
          light: '#30D158',
        },
        brand: {
          green: '#30D158',
          'green-dark': '#28B14C',
          'green-muted': 'rgba(48,209,88,0.30)',
        },
        bg: {
          deep: '#000000',
          mid: '#1C1C1E',
          card: '#1C1C1E',
          input: '#1C1C1E',
          'input-focus': '#2C2C2E',
        },
        border: {
          subtle: 'rgba(255,255,255,0.08)',
          focus: '#30D158',
        },
        text: {
          primary: '#FFFFFF',
          secondary: '#98989F',
          muted: 'rgba(255,255,255,0.40)',
        },
        error: '#FF453A',
        warning: '#FF9F0A',
      },
      fontFamily: {
        // The platform's own typeface: San Francisco on iPhone, Roboto on Android.
        sans: ['-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'SF Pro Display', 'Helvetica Neue', 'Roboto', 'System', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
