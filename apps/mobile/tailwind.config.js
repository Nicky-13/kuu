/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      // Tailwind's default line-heights are tuned for Latin text and clip
      // Myanmar script's taller stacked consonants/vowel marks at the top.
      // Bumped every size to a ~1.55-1.7x ratio (vs. the ~1.2-1.5x default)
      // — applies to both languages since RN has no way to scope a Tailwind
      // utility's resolved value per-locale, but a bit more breathing room
      // on English text is a non-issue.
      fontSize: {
        xs: ['12px', { lineHeight: '22px' }],
        sm: ['14px', { lineHeight: '22px' }],
        base: ['16px', { lineHeight: '26px' }],
        lg: ['18px', { lineHeight: '29px' }],
        xl: ['20px', { lineHeight: '32px' }],
        '2xl': ['24px', { lineHeight: '38px' }],
        '3xl': ['30px', { lineHeight: '46px' }],
      },
      colors: {
        // Warm off-white page ground — white cards + soft shadows read as
        // raised against it, which is most of what makes the reference
        // designs feel less flat than pure white-on-white.
        cream: '#faf7f2',
        brand: {
          50: '#eef4fb',
          100: '#d6e6f7',
          200: '#aecdef',
          300: '#7eabe0',
          400: '#4c85cb',
          500: '#1d5aa8',
          600: '#154686',
          700: '#12386c',
          800: '#0f2c54',
          900: '#0b2140',
        },
      },
    },
  },
  plugins: [],
};
