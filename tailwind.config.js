/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['DM Sans', 'sans-serif'], display: ['Manrope', 'sans-serif'] },
      colors: { ink: '#14232b', mint: '#0d9488', canvas: '#f4f7f8' },
      boxShadow: { soft: '0 18px 55px rgba(24, 48, 58, .08)' }
    }
  },
  plugins: []
};
