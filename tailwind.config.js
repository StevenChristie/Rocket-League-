/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Rocket League-inspired palette
        rl: {
          orange: '#F58220',
          orangeLight: '#FFB14A',
          blue: '#00BFFF',
          blueLight: '#5BD8FF',
          navy: '#0A1628',
          navyDeep: '#050B17',
          surface: '#0F1E33',
          card: '#142B49',
          gold: '#FFD24A',
        },
        rank: {
          bronze: '#A45A2A',
          silver: '#B8C4CC',
          gold: '#FFC847',
          platinum: '#7DD8E0',
          diamond: '#5AB1FF',
          champion: '#A86BFF',
          gc: '#FF5C5C',
          ssl: '#F5F5F5',
        },
      },
      fontFamily: {
        display: ['"Orbitron"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(245, 130, 32, 0.45)',
        glowBlue: '0 0 24px rgba(0, 191, 255, 0.45)',
        card: '0 10px 30px -12px rgba(0, 0, 0, 0.6)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-1000px 0' },
          '100%': { backgroundPosition: '1000px 0' },
        },
        floatUp: {
          '0%': { transform: 'translateY(8px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 20px rgba(245, 130, 32, 0.3)' },
          '50%': { boxShadow: '0 0 40px rgba(245, 130, 32, 0.7)' },
        },
      },
      animation: {
        shimmer: 'shimmer 2s linear infinite',
        floatUp: 'floatUp 0.4s ease-out forwards',
        pulseGlow: 'pulseGlow 2.5s ease-in-out infinite',
      },
      backgroundImage: {
        'grid-pattern':
          "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
      },
    },
  },
  plugins: [],
};
