/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans:    ['Geist', 'system-ui', 'sans-serif'],
        display: ['"Instrument Serif"', 'Georgia', 'serif'],
        mono:    ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        // Ops-center palette — deep navy, signal cyan, AF gold.
        ink: {
          50:  '#f1f5fb',
          100: '#e8eef9',
          200: '#cdd6e8',
          300: '#9aa6c4',
          400: '#5e6c8f',
          500: '#3e5180',
          600: '#1c2742',
          700: '#141d33',
          800: '#0d1424',
          900: '#070b15',
          950: '#050811',
        },
        signal: {
          50:  '#ecfeff',
          100: '#cffafe',
          200: '#a5f3fc',
          300: '#67e8f9',
          400: '#22d3ee',
          500: '#06b6d4',
          600: '#0891b2',
          700: '#0e7490',
        },
        gold: {
          400: '#fbbf24',
          500: '#f5b840',
          600: '#d97706',
        },
        // Kept "brand" alias pointing at signal to avoid touching everywhere.
        brand: {
          50:  '#ecfeff',
          100: '#cffafe',
          500: '#22d3ee',
          600: '#06b6d4',
          700: '#0891b2',
          900: '#164e63',
        },
      },
      boxShadow: {
        glow:   '0 0 0 1px rgba(34,211,238,0.35), 0 0 24px -4px rgba(34,211,238,0.45)',
        'glow-soft': '0 0 0 1px rgba(34,211,238,0.18), 0 0 18px -6px rgba(34,211,238,0.25)',
        ring:   '0 0 0 1px rgba(34,211,238,0.6)',
      },
      backgroundImage: {
        'grid-dot':
          'radial-gradient(rgba(148,163,200,0.08) 1px, transparent 1px)',
        'scanline':
          'repeating-linear-gradient(to bottom, rgba(34,211,238,0.05) 0 2px, transparent 2px 4px)',
        'hero-grad':
          'radial-gradient(at 20% 10%, rgba(34,211,238,0.18), transparent 55%), radial-gradient(at 80% 90%, rgba(245,184,64,0.10), transparent 50%), linear-gradient(180deg, #070b15 0%, #050811 100%)',
      },
      keyframes: {
        pulseDot: {
          '0%,100%': { boxShadow: '0 0 0 0 rgba(34,211,238,0.7)' },
          '70%':     { boxShadow: '0 0 0 10px rgba(34,211,238,0)' },
        },
        sweep: {
          '0%':   { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
        rise: {
          '0%':   { opacity: 0, transform: 'translateY(8px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
      },
      animation: {
        'pulse-dot': 'pulseDot 1.8s cubic-bezier(0.4,0,0.6,1) infinite',
        'sweep':     'sweep 2.4s linear infinite',
        'rise':      'rise 0.4s ease-out both',
      },
    },
  },
  plugins: [],
}
