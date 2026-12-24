import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['packages/core/src/**/*.test.ts'],
    setupFiles: ['./scripts/peggy-setup.mjs'],
    testTimeout: 10000,
  },
});
