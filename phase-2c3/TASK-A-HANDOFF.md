# Depot 07 · Phase 2C.3 · Task A

Graphics on `main`, based on `15b44ca`. The six cosmetic bodies are available in the same checkout. No commit was made. Task B has not started. The existing Garage and practice still use Apex.

## Review the renders

These are headless Chrome captures of the actual Three.js models with Depot 07 lighting, shadows and ink. Each sheet holds the camera fixed across models. Rear shots crop the real stationary chase projection. The only overlays are labels and gutters.

| Subjects | Views |
| --- | --- |
| Rookie in all six | [Front three-quarter](implemented/front.png) · [Head-on](implemented/straight.png) · [Rear chase](implemented/rear.png) · [Side](implemented/side.png) |
| Five requested fit checks alongside Rookie | [Front](implemented/focus-front.png) · [Rear](implemented/focus-rear.png) |
| All 72 combinations in driver roster order | [Front](implemented/all-front.png) · [Rear](implemented/all-rear.png) |

I reviewed both full sheets and the larger views. Shark clears Viper's deck, Banana sits ahead of the cage, Monitor Head's face and hands remain visible inside Checkout, Goldfish's bowl sits above Phantom and Alien's antennae clear Bunker's stacks. The Apex hoop and beacon still obscure some rear head detail. Ruckus's crossbar also passes across the rear silhouette, with the spare below it. These are viewing occlusions. I saw no obvious driver intersections in the sampled poses. The side view exposed a Viper rear panel covering part of its wheel, which I reshaped before the final captures.

