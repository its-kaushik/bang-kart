import { defineConfig } from '@playwright/test';

// Uses the installed Google Chrome, so no separate browser download is needed.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 6,
  timeout: 45_000,
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--use-angle=metal', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
});
