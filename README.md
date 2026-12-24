# Kart Arena

A browser kart combat game. Solo combat practice is playable, including the first batch of special weapons (Phase 2B.1). The plan is in `Kart_Arena_Claude_Code.md`; current status is in `PROGRESS.md`.

Needs Node 22.12 or newer. Browser tests use an installed Google Chrome.

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Play at http://localhost:5173 with live reload and the debug readout |
| `npm run typecheck` | Type checks. `src/shared` is checked without browser types |
| `npm test` | Simulation tests |
| `npm run test:e2e` | Browser driving and combat tests (starts the dev server if needed) |
| `npm run build` | Type check and production build into `dist/` |
| `npm start` | Serve the production build at http://localhost:4173 |

Handling and camera numbers are all in `src/shared/tuning.ts`. Weapon, crate and health numbers are in `src/shared/combat/config.ts`. Add `?fps=30` to the dev URL to compare feel at a lower frame rate.

## Combat practice

Drive through a **?** crate to get a random weapon, then use it with **Space**. You carry one weapon at a time. Crates return after five seconds. Five dummies take damage, explode and come back. They only shoot when you ask them to.

**1** to **8** equip Rocket Launcher, Machine Gun, Grenade, Landmine, MKB Aag (flamethrower), Energy Shield, Gully Cricket and Jaldi Wahan Se Hato. **0** empties the slot. Add `?dummies=0` to the URL to drive without dummies. The practice panel (**P**) also sets up drills and has dummies fire rockets (**T**) and grenades (**G**) at you. Press **L** for the firing lane first. `PROGRESS.md` lists what to try. The shared link has all of this too.

## Garage

Press **Escape**, then **Garage** to look over your kart. Drag it, or use the left and right arrow keys. **Escape** goes back.

Choose any of 12 drivers and six kart bodies on the **Driver** and **Kart** tabs. Use the arrow keys to move between tiles and Enter or Space to select. The **Style** tab adds six hats, six wheel styles and six paint finishes, plus a primary and secondary colour for any paint. **None**, **Stock** and **Original** put each one back. **Try in practice** on any of the three tabs resumes the same run with your look. Back or Escape cancels the preview. Your look survives resets and respawns until you reload the page. Handling, health and hit areas are identical whatever you choose.

## Sound

Sound starts after your first key press or click. **Escape** opens volume, mute and streamer settings, with a separate slider for engines. Each kart body has its own engine: pick one in the Garage to hear it. **F8** opens a panel for playing every engine, recording and effect. Files and rights are listed in `ASSETS.md`.

## Browser test frame rate

If headless Chrome caps both test runs at 30 FPS, use `KART_UNCAPPED=1 npm run test:e2e -- --workers=3` to compare the game's 30 FPS cap with uncapped rendering.

## Share a playtest link

Run `npm run build`, then `npm start`, then in a second terminal `cloudflared tunnel --url http://127.0.0.1:4173`. Share the `trycloudflare.com` link it prints. The link is public, changes on every run and works only while both commands are running. Share the production build this way, never the dev server.

While that link is running, `npm run share` tests and rebuilds the game, which updates the same link. Players refresh to get it. If a test or type check fails, the link keeps the previous build.
