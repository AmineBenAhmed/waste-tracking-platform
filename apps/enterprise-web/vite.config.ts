import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const fromRoot = (path: string) => new URL(`../../${path}`, import.meta.url).pathname;

export default defineConfig({
  base: '/enterprise/',
  plugins: [react()],
  resolve: {
    alias: {
      '@wtp/ui': fromRoot('packages/ui/src/index.ts'),
      '@wtp/shared-types': fromRoot('packages/shared-types/src/index.ts'),
      '@wtp/shared-validation': fromRoot('packages/shared-validation/src/index.ts'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.tsx'],
  },
});
