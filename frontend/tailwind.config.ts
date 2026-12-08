import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#111827',
          muted: '#6B7280',
          subtle: '#6B7280',
        },
        warm: {
          bg: '#FFFFFF',
          surface: '#FAFAFA',
          card: '#FFFFFF',
          border: '#E5E7EB',
          hover: '#F5F5F5',
        },
        tealaccent: {
          DEFAULT: '#0D9488',
          bright: '#14B8A6',
          dark: '#0F766E',
          emerald: '#10B981',
          amber: '#F59E0B',
          soft: '#CCFBF1',
        },
        night: {
          bg: '#0B0F0E',
          card: '#151A19',
          surface: '#151A19',
          border: '#26302E',
          hover: '#1E2624',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
