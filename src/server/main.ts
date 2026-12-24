import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import { attachGame, lanAddress, type Game } from './game';

/** Production: one process that serves the built game and runs every room. */
const port = Number(process.env.PORT) || 4173;
const host = process.env.HOST || '0.0.0.0';
const files = sirv(fileURLToPath(new URL('../dist', import.meta.url)), {
  gzip: true,
  setHeaders: (res, path) => {
    // Built files carry a hash in their name. The page itself must always be fresh.
    res.setHeader('Cache-Control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
  },
});

let game: Game;
const http = createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(game.stats()));
    return;
  }
  files(req, res, () => {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  });
});
game = attachGame(http, { dev: process.env.KART_DEV_TOOLS === '1' });
http.on('error', (error) => {
  console.error(error.message);
  process.exit(1);
});
http.listen(port, host, () => {
  const lan = lanAddress();
  console.log(`Kart Arena is running\n  This computer: http://localhost:${port}${lan ? `\n  Same Wi-Fi:    http://${lan}:${port}` : ''}`);
});

let closing = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(0), 3000).unref();
  void game.close().then(() => process.exit(0));
});
