import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: { port: 5173, strictPort: true },
  // Lets a Cloudflare quick tunnel serve the production build for remote playtests.
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, allowedHosts: ['.trycloudflare.com'] },
  build: { chunkSizeWarningLimit: 800 },
  test: { include: ['tests/**/*.test.ts'] },
});
