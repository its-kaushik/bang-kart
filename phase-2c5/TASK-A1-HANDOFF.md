# Depot 07 · Phase 2C.5 · Task A1

Six boost trails and six elimination effects are built and tested on their own. Nothing in the game imports them, so the Garage and practice are unchanged. The owner has not reviewed the look or the sound.

Branch `feature/animated-cosmetics`, from `main` at `1e16cee`. Only new files were added. `PROGRESS.md` is a shared file, so it still says 2C.5 has not started.

## See and hear them

Run `npm run dev`, then open <http://localhost:5173/phase-2c5/preview.html>. It has every effect, driver, kart, hat, wheel and paint, plus power, slow motion, reduced motion, sound and live counts. Tick **Sound** to listen.

Headless Chrome captures of the real models in Depot 07:

| Sheet | Shows |
| --- | --- |
| [trails](implemented/trails.jpg) | Six trails on Apex, cropped from the chase camera |
| [trails-chase](implemented/trails-chase.jpg) | The full chase view, a different build each |
| [trails-side](implemented/trails-side.jpg) | The same builds from the side |
| [trails-karts](implemented/trails-karts.jpg) | All 36 trail and kart pairs |
| [trails-power](implemented/trails-power.jpg) | 25%, 60% and 100% power |
| [eliminations](implemented/eliminations.jpg) | Six effects at their fullest |
| [eliminations-chase](implemented/eliminations-chase.jpg) | The same from the chase camera |
| [eliminations-time](implemented/eliminations-time.jpg) | Each at six moments, from 0.12 to 1.75 s |
| [souls](implemented/souls.jpg), [soul-hats](implemented/soul-hats.jpg) | All twelve ghosts, bare and with hats |
| [carried](implemented/carried.jpg) | Abduction and Black Hole with all six karts dressed |
| [rip-hats](implemented/rip-hats.jpg) | The equipped hat left on the stone |
| [calm](implemented/calm.jpg) | Reduced motion |

To redo them: `KART_URL=http://127.0.0.1:5173 node phase-2c5/render.mjs [sheet ...]`.

## Files

- `src/client/flair/index.ts` public exports. Import only from here.
- `catalog.ts` names, order, outlets per kart, timing. `kit.ts` the object the game would own.
- `trails.ts`, `eliminations.ts` the twelve effects. `sounds.ts` their sounds.
- `pool.ts`, `strokes.ts` particles. `shapes.ts` models. `actor.ts` copies the equipped kart or driver.
- `tests/flair.test.ts`, `phase-2c5/preview.html`, `preview.ts`, `render.mjs`, `check.mjs`.

No new dependency, recording, texture or font. Every shape and sound is original and made in code. The captures are JPEGs, about 4 MB in total.

## IDs

| Category | Default | Options, in order |
| --- | --- | --- |
| `TRAILS` | `none`, None | `afterburner` `live-wire` `starfall` `pixel-rush` `ink-splash` `quack-attack` |
| `ELIMINATIONS` | `standard`, Standard | `comic-boom` `rip` `alien-abduction` `chicken-burst` `black-hole` `soul-departure` |

The default and any unknown ID return `null` and draw nothing.

## Use

```ts
import { FlairKit, KEEPS } from './flair';

const kit = new FlairKit(scene, graphics, { sound: (cue) => {} }); // one for the whole scene
kit.calm = reducedMotion;

const trail = kit.trail('starfall', bodyId);
trail?.update(dt, shownKart, power);                // each drawn frame. power 0 is off, 1 is full
trail?.setBody(bodyId);                             // after a change of kart
kit.eliminate('rip', { x, z, yaw, kart: kartView }); // once, at the knockout

kit.update(dt, camera.position);                    // each drawn frame, after the trails
kit.clear();                                        // reset, or leaving practice
```

## Needs a decision before integration

**The game has no boost**, and this task was told not to add one. Trails take a `power` from 0 to 1 and never invent it. Choose what drives them, or they will only be seen in a Garage preview.

## Wiring for the integrator

