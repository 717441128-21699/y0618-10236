/** @type {import('tailwindcss').Config} */

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    container: {
      center: true,
    },
    extend: {
      colors: {
        ecg: {
          bg: '#0A0F1C',
          panel: '#0F172A',
          card: '#1E293B',
          border: '#334155',
          grid: '#1E293B',
          cyan: '#06B6D4',
          green: '#10B981',
          yellow: '#F59E0B',
          red: '#EF4444',
          purple: '#A855F7',
        }
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
        sans: ['"Noto Sans SC"', 'system-ui', 'sans-serif'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'scan': 'scan 2s linear infinite',
        'glow': 'glow 2s ease-in-out infinite alternate',
      },
      keyframes: {
        scan: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        glow: {
          '0%': { boxShadow: '0 0 5px #06B6D4' },
          '100%': { boxShadow: '0 0 20px #06B6D4, 0 0 30px #06B6D4' },
        },
      },
    },
  },
  plugins: [],
};
