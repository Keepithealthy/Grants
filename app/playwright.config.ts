import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end against the LOCAL stack only. The tests sign in with the synthetic accounts that supabase/seed.sql
 * creates, so `supabase db reset` is all the setup they need.
 *
 * PLAYWRIGHT_CHROMIUM_PATH lets a machine point at a Chromium it already has instead of downloading one.
 */
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5174',
    trace: 'off',
    ...devices['Desktop Chrome'],
    launchOptions: { args: ['--no-sandbox'], ...(executablePath ? { executablePath } : {}) },
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
