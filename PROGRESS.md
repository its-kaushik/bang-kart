# Progress

Read this with `Kart_Arena_Claude_Code.md` before continuing.

## Status

- **Milestone 1, driving: built and tested. Waiting for the user's playtest and approval.**
- Milestones 2 to 5: not started. Do not start one until the user approves the one before it.

## Next action

1. Get playtest feedback on turning, braking and camera comfort. Tune in `src/shared/tuning.ts`.
2. After approval, build Milestone 2 only (solo combat).

## Architecture

- `src/shared/`: simulation with no DOM or Three.js (enforced by `tsconfig.shared.json`). The Milestone 3 server should import it unchanged.
  - `tuning.ts` all handling and camera numbers; `kart.ts` movement and wall response; `collision.ts` circle/box and 3D sight-line tests; `map.ts` Depot 07; `fixedLoop.ts` 60 Hz stepping.
- `src/client/`: reads simulation state and never changes it.
  - `main.ts` wiring and frame loop; `chaseCamera.ts`; `input.ts`; `arenaView.ts` arena visuals from `map.ts`; `kartView.ts`; `effects.ts` smoke, sparks, skid marks; `ui.ts` hint, menu, debug readout.
- `tests/` Vitest simulation tests; `e2e/` Playwright tests in installed Chrome.

Conventions: forward is `(sin yaw, cos yaw)` in `(x, z)`; steer +1 is right, which lowers yaw; yaw is never wrapped, so interpolation is safe. Solids are point-symmetric about the centre. Box `height` already feeds the camera sight-line test and can serve bombs and cover in Milestone 2.

Development only: `window.kartDev` (state, place, script, info) and `?fps=30`. Neither is in the production build.

## Decisions

- No server or WebSocket proxy yet: Milestone 1 does not need one. `npm run dev` should start both processes from Milestone 3.
- Space is reserved and does nothing until Milestone 2.
- Escape pauses solo practice. Online play must keep running (Milestone 3).
- After blur or a menu, a held key must be pressed again. This prevents stuck keys.
- `npm start` is Vite's preview server until the real server exists.
- Remote playtests use a temporary Cloudflare tunnel to the production build (see README). This is not the Milestone 5 hosting.
- Git: `main` on the private GitHub repo `its-kaushik/bang-kart`. The lockfile is committed.

## Tuning against the brief

Kept: top speed 22, reverse 8, about 1.8 s to top speed, about 0.7 s to brake, camera 6 m back and 3.5 m up. Added: camera pulls back 0.9 m and widens 8 degrees at top speed; slide angle is limited so the kart cannot spin; glancing wall hits turn the nose along the wall.

## Verified on 2026-12-24 (Apple M5, macOS, headless Chrome)

- 17 simulation tests and 8 browser tests pass; type check and production build pass.
- Scripted inputs end in an identical state at 30 and 60 rendered FPS.
- 1080p, pixel ratio 1: steady 60 FPS, 99th percentile 16.8 ms. About 580 FPS uncapped.
- JavaScript download about 161 kB gzipped, plus fonts.

## Not verified

- Feel. Automated checks cannot judge it.
- Real operating-system tab switching (tests send the browser events instead).
- Safari, Firefox, Windows, integrated graphics and high-density displays.

## Known issues

- Reversing hard against a tall container raises the camera to a steep view until there is room again.
- No sound. The brief does not ask for any in Milestone 1.
