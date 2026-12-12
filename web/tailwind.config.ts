import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        velvet: {
          950: '#0b0a16',
          900: '#121024',
          800: '#1e1b3a',
          700: '#2d2954',
        },
        mahogany: {
          950: '#26120c',
          900: '#3b1c14',
          800: '#4a251b',
          700: '#6b3524',
          600: '#8a4832',
        },
        brass: {
          600: '#9e6f23',
          500: '#c8923a',
          400: '#e6b85c',
          300: '#f6d465',
          200: '#fff2b2',
        },
        parchment: {
          100: '#fbf3df',
          200: '#eddcb8',
          300: '#cbb58b',
        },
        logic: {
          400: '#3bf2ff',
          200: '#d6ffff',
        },
        crimson: {
          600: '#cc1b3d',
          500: '#ff2e54',
          300: '#ff9eb0',
        },
        rarity: {
          common: '#a8b0ba',
          uncommon: '#3ed47a',
          rare: '#3b8bff',
          arcane: '#b05cff',
          mythic: '#ffb82e',
        },
      },
      fontFamily: {
        pixel: ['"Press Start 2P"', 'ui-monospace', 'monospace'],
        mono: ['"VT323"', '"JetBrains Mono"', 'ui-monospace', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      maxHeight: {
        stage: '38dvh',
      },
    },
  },
  plugins: [
    plugin(({ addUtilities }) => {
      addUtilities({
        '.pixelated': {
          'image-rendering': 'pixelated',
        },
      });
    }),
  ],
};

export default config;