1. Create one `FlairKit` in `CombatView`. Call `kit.update` in `CombatView.update`, with the camera position.
2. On `ko`, call `eliminate` with the fighter's `KartView`. `KEEPS[id]` says whether to still run `wreck.burst` and `fx.explosion`. Hide the live kart as now.
3. On `respawn`, reset and leaving practice, stop the `Show` that `eliminate` returned, or call `kit.clear()`. Effects end by themselves at 1.85 s, before the 2 s respawn.
4. **Sound:** `AudioManager` now plays sounds made in code (`makeSounds`, `effect`, `stream`), but only the ones listed in `gameSounds.ts` and `engines.ts`. Add these twelve to that list, using `render(id)` and `FLAIR_GAIN[id]`. Knockouts suit `effect` and trail loops suit `stream`. Cues arrive as `play` for knockouts, and `start` and `stop` with a `source` number for trail loops. Trails should follow the effects volume and stop on focus loss, as existing loops do.
5. Call `kit.prepare(renderer, scene, camera, ids, kart)` once while loading, to compile shaders early. It ends anything playing.
6. The Garage hides everything beside the arena in the scene, the kit included. A preview there needs its own kit or an exception.

## How it behaves

- **Looks:** Abduction and Black Hole carry off a copy of the equipped kart, driver, hat, wheels and paint. Soul Departure uses the driver and hat. RIP keeps the hat. Copies share the originals' models and materials and leave out weapons and shields. The live kart is only read, apart from ending its white hit flash early, as knockout debris already does.
- **Debris:** Comic Boom and Chicken Burst replace the flying kart parts, which would otherwise cover them in the chase view.
- **Outlets:** Apex and Bunker use their stacks, Phantom its jets and Checkout its motor. Viper and Ruckus have no modelled exhaust, so theirs leave from the rear panel.
- **View:** pieces shrink away close to the camera, so trails never fill the screen.
- **Limits:** pools are fixed in size and reuse the oldest piece. Eight knockouts can play at once.
- **Reduced motion:** about half the trail pieces, slower lightning, no jitter. The main movement of each knockout stays.

## Checks

Headless Chrome on an Apple M5. Run heavy jobs one at a time, since overlapping them caused timeouts.

- `npx vitest run` on this branch: 531 passed, 83 of them new. They cover all 36 trail and kart pairs, all 72 elimination and driver pairs, stopping at any moment, two karts sharing a pool, equipped looks, frame-rate independence and every sound.
- Both type checks and a Vite build to a temporary folder passed. The build contains none of these effects. There is no lint script.
- Existing Playwright suite, run on `1800c3a` before the newer audio work on `main` was merged in: 73 of 78 passed with six workers. The other five, all in `audio.spec.ts`, timed out while the page was loading. That whole file then passed, 9 of 9, with one worker.
- `phase-2c5/check.mjs` used the preview like a person would: every effect was drawn and produced sound without clipping. It also covered rapid switching, eight knockouts at once, reduced motion, Clear and `dispose`. No console errors.
- **Memory:** 24 rounds of 24 plays with changing looks. Geometries levelled off at 264 from the fourth round, with 24 textures and 31 shader programs, and no pieces or materials left over.
- **Frame time at 1080p**, waiting for the GPU: six trails and eight knockouts together took a mean of about 2.1 ms, against 1.3 ms without them.
- **First use** after `prepare`: 3.5 to 6.5 ms for a knockout, including drawing. `prepare` took 23 ms.

| Effect | Extra draw calls | Extra triangles |
| --- | --- | --- |
| Afterburner | 5 | 9k |
| Live Wire | 5 | 2k |
| Starfall | 7 | 32k |
| Pixel Rush | 6 | 8k |
| Ink Splash | 3 | 3k |
| Quack Attack | 6 | 84k |
| Comic Boom | 17 | 37k |
| RIP | 17 | 27k |
| Alien Abduction | 61 | 74k |
| Chicken Burst | 10 | 79k |
| Black Hole | 39 | 71k |
| Soul Departure | 22 | 49k |

Highest values seen for one effect from the chase camera, shadows included.

## Known limits

- Bunker's stacks are at head height, so its trails partly cover the driver from behind.
- On Apex, Afterburner covers the number plate and part of the fairings.
- Many karts using one trail share its pool, so each trail thins out. Quack Attack has room for about three karts at full density.
- Afterburner, Live Wire and Black Hole are bright and quick. Nobody has assessed them for photosensitivity.
- Nobody has listened to the sounds. Only their levels, length and loop joins were measured.
- Not checked: effects against walls and containers, frame rate on integrated graphics, phones, Safari and Firefox, and play inside the running game.
