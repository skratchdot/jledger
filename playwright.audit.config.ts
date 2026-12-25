import { defineConfig } from '@playwright/test';
import config from './playwright.config';

export default defineConfig({
  testDir: './tests/audit',
  use: {
    ...config.use,
    baseURL: 'http://127.0.0.1:4317/',
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'node scripts/serve-static.mjs',
    env: { JLEDGER_TEST_BASE_PATH: '/' },
    url: 'http://127.0.0.1:4317/',
    reuseExistingServer: false,
  },
});
