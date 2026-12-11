/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        maroon: {
          50: '#fdf2f4',
          100: '#fbe6ea',
          200: '#f7d0d8',
          300: '#f0a8b8',
          400: '#e67591',
          500: '#d7476d',
          600: '#b8254d',
          700: '#9c173c',
          800: '#800020',
          900: '#6b001b',
          950: '#3f000d'
        },
        cream: {
          50: '#FFFCF7',
          100: '#FFF8ED',
          200: '#FDEFD9',
          300: '#FADDB5'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Gujarati', 'system-ui', 'sans-serif'],
        gujarati: ['Noto Sans Gujarati', 'Inter', 'sans-serif']
      }
    }
  },
  plugins: []
};
