/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { navy: { DEFAULT: '#0f2747', 700: '#173560', 900: '#0b1c35' }, brand: { DEFAULT: '#f97316', dark: '#ea6a0a' } }
    }
  },
  plugins: []
};
