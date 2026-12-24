# Bellshot Bay: handoff

**State.** The map is in the game, selectable for practice and for online rooms, with the existing weapons, HUD, garage and audio. Built and tested. Owner playtest pending. Depot 07 is still the default and keeps its flat code path.

- Branch `feature/bellshot-bay`, worktree `D:\bang-kart-bellshot`, based on `origin/main` at `02f815a`. **Nothing is committed.**
- **Deploy the client and the server together.** Snapshots now carry height, so an old client cannot play on a new server, or the other way round.

## Run it

```
cd D:\bang-kart-bellshot
npm ci
npx vite --port 5174
```

Open `http://localhost:5174/` and pick the map on the menu, or go straight to `http://localhost:5174/?practice&map=bellshot-bay`.

## How it works

- `ArenaMap.relief` is optional and gives a map height: `over`, `height`, `slope`, `deck`. Maps without it stay flat.
- `src/shared/relief.ts` drives karts up ramps, off edges and under the deck, and holds the level rules: what counts as the same level, where mines and fire settle, and how rockets and bullets follow a ramp.
- `src/shared/maps.ts` lists the maps. An unknown ID falls back to Depot 07.
- Online, the host picks the map in the lobby. The server validates it and refuses changes during a match. Each room keeps its own map.
- The bell rings when the server confirms a pickup of the crate on the deck. Players who join late do not hear old rings.
- `src/shared/arenas/bellshot/layout.ts` is the single source for size and collision. `PLAN` scales the ground plan and `SIZE` scales heights and landmarks. The floor is now 180 by 122 m.
- `src/client/arenas/bellshot/` holds the art. The water is in `shore.ts`. It is a shader only and has no effect on driving.

## Title screen

`src/client/screens/title.ts` says where the kart waits on each map and which way rivals drive past. `lineup.ts` frames it, and `Screens.home` draws the words and map cards. The lobby and garage still use the depot. With reduced motion there are no rivals, camera sway or wipe.

## Tools

All need the game on port 5174, or `KART_URL`.

- `node bellshot-bay/capture.mjs` takes the pictures in `captures/`.
- `node bellshot-bay/mapCards.mjs` retakes the menu's map pictures.
- `node bellshot-bay/measure.mjs` compares frame times with Depot 07.

`e2e/maps.spec.ts` needs a server with test commands: `npm run dev`, or `KART_DEV_TOOLS=1 npm start`.

## Not verified

- Integrated graphics. The bay draws about 1.1 million triangles in its widest views.
- Play between two computers over the internet on this map.
- The owner's view of driving feel, balance and the bell sound.
