# Depot 07 · Phase 2C.4 · Task A

> Written before integration. See [TASK-B-HANDOFF.md](TASK-B-HANDOFF.md) for the current state. Paint materials are now lent to one kart at a time.

All 18 cosmetics are built and tested in isolation: six headgear, six wheel styles, six paint finishes. Nothing in the game imports them yet. The garage and practice are unchanged. Task B has not started, and the owner has not yet approved the look.

Branch `main`, on top of `15b44ca`, uncommitted. No existing file was modified.

## Review the renders

Headless Chrome captures of the real Three.js models in Depot 07, with its lighting, shadows and ink. The 2C.3 Task A bodies were already complete in this checkout, so every sheet uses real `KartView` karts and drivers. The only exception is `wheels.png`, which shows loose wheels at Apex's rear size. Labels are the only overlay.

| Sheet | Shows |
| --- | --- |
| [builds](implemented/builds.png) | The six looks from `08-combinations.png`, front and chase view |
| [headgear](implemented/headgear.png) | Each hat on its reference driver, front and rear |
| [wheels](implemented/wheels.png) | Each style close up, face and tread |
| [paint](implemented/paint.png) | Each finish on Viper, front and chase view |
| [apex](implemented/apex.png) | Each finish with a wheel style on Apex |
| [hats-front](implemented/hats-front.png), [hats-rear](implemented/hats-rear.png) | All 72 driver and hat pairs. Columns follow the approved order |
| [wheels-bodies](implemented/wheels-bodies.png), [wheels-rear](implemented/wheels-rear.png) | All 36 body and wheel pairs |
| [paint-front](implemented/paint-front.png), [paint-rear](implemented/paint-rear.png) | All 36 body and finish pairs |

To redo them, start a dev server, then run `KART_URL=http://127.0.0.1:5173 node phase-2c4/render.mjs [sheet ...]`. The name `measure` prints draw calls and resource counts.

## Files

- `src/client/cosmetics/index.ts` public exports. Import only from here.
- `headgear.ts` models, motion and mounting. `fits.ts` names and the per-driver placement table.
- `wheels.ts` styles and mounting. `surface.ts` wraps one motif round a tyre, a hover pad or a flat strip.
- `finishes.ts` painted sheets. `paint.ts` finds bodywork and applies them.
- `hosts.ts` per-body paint regions and extra wheel mounts. `cells.ts` cracked-rock shapes shared by lava and molten.
- `tests/cosmetics.test.ts`, `phase-2c4/review.html`, `phase-2c4/render.mjs`, `phase-2c4/implemented/`.

It uses the existing `cel.ts`, `geometry.ts` and `drivers/sculpt.ts` read-only. No new dependency, image file or external asset.

## IDs and defaults

| Category | Default | Options, in order |
| --- | --- | --- |
| `HEADGEAR` | `none`, None | `turbo-prop` `glitch-halo` `duck-pilot` `crooked-crown` `wind-up` `periscope` |
| `WHEELS` | `stock`, Stock | `pole-position` `neon-circuit` `road-spikes` `jelly-pop` `lava-flow` `donut-drift` |
| `PAINTS` | `original`, Original | `carbon-phantom` `liquid-chrome` `neon-tokyo` `molten-core` `galaxy` `comic-chaos` |

Lists hold `{ id, name }`. Defaults are in `DEFAULTS`. The default and any unknown ID return `null` and touch nothing.

## Use

```ts
import { applyPaint, mountHeadgear, mountWheels } from './cosmetics';

const coat = applyPaint('galaxy', bodyId, body, graphics, [paint, accent]);
const wheels = mountWheels('donut-drift', bodyId, body, graphics);
const hat = mountHeadgear('duck-pilot', driverId, rider?.head ?? head, graphics);

hat?.update(dt, { speed, garage, still });   // seconds, m/s
hat?.release(); wheels?.release(); coat?.release();   // any order, safe twice
```

- `body` is a 2C.3 `Body` that already has its toon materials and ink, so call after `KartView.attach`.
- `livery` matters only for Apex. It defaults to the player's red.
- `createWheel(id, graphics)` returns a loose wheel for thumbnails.
- `still: true` holds the rest pose, for reduced motion and portraits. `garage: true` allows the Periscope's glance.

## What Task B needs to connect

`KartView` keeps `body`, `head` and `rider` private, so the three slots belong inside it. Suggested: `setHeadgear(id)`, `setWheels(id)`, `setPaint(id)`, each storing its ID and handle.

1. **Call `unflash()` before mounting or releasing paint or wheels.** A flash saves and restores mesh materials. Swapping during one would restore the wrong set.
2. `setBody`: unflash, release paint and wheels, swap the body, then mount both again with the new body ID. Headgear stays.
3. `setDriver`: release the hat **before** the old rider is released, then mount it on the new head. Paint and wheels stay.
4. `flash()`: add `hat.skin` and `wheels.skin` to the flashed list. Painted meshes and wheel meshes are already in `bodySkin`.
5. `update()` and `glance()`: call `hat.update`. Pass `still` from the existing `prefers-reduced-motion` check in `garage/stage.ts`. Play has no such check yet.
6. `release()`: release all three first.
7. `reveal(false, true)` hides hats on riders and on Rookie, because they hang under the head.
8. `garage/stage.ts` fits the camera to every driver. Hats reach about 0.4 m higher, so include them in `measure()` once, or tall hats will be cropped.

