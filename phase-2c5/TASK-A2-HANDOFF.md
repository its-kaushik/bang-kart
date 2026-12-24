# Depot 07 · Phase 2C.5 · Task A2 · Victory animations

Six victory animations are built and tested in isolation. Nothing in the game imports them yet, so the Garage, practice and match flow are unchanged. Garage integration has not started, and the owner has not yet approved the look or the sound.

Checkout `../kart-victory`, branch `feature/victory`, based on `1800c3a`, uncommitted. No existing file was modified. Codex's trails and elimination effects are in the main checkout and were not touched.

## Watch them

Run `npm run dev -- --host 127.0.0.1 --port 5288 --strictPort` in this checkout, then open <http://127.0.0.1:5288/phase-2c5/victory/preview.html>. It has replay, pause, scrub, slow motion, every driver, body and cosmetic, sound, and reduced motion. Drag to orbit, scroll to zoom, double-click to reset.

| Animation | Video with sound | Frames | All drivers | Length | What happens |
| --- | --- | --- | --- | --- | --- |
| Trophy Flex | [mp4](victory/implemented/trophy-flex.mp4) | [strip](victory/implemented/trophy-flex.png) | [sheet](victory/implemented/drivers-trophy-flex.png) | 5.6 s | A trophy as big as the driver drops in, nearly flattens them, then goes up on one hand while the other arm flexes |
| Deal With It | [mp4](victory/implemented/deal-with-it.mp4) | [strip](victory/implemented/deal-with-it.png) | [sheet](victory/implemented/drivers-deal-with-it.png) | 5.4 s | Arms folded on the seat. Pixel sunglasses sink in steps, land, glint, and block lettering pops up |
| Money Rain | [mp4](victory/implemented/money-rain.mp4) | [strip](victory/implemented/money-rain.png) | [sheet](victory/implemented/drivers-money-rain.png) | 5.6 s | Notes dealt off a wad, a downpour of notes and coins, then arms wide |
| Gigachad | [mp4](victory/implemented/gigachad.mp4) | [strip](victory/implemented/gigachad.png) | [sheet](victory/implemented/drivers-gigachad.png) | 6.0 s | Lights go down, the driver swells with muscle, two flexes, a giant chin, then a heroic stare |
| Grave Dancing | [mp4](victory/implemented/grave-dancing.mp4) | [strip](victory/implemented/grave-dancing.png) | [sheet](victory/implemented/drivers-grave-dancing.png) | 6.0 s | A "RIP P2" headstone rises. Floss, high knees, an annoyed ghost gets stamped flat |
| Accidental Launch | [mp4](victory/implemented/accidental-launch.mp4) | [strip](victory/implemented/accidental-launch.png) | [sheet](victory/implemented/drivers-accidental-launch.png) | 6.3 s | Waving, then the rockets on the tail catch. Kart and driver leave the picture, return hard, and see stars |

[Key moment of each](victory/implemented/heroes.png) · [All six bodies](victory/implemented/bodies.png). All are captures of the live Three.js models in headless Chrome.

## Use

```ts
import { playVictory } from './victory';

const act = playVictory('trophy-flex', kart, graphics, { view: 0.6, still: reducedMotion });
// Every frame, after kart.update() and glance():
act?.update(dt);      // seconds. False once it has ended and put the kart back
act?.seek(act.hero);  // any moment, for a tile picture
act?.release();       // ends early. Safe twice
```

- `VICTORIES` lists `{ id, name, seconds, hero, sound }` in menu order. `NO_VICTORY` is the None choice. None and unknown IDs return `null`.
- `view` is the camera's direction in the kart's space, in radians from the nose toward +X. It is fixed when the act starts. At the Garage's arrival angle it is about 0.6.
- `still` holds the key moment for the same length of time, for reduced motion.
- Call `release()` **before** `setDriver`, `setBody` or `dress`. If the driver or body does change, the next `update` ends the act safely. A changed hat, wheel or paint is not detected.

## How it works

`src/client/victory/`

| File | Holds |
| --- | --- |
| `index.ts` | Public API. Import only from here |
| `beats.ts` | All timing. Read by both the models and the sound generator |
| `stage.ts` | Borrows a live kart, throws it about, and restores it |
| `rig.ts`, `suits.ts` | Standing body with bending, stretching limbs, and each driver's outfit and build |
| `props.ts`, `flock.ts` | Trophy, headstone, ghost, rockets and so on, and pieces drawn by the dozen |
| `glory.ts` | Gigachad's lighting |
| `acts/` | One file per animation |

