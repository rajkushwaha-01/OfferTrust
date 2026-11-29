/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        background: '#FFFFFF',
        surface: '#FAFAFA',
        'surface-hover': '#F4F4F5',
        ink: '#171717',
        muted: '#737373',
        border: '#E5E5E5',
        accent: {
          DEFAULT: '#F97316',
          hover: '#EA580C',
          soft: '#FFF7ED',
        },
        status: {
          verified: '#16A34A',
          pending: '#D97706',
          rejected: '#DC2626',
          expired: '#6B7280',
        },
      },
      borderRadius: {
        DEFAULT: '4px',
        sm: '2px',
        md: '4px',
        lg: '6px',
      },
    },
  },
  plugins: [],
};
