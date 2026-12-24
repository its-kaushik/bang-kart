# Progress

Read this with `Kart_Arena_Claude_Code.md` before continuing.

## Status

- **Milestone 1, driving: built and tested. Waiting for the user's playtest and approval.**
- **Milestone 1.5, art direction: implemented and awaiting visual review.**
- Milestones 2 to 5: not started. Do not start one until the user approves the one before it.

## Next action

1. Review [the matched screenshots](graphics-comparison/index.html) and drive with F1 (original) and F2 (cel-shaded, default) in `npm run dev`.
2. Confirm the look and driving feel before advancing. The requested graphics-reference.png was unavailable, so the art pass follows the written Option B description.

## Milestone 1.5 verification (2026-12-24)

- No handling, camera, collision or map changes. The same scene, animated kart, effects and chase camera remain live across switches. `src/client/cel.ts` caches toon materials and outline hulls. Production uses the cel look only.
- Type check, build, 17 simulation tests, production driving smoke test and comparison viewer passed. Verified three paired 1920 × 1080 screenshots with the game paused and camera state unchanged.
- Apple M5, macOS, headless Chrome via Metal, one kart, 1080p at pixel ratio 1. Default Chrome limited both looks and a blank page to about 30 FPS. Eight of nine browser tests passed under that limit. The high-rate assertion failed.
- With Chrome's limiter and GPU vsync disabled, all nine browser tests passed. The capped and uncapped drives ended identically at tick 360. Repeated switching kept warmed geometry and texture counts stable.
- Separate six-second uncapped drives averaged 580 FPS original and 642 FPS cel-shaded, with 99th percentile frame intervals of 4.6 and 3.5 ms respectively. At spawn the renderer reported 46 vs 63 calls. These are local throughput measurements. Sustained 60 Hz presentation on other laptops remains unverified.
- JavaScript bundle about 163.5 kB gzipped, plus fonts. No external art assets added.

## Playtest fixes (2026-12-24)

- Kart stalled after reversing into a container: cancelling backward speed used the whole tick, so steering could hold it at zero for seconds. The rest of the tick now accelerates (`kart.ts`, `drive`).
- Camera entered containers: its closest spot is now inside the kart's own footprint, and smoothing can no longer carry it into a solid (`chaseCamera.ts`). Tuning: `minDistance` 1.3 to 0.65, `closeHeight` 5 to 4.6, `restoreRate` 2.6 to 3.5, new `hardClearance` and `closeLook`.
- `tests/recovery.test.ts` covers both across 306 reversing scenarios.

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

## Milestone 1 baseline verified on 2026-12-24 (Apple M5, macOS, headless Chrome)

- 17 simulation tests and 8 browser tests pass; type check and production build pass.
- Scripted inputs end in an identical state at 30 and 60 rendered FPS.
- 1080p, pixel ratio 1: steady 60 FPS, 99th percentile 16.8 ms. About 580 FPS uncapped.
- JavaScript download about 161 kB gzipped, plus fonts.

## Not verified

- Feel. Automated checks cannot judge it.
- Real operating-system tab switching (tests send the browser events instead).
- Safari, Firefox, Windows, integrated graphics and high-density displays.

## Known issues

- Backed right up against a container, the camera looks steeply down until there is room again. It no longer enters the container.
- No sound. The brief does not ask for any in Milestone 1.
