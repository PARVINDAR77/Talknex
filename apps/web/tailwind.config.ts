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
          50: '#FDF0EC',
          100: '#FBE0D7',
          500: '#D94E28',
          600: '#BF3F1D',
          700: '#9B3216'
        },
        forest: {
          50: '#ECFDF3',
          100: '#D1FAE5',
          700: '#166534',
          800: '#14532D'
        },
        // Retained solely for Super Admin dark console backwards compatibility
        midnight: {
          950: '#09090B',
          900: '#111113',
          850: '#161619',
          800: '#1C1C21',
          750: '#232329',
          700: '#2C2C34',
          600: '#3B3B45',
          500: '#52525E'
        }
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'Times New Roman', 'serif'],
        sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      boxShadow: {
        paper: '0 1px 2px rgba(20, 19, 17, 0.04), 0 8px 24px -12px rgba(20, 19, 17, 0.08)',
        'paper-lg': '0 2px 4px rgba(20, 19, 17, 0.04), 0 20px 44px -16px rgba(20, 19, 17, 0.12)',
        'soft-card': '0 1px 2px rgba(20, 19, 17, 0.04), 0 10px 28px -12px rgba(20, 19, 17, 0.07)'
      }
    }
  },
  plugins: []
};

export default config;
