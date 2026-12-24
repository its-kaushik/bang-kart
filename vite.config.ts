import { defineConfig } from 'vitest/config';
import { multiplayer, precompress } from './src/server/vitePlugin.ts';

export default defineConfig(({ isSsrBuild }) => ({
  // The dev server also runs the multiplayer rooms, and other devices on the same Wi-Fi can open it.
  server: { host: true, port: 5173, strictPort: true },
  plugins: isSsrBuild ? [] : [multiplayer(), precompress()],
  build: isSsrBuild ? { outDir: 'dist-server', target: 'node22', copyPublicDir: false } : { chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 20_000 },
}));
