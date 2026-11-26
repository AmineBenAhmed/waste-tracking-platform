module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          800: '#0f2138',
          900: '#0a1728',
        },
      },
    },
  },
  plugins: [],
};
