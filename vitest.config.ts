import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@shared/contracts': path.resolve(import.meta.dirname, './shared/contracts/index.ts'),
      '@shared/types': path.resolve(import.meta.dirname, './shared/types/index.ts'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/__tests__/**/*.test.tsx'],
    restoreMocks: true,
  },
});
