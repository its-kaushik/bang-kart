import type { Server } from 'node:http';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

/** Runs the rooms inside the dev server, so `npm run dev` starts both on one port. Restart it after changing src/server. */
export const multiplayer = (): Plugin => ({
  name: 'kart-multiplayer',
  apply: 'serve',
  async configureServer(server) {
    if (process.env.VITEST || !server.httpServer) return;
    const { attachGame } = await server.ssrLoadModule('/src/server/game.ts') as typeof import('./game');
    const game = attachGame(server.httpServer as Server, { dev: true });
    server.middlewares.use('/healthz', (_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(game.stats()));
    });
    const close = server.close.bind(server);
    server.close = async () => {
      await game.close();
      await close();
    };
  },
});

/** Leaves a .gz beside each text file, for hosts that do not compress. */
export const precompress = (): Plugin => ({
  name: 'kart-precompress',
  apply: 'build',
  async writeBundle({ dir }) {
    if (!dir) return;
    for (const file of await readdir(dir, { recursive: true })) {
      if (!/\.(js|css|html)$/.test(file)) continue;
      await writeFile(join(dir, `${file}.gz`), gzipSync(await readFile(join(dir, file)), { level: 9 }));
    }
  },
});
