import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/**/*.{js,ts,jsx,tsx,mdx}'
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#050507',
          900: '#07070A',
          850: '#0B0B10',
          800: '#111118',
          700: '#161620'
        },
        violet: {
          400: '#B06EFF',
          500: '#963DFF',
          600: '#7F22FE',
          700: '#6415D6'
        },
        ivory: {
          50: '#FDFCFA',
          100: '#FAF8F5',
          200: '#F3EFE8',
          300: '#E6E0D6',
          400: '#CFC7BA'
        },
        ink: {
          950: '#0E0D0B',
          900: '#141311',
          800: '#24221F',
          700: '#3D3A35',
          600: '#57534E',
          500: '#78716C'
        },
        terracotta: {
          50: '#F5EEFF',
          100: '#EAD8FF',
          500: '#963DFF',
          600: '#7F22FE',
          700: '#6415D6'
        },
        forest: {
          50: '#ECFDF3',
          100: '#D1FAE5',
          700: '#166534',
          800: '#14532D'
        },
        midnight: {
          950: '#050507',
          900: '#07070A',
          850: '#0B0B10',
          800: '#111118',
          750: '#161620',
          700: '#232332',
          600: '#2E2E42',
          500: '#52526B'
        }
      },
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      boxShadow: {
        paper: '0 1px 2px rgba(20, 19, 17, 0.04), 0 8px 24px -12px rgba(20, 19, 17, 0.08)',
        'paper-lg': '0 2px 4px rgba(20, 19, 17, 0.04), 0 20px 44px -16px rgba(20, 19, 17, 0.12)',
        'soft-card': '0 1px 2px rgba(20, 19, 17, 0.04), 0 10px 28px -12px rgba(20, 19, 17, 0.07)',
        'glow-violet': '0 0 32px rgba(150, 61, 255, 0.28)',
        'obsidian-lg': '0 24px 64px -20px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(255, 255, 255, 0.09)'
      }
    }
  },
  plugins: []
};

export default config;
