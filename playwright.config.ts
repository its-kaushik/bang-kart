import { defineConfig } from '@playwright/test';

// Uses the installed Google Chrome, so no separate browser download is needed.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 6,
  timeout: 45_000,
  use: {
    // KART_URL=http://127.0.0.1:4173 tests the shared build instead.
    baseURL: process.env.KART_URL ?? 'http://localhost:5173',
    channel: 'chrome',
    viewport: { width: 1280, height: 720 },
    // Some headless sessions cap even an empty tab at 30 Hz.
    launchOptions: { args: [
      ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--ignore-gpu-blocklist',
      // Keeps the audio clock running on a machine whose sound output is asleep or missing.
      ...(process.env.KART_NO_SPEAKERS === '1' ? ['--disable-audio-output'] : []),
      ...(process.env.KART_UNCAPPED === '1' ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []),
    ] },
  },
  webServer: process.env.KART_URL ? undefined : { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
});
