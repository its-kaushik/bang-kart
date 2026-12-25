import { defineConfig } from 'vitest/config';
import { multiplayer, precompress } from './src/server/vitePlugin.ts';

export default defineConfig(({ isSsrBuild, command }) => ({
  // Which balance to try, for the page and the rooms of this dev server. See src/shared/balance.ts. A build always has the current one.
  define: { 'import.meta.env.KART_BALANCE': JSON.stringify((command === 'serve' && process.env.KART_BALANCE) || '') },
  // The dev server also runs the multiplayer rooms, and other devices on the same Wi-Fi can open it.
  server: { host: true, port: 5173, strictPort: true },
  plugins: isSsrBuild ? [] : [multiplayer(), precompress()],
  build: isSsrBuild ? { outDir: 'dist-server', target: 'node22', copyPublicDir: false } : { chunkSizeWarningLimit: 900 },
  // The longest simulations take 5 s on a laptop and up to 35 s on GitHub's machines.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 90_000 },
}));
