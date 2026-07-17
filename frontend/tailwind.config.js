/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        midnight: '#fafafa', // Light off-white background
        navy: '#f1f5f9', // slate-100
        'navy-light': '#e2e8f0', // slate-200
        indigo: '#6366f1',
        violet: '#4f46e5',
        'violet-bright': '#111827', // charcoal / black for primary buttons & text
        mint: '#10b981', // green for focusing
        'mint-dim': '#047857',
        amber: '#f59e0b', // orange for breaks
        rose: '#ef4444', // red for alerts
        'surface': '#ffffff', // white cards
        'surface-2': '#f3f4f6', // light gray input backgrounds / secondary surfaces
        'text-primary': '#111827', // dark slate-900 text
        'text-muted': '#6b7280', // slate-500 muted text
      },
      fontFamily: {
        display: ['DM Serif Display', 'Georgia', 'serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
        slideUp: { from: { opacity: 0, transform: 'translateY(12px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      },
    },
  },
  plugins: [],
};