Visibility: everything hangs under `kart.root`, so knockout, spawn blink and any future invisibility that hides the root also hides a floating hat. An effect that fades materials instead would need to include the `skin` lists.

## How each part works

**Headgear.** Hats sit inside the driver's face group, in centimetres from the face centre, so they follow steering, glances and idle gestures. Rookie has no face group, so his hats go on the head with its 1.39 scale cancelled out. `FITS` holds one seat per driver plus exceptions per hat: `x y z scale pitch yaw roll`.

| Driver | Exception |
| --- | --- |
| Shark | Turbo Prop sits on the fin tip. Lower down, the blades would hit the fin. The crown goes round the fin |
| Capybara | Prop and key perch on the orange and wobble with it. The crown surrounds it. Duck and Periscope hide the orange on that driver only |
| Goldfish | Gets a white lid, so nothing floats over the open bowl. Not used for the halo or crown |
| Banana | Hats sit on the off-centre stem. The crown goes round its base |
| Skull Rider | Hats stand on the crest. The crown surrounds it |
| Alien | Crown at 60% and duck at 80%, to fit between the antennae |

Capybara's idle loop turns its fruit group back on every frame, so the code hides the meshes inside, not the group.

The crown repeats its red stone at the back, since the chase camera never sees the front.

**Wheels.** `mountWheels` changes what each existing `spin` mesh draws. Nodes, axles, steering, radii and spin are untouched. Each wheel is sized from the stock one, and tests confirm it stays inside that radius and width, studs included.

- Phantom gets a sleeve on each pad above its cyan ring, which stays visible. The pads do not spin.
- Ruckus also gets a matching spare, slightly larger so it covers the one built into the shell.
- Bunker's rollers get flush hubs, and the guard plate outside each belt gets a strip of the motif. The belts are unchanged.

**Paint.** Bodywork is picked by factory colour from `PAINT` in `hosts.ts`. Matching triangles move to a second material group on a copy that shares the original vertices. Everything else keeps its own material, and ink is untouched. Artwork is one 1024 px canvas sheet per finish, drawn on first use and laid out in kart centimetres. The bonnet has its own panel for the sunset, spiral and burst.

If a 2C.3 colour changes, update `hosts.ts`. A test fails if a body stops having paintable area.

- Apex: cream stripes are covered. The front bumper bar, plate, lamps and the rear bumper's reflective line keep their colours.
- Checkout: rim, rails, caps, handle and motor cover. The thin upright bars stay steel, which keeps the basket readable.

## Ownership

Shapes, textures and materials are shared and live as long as the page, like the driver models. **Do not dispose them.** Each handle owns only its own nodes and restores the exact original geometry, material and visibility. Nothing is allocated per frame.

## Checks

- `npx vitest run tests/cosmetics.test.ts`: 170 passed. Covers all 72 driver and hat pairs, 36 wheel pairs, 36 paint pairs, unknown IDs, double release, mixed release order, two karts sharing a style, flash and restore, and reduced motion.
- Hats clear Apex's hoop and beacon at five steering poses. Turbo Prop clears 11 drivers through a full turn and their gestures. Rookie was checked by eye only.
- `npm test`: all 388 passed. Both type checks and a Vite build to a temporary folder passed. There is no lint script.
- Chrome drew every sheet, then 144 mixed looks with steering, hat motion and flashes, with no console errors. Geometries went 270, 289, 289, 289 over four passes and textures stayed at 17, so nothing accumulates.

Renderer totals for one kart from the chase camera, shadows included and the empty scene subtracted:

| Look | Calls, plain → dressed | Triangles, plain → dressed |
| --- | --- | --- |
| Apex | 34 → 46 | 60k → 82k |
| Viper | 30 → 35 | 38k → 65k |
| Ruckus | 33 → 44 | 52k → 100k |
| Phantom | 20 → 42 | 25k → 31k |
| Checkout | 35 → 48 | 41k → 93k |
| Bunker | 32 → 52 | 34k → 66k |

## Known limits

- Viper's body hides nearly all of its wheels from behind, and Bunker's belts hide its rollers. Those styles mostly read from the side.
- On Apex the beacon covers part of low hats from directly behind, as it already does with the drivers.
- Ruckus's bonnet vent covers part of the bonnet artwork. Phantom's two lights overlap its sunset.
- Paint seams are visible where a panel turns a corner.
- Not checked: frame rate, hats against mounted weapons and the shield, hats against Bunker's and Ruckus's rear parts beyond the six reference builds, a full orbit, other browsers, `QA.csv`, and play in the running game.
