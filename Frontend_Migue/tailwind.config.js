/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          50:  '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
        },
        dark: {
          bg:       '#1a1a1a',  // fondo principal — carbón
          surface:  '#111111',  // sidebar / header — negro profundo
          elevated: '#1e1e1e',  // tarjetas elevadas, modales
          input:    '#2a2a2a',  // inputs, selects, textareas
          border:   '#333333',  // bordes generales
          hover:    '#252525',  // hover en filas de tabla / nav items
          text:     '#f5f5f5',  // texto principal
          subtle:   '#d4d4d4',  // texto secundario
          muted:    '#8a8a8a',  // texto apagado / placeholders
        },
      },
      fontFamily: {
        sans: ['Barlow', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
