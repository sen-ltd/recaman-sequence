import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/portfolio/recaman-sequence/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  test: {
    testTimeout: 120000,
  },
});
