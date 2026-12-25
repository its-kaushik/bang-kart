# Build 04 · Jump, double jump and flips · Presentation handoff

Branch `feature/phase-3b-04-presentation`, worktree `kart-3b04-view`, based on `117989f`. Nothing is committed, pushed or deployed. Not owner-approved.

> **Integrated.** `connect.patch` is already applied on `feature/phase-3b-04-integration`. Do not apply it again. The patch, the preview page, its render script and `implemented/` were left out of the commit. W and the rib camera under Known have since changed: see `PROGRESS.md`.

## Integrate

1. Combine this branch with `feature/phase-3b-04-rules`. No file is changed by both.
2. Run `git apply phase-3b4/connect.patch`. It makes `air/view.ts` use `flipOf` and `FLIP` instead of reading the fields loosely, makes `CombatView.floor` use `groundBelow` so shadows, dust and the landing ring also lie on container roofs, and adds `e2e/airView.spec.ts` and `tests/jumpCamera.test.ts`.
3. Do not also wire the `jump`, `flip` and `land` events. Effects and sound come from kart state (`AirWatch`), so a correction cannot repeat them. Wiring the events would play everything twice.
4. Run the full suites and the production build, then update `PROGRESS.md` and the README controls. `main.ts` needs no change.

## What it shows

| Moment | Look | Sound (all borrowed) |
| --- | --- | --- |
| Jump | Springs dip and stretch, tyres flatten, wheel dust, ring on the ground | `grenade_throw`, `metal_tap` |
| Double jump | Mint ring, flat star and sparks downwards, no dust | `grenade_throw` higher, `shield_on` |
| Front flip, backflip | Full turn, yellow or blue wind strokes. The backflip floats up to 0.34 m above the real path | `swing`, quick or low |
| Barrel rolls | Full turn, mint strokes, mirrored left and right | `swing`, higher |
| Landing | Springs, dust, grit, ring, camera nod and shake, all by fall speed. Nothing below 2.2 m/s | `wall_light`, or `bump` and `wall_heavy` |

- Kart, driver, hat and wheels turn as one about a point 0.75 m up. The turn follows the rules' progress. Cut short, it finishes quickly, or goes back if it had barely begun. Near the ground the kart is lifted just enough not to cut into it.
- Bodies: Ruckus has long soft springs, Viper is short and stiff, Phantom sinks and floats with cyan pads, Checkout shakes its castors and basket, Bunker sinks into its belts without a bounce.
- Camera: never rolls. Climbs 60% of a jump, on both maps, and less where a roof hangs over it. Keeps its heading in a flip. Up to 2 degrees wider in the air.
- Shadow under every kart. A thin ring for your own only, clipped to the deck or roof it lies on.
- HUD: `Q Jump or flip` under the kart, only in the air. Crossed out for half a second once used.
- Help: two new rows in Practice and online. Below 660 px of height the Practice card is more compact, because it would have covered the Practice panel.
- Reduced motion: smaller springs, fewer particles, no wind, no camera nod or widening. Flips still turn.
- Rivals: jump sounds within 22 m, quieter, at most five of a kind per second.

## Checked

- This branch: type checks for client, shared, server and the preview page. 1077 focused unit tests, 59 of them new.
- Rules + this branch + patch, in a scratch copy: type checks, the air and Bay camera tests, and 4 browser tests: every move with real keys on Depot 07, jumps on and under the ship, help layout at 1440x900, 1280x720, 1024x640 and 1024x576, and two online clients who each see and hear a jump and a flip once.
- Camera with the real rules: 48 runs of six seconds jumping over and under the ship. Outside the ribs described below, it is never inside a solid and never moves more than 0.45 m up or down in a frame.
- Eight karts at 1920x1080 on this laptop, mean / p95 frame work in the preview: driving 5.1 to 5.9 / 6.9 to 7.3 ms, all jumping 6.0 / 7.0 ms, with 8 more draw calls.
- Pictures and a clip (`jump-fixture.mp4`) in `implemented/`, made from fixture values, not live play.

Not run: full unit, network and browser suites, production build, `npm run share`. Not checked: how the sounds are heard by ear, a slow connection in the browser, slower laptops, the online help card at small sizes, or feel over a real match.

## Known

- Right under the low ribs at both ends of the underpass the camera can sit inside a rib or step 1.1 m. The old camera does the same there without any jump, so driving there is unchanged.
- W counts as a direction in the rules, so Q again with W held is a front flip. A plain double jump means letting go of W. The help does not spell this out.

## Recordings still wanted

Take-off, double jump, front flip, backflip, barrel roll, light and heavy landing, hover landing, belt landing, and a wind loop for the air (now the driving wind, a little louder). Keys are in `audio/airSounds.ts`. The F8 panel plays them all.

## Preview

`npx vite --port 5185`, then open `/phase-3b4/preview.html`. Pictures again: `KART_URL=http://localhost:5185 node phase-3b4/render.mjs`. The fixture is `tests/airFixture.ts`. The game never imports it.
