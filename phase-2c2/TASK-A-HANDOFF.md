# Phase 2C.2 • Driver models • Task A

Graphics on `main` in `bang-kart`, checked against Garage commit `f8d6b29`. Same checkout. All paths below are relative to the repository root. The supplied brief and four references were in `~/Workspace/raytrix/data/phase-2c2/`. No external assets or dependencies.

## Files for B

- `src/client/drivers/index.ts` exports `DRIVERS` (ordered ID and name pairs), `DriverId` and `createDriver`.
- `src/client/drivers/sculpt.ts` builds the common pose and modelling primitives.
- `src/client/drivers/helmets.ts`, `src/client/drivers/mascots.ts`, `src/client/drivers/animals.ts` and `src/client/drivers/oddballs.ts` build the eleven alternatives. Rookie uses the actual kart.
- `tests/drivers.test.ts` covers the roster, fallback, coexistence, release and clearance.

## Attachment

The following example is for use **inside KartView** in B. The chassis, original driver mesh and helmet group are private. Use the kart's existing Graphics instance. Keep the returned visual per kart.

```ts
import { createDriver, DRIVERS, type DriverId } from './drivers';

// On selection, after retiring the previous visual
const visual = createDriver(id, graphics);
this.driver.visible = this.head.visible = !visual;
if (visual) this.chassis.add(visual.root);

// After setting the original pivot in update() or glance()
visual?.head.rotation.copy(this.head.rotation);

// On replacement or teardown, after removing flash references
visual?.release();
this.driver.visible = this.head.visible = true;
```

Rookie and unknown IDs return `null`. Keep the embedded blue helmet, stripe, yellow crest and original dark gloves. Hide both the torso with its hands and the whole helmet group for alternatives. Keep the wheel, seat, hoop, beacon and weapon mount. The current `reveal()` treats any other chassis child as kart hardware. B must account for the selected visual during portrait capture and restore the correct visibility afterwards.

Chassis space is in metres, +Y up, +Z forward. Mount at identity. Torso centre is (0, .80, −.24), gloves (±.15, .83, .19), wheel centre (0, .80, .24). Head pivot is (0, 1.13, −.24), with a face offset of (0, .17, .05) to clear the rear hardware. Do not inherit Rookie's 1.39 scale. A neutral rotation gives the still pose. No timers, idle loop or separate update required.

## Effects and lifetime

- `FighterView` hides the kart root on KO and blinks it during protection. Mounted visuals inherit this. No separate invisibility material was found.
- `KartView.flash()` uses a skin list collected at construction. B must include the current `visual.skin` meshes in flash and restoration, excluding the ink hulls. Clear retired mesh references on swaps. Goldfish uses one opaque back-facing water surface behind the fish. Check the flash and restore its original material.
- Each instance owns its transforms and meshes. `release()` detaches the root and is safe twice. Drop references afterwards. Geometry is cached lazily per design, materials are shared and Graphics caches toon materials and hulls. Never dispose these on a swap. Each alternative has five meshes including ink, seven for Goldfish.

## Verification and screenshots

`npm test` passed 121 tests including 23 driver tests. `npm test -- tests/drivers.test.ts` runs those alone. `npm run build -- --outDir /private/tmp/drivers.e0OfB9/final-dist` passed both TypeScript checks and Vite. The game bundle excludes the unwired catalogue and references.

Temporary Chrome preview on port 5192, now stopped. It used the actual kart, depot, lighting and cel shaders. Each sheet keeps the same view across drivers. These are model renders, with no Garage UI.

- `phase-2c2/implemented/front.png` shows faces and shoulders in roster order.
- `phase-2c2/implemented/rear.png` shows unlabelled chase crops in the same order at the reference game scale.
- `phase-2c2/implemented/garage.png` shows seated three-quarter views.
- `phase-2c2/implemented/side.png` checks Shark, Banana and Alien.
- `phase-2c2/implemented/drive.png` shows Raccoon, Goldfish and Banana against a wall and driving away.

All 12 completed three isolated reverse-to-wall and steering runs. Renderer counts held at 99 geometries and 17 textures after each pass. No Chrome console or WebGL errors observed. Clearance tests sample vertices at seven head poses. The beacon still partly masks central details from directly behind. Check all angles and fit for taller accessories in B, especially the current Rookie portrait crop. Live selection, practice swaps, damage, respawn and other browsers remain unverified. `npm run dev` launches the existing game. No character selector was wired in A.
