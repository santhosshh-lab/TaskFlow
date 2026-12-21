/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        obsidian: {
          950: '#09090b',
          900: '#0d0d10',
          850: '#111114',
          800: '#18181c',
          750: '#1f1f25',
        },
        navy: {
          50: '#18181b',
          100: '#27272a',
          200: '#3f3f46',
          300: '#71717a',
          400: '#a1a1aa',
          500: '#d4d4d8',
          600: '#e4e4e7',
          700: '#e4e4e7',
          800: '#f4f4f5',
          900: '#fafafa',
          950: '#09090b',
        },
        brand: {
          50: 'rgba(16, 185, 129, 0.08)',
          100: 'rgba(16, 185, 129, 0.14)',
          200: 'rgba(16, 185, 129, 0.25)',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#10b981',
          700: '#059669',
          800: '#047857',
          900: '#065f46',
        },
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(255, 255, 255, 0.03) inset, 0 1px 2px 0 rgba(0, 0, 0, 0.45)',
        elevated:
          '0 0 0 1px rgba(255, 255, 255, 0.04) inset, 0 12px 32px -8px rgba(0, 0, 0, 0.7)',
        glow: '0 0 24px -6px rgba(16, 185, 129, 0.35)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(6px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'slide-in-left': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        'popover-in': {
          '0%': { opacity: '0', transform: 'translateY(-4px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'subtle-pulse': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.2s ease-out both',
        'fade-up': 'fade-up 0.35s cubic-bezier(0.16, 1, 0.3, 1) both',
        'scale-in': 'scale-in 0.22s cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-in-left': 'slide-in-left 0.26s cubic-bezier(0.16, 1, 0.3, 1) both',
        'popover-in': 'popover-in 0.16s cubic-bezier(0.16, 1, 0.3, 1) both',
        'subtle-pulse': 'subtle-pulse 2.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
