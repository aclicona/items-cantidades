/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Puerto 3000: es el que usa `pac code run` para servir Code Apps en local.
export default defineConfig({
  plugins: [react()],
  server: { port: 3000, host: 'localhost' },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/domain/**', 'src/data/**', 'src/state/**'],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
