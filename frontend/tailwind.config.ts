import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      // ─── Design Tokens ───────────────────────────────────────────
      colors: {
        // Primary: NVIDIA-inspired deep navy + electric green
        brand: {
          50:  '#e8fff0',
          100: '#c8ffd8',
          200: '#8dfdb3',
          300: '#4af987',
          400: '#1af464',
          500: '#76B900', // NVIDIA green
          600: '#5a9100',
          700: '#3d6600',
          800: '#254000',
          900: '#0f1f00',
        },
        // Background palette (dark mode first)
        dark: {
          50:  '#0a0e1a',
          100: '#0d1225',
          200: '#111827',
          300: '#1a2235',
          400: '#222d42',
          500: '#2d3a52',
          600: '#3d4d68',
          700: '#50627e',
          800: '#6b7a95',
          900: '#8c98b0',
        },
        // Accent
        accent: {
          cyan:   '#00d4ff',
          purple: '#7c3aed',
          orange: '#f97316',
          red:    '#ef4444',
        },
      },
      // ─── Typography ──────────────────────────────────────────────
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      // ─── Animation ───────────────────────────────────────────────
      animation: {
        'fade-in':       'fadeIn 0.5s ease-out',
        'slide-up':      'slideUp 0.4s ease-out',
        'pulse-slow':    'pulse 3s ease-in-out infinite',
        'glow':          'glow 2s ease-in-out infinite alternate',
        'shimmer':       'shimmer 2s linear infinite',
        'float':         'float 6s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%':   { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        glow: {
          '0%':   { boxShadow: '0 0 5px #76B90040' },
          '100%': { boxShadow: '0 0 20px #76B90080, 0 0 40px #76B90040' },
        },
        shimmer: {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%':       { transform: 'translateY(-10px)' },
        },
      },
      // ─── Background Images ───────────────────────────────────────
      backgroundImage: {
        'gradient-dark':    'linear-gradient(135deg, #0a0e1a 0%, #111827 50%, #0d1225 100%)',
        'gradient-brand':   'linear-gradient(135deg, #76B900 0%, #4af987 100%)',
        'gradient-card':    'linear-gradient(145deg, rgba(26,34,53,0.9) 0%, rgba(13,18,37,0.9) 100%)',
        'shimmer-effect':   'linear-gradient(90deg, transparent 0%, rgba(118,185,0,0.1) 50%, transparent 100%)',
        'grid-pattern':     "url(\"data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%2376B900' fill-opacity='0.03'%3E%3Cpath d='M0 0h1v40H0zM39 0h1v40h-1zM0 0v1h40V0zM0 39v1h40v-1z'/%3E%3C/g%3E%3C/svg%3E\")",
      },
      // ─── Border Radius ───────────────────────────────────────────
      borderRadius: {
        '2xl': '16px',
        '3xl': '24px',
      },
      // ─── Box Shadow ──────────────────────────────────────────────
      boxShadow: {
        'glow-green': '0 0 20px rgba(118, 185, 0, 0.3)',
        'glow-cyan':  '0 0 20px rgba(0, 212, 255, 0.3)',
        'card':       '0 4px 24px rgba(0, 0, 0, 0.4)',
        'card-hover': '0 8px 40px rgba(0, 0, 0, 0.6)',
      },
    },
  },
  plugins: [],
}

export default config
