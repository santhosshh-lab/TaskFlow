/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          '"JetBrains Mono"',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        surface: {
          DEFAULT: '#ffffff',
          subtle: '#f8f9fa',
          rail: '#f7f7f8',
          muted: '#f4f4f5',
        },
        line: {
          DEFAULT: '#e4e4e7',
          subtle: '#ececee',
          strong: '#d4d4d8',
        },
        ink: {
          DEFAULT: '#18181b',
          secondary: '#52525b',
          muted: '#71717a',
          subtle: '#a1a1aa',
        },
        accent: {
          DEFAULT: '#2563eb',
          hover: '#1d4ed8',
          subtle: '#eff6ff',
          border: '#bfdbfe',
        },
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgba(0, 0, 0, 0.03)',
        popover: '0 4px 16px -2px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(24, 24, 27, 0.06)',
        modal: '0 16px 40px -8px rgba(0, 0, 0, 0.14), 0 0 0 1px rgba(24, 24, 27, 0.06)',
      },
    },
  },
  plugins: [],
};