To reproduce, run `npm run dev -- --host 127.0.0.1` in the repo and `node phase-2c3/render.mjs` in another terminal. The latter uses installed Chrome, defaults to `http://127.0.0.1:5173` and accepts `KART_URL` for a different development endpoint. Open [the private preview](http://127.0.0.1:5173/phase-2c3/review.html) for the three-quarter sheet. The static production build excludes this HTML, the script, the screenshots and the four references.

## Files needed for B

In another checkout, bring over the modified `src/client/kartView.ts` and **all nine files** in `src/client/bodies/` together. A worktree at the base commit alone will lack these edits.

- `index.ts` exports the ordered `BODIES` entries, `BodyId` and `findBody(id?)`. Entries have `id`, `name` and `create(paint, accent)`. The old Garage markup had names and SVGs, with `kart` as Apex's picture key. IDs follow the lowercase names in that order.
- `parts.ts` holds shared paint, mesh cache, wheel pivots, shell and running gear. `model.ts` batches and caches the new designs, reusing the existing `drivers/sculpt.ts` geometry helpers.
- `apex.ts` contains the original Apex geometry, paint, plate, beacon and wheels extracted from KartView. The other five builders are `viper.ts`, `ruckus.ts`, `phantom.ts`, `checkout.ts` and `bunker.ts`. No new assets or dependencies are required.
- Bring `tests/bodies.test.ts` for verification and `phase-2c3/review.html`, `phase-2c3/render.mjs` and `phase-2c3/implemented/` for visual comparisons. No production module imports the review tooling.

## Use the existing KartView

```ts
import { KartView } from './kartView';

// Only when constructing a new view. Existing callers can omit the fourth argument.
const kart = new KartView(0xd9402b, graphics, 0xff3024, 'checkout');
scene.add(kart.root);
kart.setDriver('capybara');
kart.setBody('bunker');       // Keeps the selected driver and weapon mount.
kart.setDriver('goldfish');   // Keeps Bunker.
kart.update(shown, input, dt, time);  // Existing frame loop, seconds.
kart.glance(0, 0, null);     // Still portrait, or pass the existing idle time.
kart.reveal(false, true);    // Empty kart for a body portrait.
kart.reveal(true, true);     // Restore after capture.
kart.settle(shown);          // Existing respawn path preserves both choices.
kart.release();              // Final teardown only. Drop the view afterwards.
```

For existing views call `setBody(id)` on the same object. Read `bodyId` and `driverId` for the resolved choices. Missing or unknown body IDs select Apex. The existing driver fallback is Rookie. The original three-argument constructor still honours the supplied livery. The five new designs have fixed colours. No additional driver, wheel, shadow, renderer, listener or animation loop is needed.

Internally `findBody(id).create(paint, accent)` returns fresh objects. `KartView` prepares the ink and toon materials, adds `body.shell` to its leaning chassis and `body.base` to the road-aligned root. Swapping calls `body.release()` on the old assembly. Each instance has its own rotations and spin. Cached geometry, textures, hulls and materials remain shared. Do not dispose them when changing the selection. `KartView` still owns the steering wheel, Rookie and the active 2C.2 rider. Alternatives hide Rookie's suit and head together. The existing rider release and pose hooks are unchanged.

## Mounts and effects

Chassis coordinates are in metres with +Y up, +Z forward and +X to the driver's left. Angles are radians. Road height is zero and the single shared contact patch sits at y = 0.02. The original seated torso centre is (0, 0.80, −0.24), seat back (0, 0.78, −0.50), head pivot (0, 1.13, −0.24), glove centres (±0.15, 0.83, 0.19) and steering pivot (0, 0.80, 0.24) tilted −0.75 around X. Front steering is −0.45 times the damped turn. Steering wheel roll is 1.1 times turn.

- Apex wheel centres are (±0.60, 0.30, 0.70) and (±0.66, 0.41, −0.64). Spin uses the original 0.30 and 0.38 radii and rear handbrake factor. The measured tread bottom is −0.019 m at rest.
- Viper uses (±0.674, 0.275, ±0.65), Ruckus (±0.688, 0.388, ±0.694) and Checkout (±0.69, 0.207, ±0.84). Their front pair steers. Phantom has four discs centred at x = ±0.592, z = ±0.68, with a 0.095 m visual gap and no wheel meshes. Bunker's rollers at (±0.715, 0.324, ±0.782) use signed distance divided by 0.262. Both belts are batched together.
- `src/client/effects.ts` still reads `KartView.REAR` at (±0.66, −0.64) for smoke and skids. `src/client/combat/fighterView.ts` mounts weapon models to `kart.mount` at `KartView.MOUNT` (−0.66, 1.05, −0.42). `combatView.ts` reads the same anchor. Nothing feeds visual dimensions back into movement, targeting, collision or weapon origins.
- `flash()` covers the selected shell, running gear, steering wheel and driver. Ink and the contact patch are excluded. Swapping restores flashed materials first. `hit()` drives the existing suspension. FighterView's shield, KO visibility, protection blink and respawn still use the same root. No new invisibility, flight or armour logic was added. Optional caster wobble and throttle glow were omitted.

## Verification

I measured Apex before extraction with Rookie, without the patch or ink. Bounds were x ±0.915, y −0.019 to 1.665 and z −1.207 to 1.171 m. Final bounds and draw counts matched. The original 31 visible nodes became 35 with two assembly groups and two rear pivots. These are visible scene nodes including groups, ink and Rookie. Calls below are renderer totals with shadows enabled. The empty scene took 15 front and 10 chase calls.

| ID | Name | Width × length (m) | Nodes | Front calls | Chase calls |
| --- | --- | --- | ---: | ---: | ---: |
| apex | Apex | 1.83 × 2.38 | 35 | 49 | 44 |
| viper | Viper | 1.68 × 2.37 | 28 | 40 | 35 |
| ruckus | Ruckus | 1.80 × 2.35 | 30 | 43 | 38 |
| phantom | Phantom | 1.82 × 2.33 | 18 | 31 | 26 |
| checkout | Checkout | 1.59 × 2.21 | 30 | 43 | 38 |
| bunker | Bunker | 1.82 × 2.26 | 30 | 43 | 38 |

- A one-off comparison loaded the original `src/client/kartView.ts` from `15b44ca` and the new default constructor in Node. All 24 visible meshes matched in geometry buffers, material type, colour, emissive colour, shader defines and shadow flags. Sampled world matrices matched throughout a 120-step sequence of steering, a hit, handbraking and reverse. The comparison stubbed canvas drawing.
- `npm test` passed 218 tests in eight files. `npm test -- tests/bodies.test.ts` covers 86 of them, including 72 pair cases. Checks include finite world transforms, gesture, steering, reverse, damage flash and restore, reset, portraits, double release, fallback, replacement and independent copies. Only the two canvas textures are stubbed in Node.
- `npm run build -- --outDir /private/tmp/bang-kart-2c3-final` passed both TypeScript projects and Vite. No lint script exists.
- All 63 existing Playwright tests passed against that build in Chrome with `KART_URL=http://127.0.0.1:4193 KART_UNCAPPED=1 npm run test:e2e -- --workers=1 --reporter=dot`. The scripted lap and weave matched the 884 and 857 tick baselines. Earlier attempts hit connection resets on a temporary HTTP server, then timeouts and a missed audio peak with four workers. I stopped the parallel run and reran the full suite serially on Vite preview. No assertions or test timeouts changed. These browser regressions exercise the existing Apex game.
- The Chrome renderer drew all 72 pairs from both directions with real textures, then performed two passes of six reverse wall impacts, recovery, steering and handbraking with the simulation and chase camera. After both passes the renderer reported 151 geometries and 30 textures. No page or console errors occurred in that run.

## Remaining scope

Task B owns the picker, thumbnails and practice selection. Use the existing `src/client/garage/stage.ts` view and the player's existing FighterView kart through `src/client/combat/combatView.ts`. Preserve the driver while capturing a body and restore the original body after capture. Stage currently measures the active body with all drivers once. Include all body bounds in its shared fit when integrating. The Garage, selection state, practice entry, shared simulation, camera and audio files are unchanged.

Live selection and swaps, mounted weapon clearance, shield coverage on the new bodies, continuous play at every pose, other browsers and owner approval remain unverified. The earlier driver handoff notes wide heads close to the mine and shield. Check them in B. No frame rate claim is made for these models.
