/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#070B12',
          900: '#0B111C',
          850: '#0F1726',
          800: '#131D30',
          700: '#1B2840',
        },
        cyanaccent: {
          400: '#38BDF8',
          500: '#22D3EE',
          600: '#0891B2',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        panel: '0 10px 30px -12px rgba(2, 6, 23, 0.8), inset 0 1px 0 0 rgba(148, 163, 184, 0.08)',
      },
    },
  },
  plugins: [],
};
