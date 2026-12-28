/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        charcoal: {
          950: '#0b0c10',
          900: '#101218',
          850: '#141720',
          800: '#191d28',
          750: '#1f2433',
          700: '#272d3f',
        },
        accent: {
          indigo: '#6366f1',
          violet: '#7c6cf6',
          blue: '#4f8df7',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
