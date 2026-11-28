export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#153F78',
        'navy-dark': '#0B2447',
        'navy-soft': '#E5EFFB',
        moss: '#3E8A5C',
        'moss-dark': '#2F6B47',
        'moss-soft': '#E3F5E9',
        rose: {
          50: '#FFF0EA',
          100: '#FFE1D6',
          200: '#F8C4B4',
          600: '#CE5A42',
          700: '#B23F2E',
        },
        slate: {
          50: '#F5F9FE',
          100: '#E9F1F8',
          200: '#D5E4F2',
          300: '#B4CBE2',
          400: '#7D98B8',
          500: '#54768D',
          600: '#3E5E77',
          700: '#2F4A61',
          800: '#1F3648',
          900: '#0B2447',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 32px -20px rgba(15, 23, 42, 0.22)',
        lift: '0 18px 45px -28px rgba(15, 23, 42, 0.42)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
    },
  },
  plugins: [],
}
