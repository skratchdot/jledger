import { defineConfig } from 'oxlint';

export default defineConfig({
  categories: {
    correctness: 'error',
  },
  ignorePatterns: [
    '.agents/skills/**',
    '**/dist/**',
    '**/.tanstack/**',
    'packages/web/src/routeTree.gen.ts',
  ],
});