- **Drivers.** The seated models have no legs and their arms are fused to the wheel. Each driver therefore gets a matching standing body. The kart's **own head, with its hat still fitted**, is moved to follow it, never copied or remounted.
- **Silhouettes.** Head width, top, chin, eye line and face depth are measured from each real head. Hands clear it, and sunglasses, chin, lettering and headstone are placed from it. `SUITS` also gives each driver a leg length, width and limb thickness. Only eye height is listed by hand, in `EYES`.
- **Bodies.** Standing spots and rocket mounts come from the measured width and tail of the current body.
- **Lighting.** The cel shader reads one shared sun, so real lights would change the whole arena. Gigachad instead uses a dark backdrop, a spotlight, and shade and rim layers on that one kart.
- **Time.** Every frame depends only on the time, with no saved state and no `Math.random`, so replays are identical.

**Cleanup.** An act hides all its props before its last frame. `release` removes every added node, frees the instanced buffers, and restores each position, rotation, scale and visibility. Models and materials are shared for the life of the page, like the drivers and hats. **Do not dispose them.**

## Sound

One original track per act in `public/audio/victory/` (32 kHz mono WAV, about 2.1 MB in total). `node phase-2c5/victory/sounds.mjs` synthesises them from oscillators and noise, with no samples or borrowed tunes. It reads `beats.ts`, so run it again after changing any timing. The acts do not play sound themselves. The preview does.

## What integration needs to connect

1. Garage Victory tab: tiles from `VICTORIES`, with pictures from `seek(hero)`.
2. Framing. Trophy, Gigachad and Grave Dancing stand beside the kart, about 1.5 m along +X, and Deal With It needs about 3.5 m of width. The current Garage fit is tighter, so it will crop them. `frame()` in `preview.html` has values that work. The launch leaves the picture on purpose.
3. Sound through `AudioManager`, so volume and mute apply. It currently only plays effects listed in `cues.json`, and a one-shot cannot be stopped on its own. An early exit needs that.
4. Add the six tracks to `ASSETS.md`, which is a shared file: original, generated in code.
5. The first play of each act builds its models and shaders. Start and release one during loading to avoid a hitch.
6. Whoever owns match end decides when to call this. No match-ending logic is included.

## Checks

- `tests/victory.test.ts`: 469 tests, including all 432 act, driver and body combinations with cosmetics fitted, sampled at seven moments, with exact restoration afterwards. The rest cover repeatability, clean endings, freed buffers, model reuse, driver swaps part way, a hit flash, reduced motion, two karts at once, and sound length and peak.
- `npm test`: all 871 passed. Both type checks and a production build to a temporary folder passed. One later edit, to the fade of the launch smoke, was followed by the type check and the victory tests only. There is no lint script.
- Existing Playwright suite (78 tests) against this checkout: 72 passed in the full run. The other 6 were interrupted when a file edit made the dev server reload their pages. All 6 passed when rerun with one worker and no edits.
- Preview page in Chrome: all six play and replay, with pause, scrub, random looks, sound on and reduced motion exercised. No console errors, and nothing left in the scene after the end.
- Resource counts after each of five passes over 72 act and driver pairs stayed at 549 geometries, 24 textures, 25 programs and 42 scene nodes.

Extra cost at each act's key moment, shadows included, at 1920 × 1080:

| Act | Draw calls | Triangles |
| --- | --- | --- |
| Trophy Flex | +45 | +15k |
| Deal With It | +71 | +8k |
| Money Rain | +43 | +97k |
| Gigachad | +76 | +42k |
| Grave Dancing | +51 | +21k |
| Accidental Launch | +58 | +46k |

Redo the pictures with `node phase-2c5/victory/render.mjs [heroes|strips|drivers|bodies|videos|measure|<act id>]` while the server above is running. Videos need `ffmpeg`.

## Known limits

- **Nobody has listened to the tracks yet.** Only their length and level were checked. Please judge the tunes and balance by ear.
- Everything is staged for the viewer's side. From behind, the lettering reads backwards and the kart can hide the driver.
- Props do not collide with the arena. Give the kart about 3 m of clear floor. Gigachad's backdrop reaches 8 m, and scenery inside that stays lit.
- Loose notes and confetti can pass through the kart or driver. Trophy Flex briefly hides the driver's face as the cup lands.
- Gigachad's chin covers the lower part of some faces and collars. This is deliberate, but worth a look.
- Not checked: frame rate, a mounted weapon model or shield during an act, moving karts, other browsers and real phones.
