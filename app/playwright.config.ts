import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end against the LOCAL stack only, on the built app: React's development mode runs effects twice and hides
 * mistakes the team would meet. A development server on 5174 can keep running. The tests sign in with the synthetic accounts that supabase/seed.sql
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
    baseURL: 'http://127.0.0.1:4174',
    trace: 'off',
    ...devices['Desktop Chrome'],
    launchOptions: { args: ['--no-sandbox'], ...(executablePath ? { executablePath } : {}) },
  },
  webServer: [
    {
      command: 'npm run build && npm run preview',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    // The Edge Function behind an invitation link. `supabase start` runs one too, but with an address of the database it cannot read.
    {
      command: 'npx --yes supabase@2.122.0 functions serve',
      cwd: '..',
      url: 'http://127.0.0.1:54331/functions/v1/_internal/health',
      reuseExistingServer: true,
      gracefulShutdown: { signal: 'SIGINT', timeout: 10_000 },
      timeout: 60_000,
    },
  ],
});
