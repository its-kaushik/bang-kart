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
    // Some headless sessions cap even an empty tab at 30 Hz.
    launchOptions: { args: [
      '--use-angle=metal', '--ignore-gpu-blocklist',
      ...(process.env.KART_UNCAPPED === '1' ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []),
    ] },
  },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
});
