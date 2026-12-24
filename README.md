# Kart Arena

A browser kart combat game. Milestone 1.5 (art direction) is playable. The plan is in `Kart_Arena_Claude_Code.md`; current status is in `PROGRESS.md`.

Needs Node 22.12 or newer. Browser tests use an installed Google Chrome.

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Play at http://localhost:5173 with live reload and the debug readout |
| `npm run typecheck` | Type checks. `src/shared` is checked without browser types |
| `npm test` | Simulation tests |
| `npm run test:e2e` | Browser driving tests (starts the dev server if needed) |
| `npm run build` | Type check and production build into `dist/` |
| `npm start` | Serve the production build at http://localhost:4173 |

Handling and camera numbers are all in `src/shared/tuning.ts`. Add `?fps=30` to the dev URL to compare feel at a lower frame rate.

## Compare graphics

In development, press **F1** for original graphics or **F2** for cel shading (default). On some keyboards hold Fn too. The overlay shows the active mode and FPS. Production uses cel shading with the switch and overlay disabled.

[Compare three 1080p views](graphics-comparison/index.html) locally or open http://localhost:5173/graphics-comparison/index.html during development.

If headless Chrome caps both test runs at 30 FPS, use `KART_UNCAPPED=1 npm run test:e2e -- --workers=3` to compare the game's 30 FPS cap with uncapped rendering.

## Share a playtest link

Run `npm run build`, then `npm start`, then in a second terminal `cloudflared tunnel --url http://127.0.0.1:4173`. Share the `trycloudflare.com` link it prints. The link is public, changes on every run and works only while both commands are running. Share the production build this way, never the dev server.
