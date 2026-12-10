import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@shared/contracts': path.resolve(import.meta.dirname, './shared/contracts/index.ts'),
      '@shared/types': path.resolve(import.meta.dirname, './shared/types/index.ts'),
    },
  },
  // Monaco et esbuild-wasm chargent leurs workers et wasm depuis le bundle.
  // FFmpeg est exclu de l'optimisation pour garder ses workers locaux.
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/core', 'monaco-editor'],
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 2400,
  },
});
