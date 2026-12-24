# Depot 07 • Phase 2C.4 | Headgear, wheels and paint

**The player test** — Pick Frog, wear Duck Pilot, put Donut Drift on Checkout and apply Galaxy. Rotate to the rear and check the scarf, icing and painted trolley. Change only the body to Phantom. The doughnut motif should move onto the hover pods. Swap to Bunker and look for it inside the tracks. Return to Checkout, reset just the paint and test the remaining look in practice. No slot should silently erase another.

## Reference guide

Inspect the current implementation before choosing APIs, file names or dimensions. Read applicable project instructions and check existing changes. Use the current engine and tooling. Give a short plan and implement the assigned task in the same session.

| Files beside this brief | Decision |
| --- | --- |
| 01-current-game.webp and 02-approved-garage.png | Match the game's outlines, low-poly geometry, compact HUD and garage layout. Live code takes precedence over mockup details. |
| 03-driver-backs.png and 04-kart-bodies.png | Check silhouette and available space. The actual models decide placement. Keep the blue Rookie and current Apex. |
| 05-headgear.png, 06-wheels.png and 07-paint.png | The six approved designs in each category. Preserve names, ordering and identifying features. Translate the artwork into the game's simpler cel shading. |
| 08-combinations.png | Six example builds, each showcasing three different cosmetics. They illustrate combinations, not restrictions. Match the visible motifs and keep the actual 3D geometry. |
| QA.csv | Six reference builds plus 84 pairwise checks for integration. A test plan, not evidence of execution. |

Use original in-engine geometry and materials. Keep these reference images, development rigs and QA data out of the runtime bundle. Reuse existing IDs if present. All 18 options are available immediately. Add one separate default control per category. No pricing, unlocks, inventory, gameplay perks, extra audio or new modes.

## Task A • Build the assets independently

Claude can do this while Codex works on kart models. Only create new, clearly scoped cosmetic source files, isolated tests and preview artifacts. Use a new dedicated directory within the project's existing source layout. Leave all pre-existing files, shared exports, kart and driver files, the garage, app entry points, manifests, lockfiles and the other agent's output untouched. Do not touch another agent's server or Git state. If using a temporary preview, use an available separate port and the project's existing dependencies.

Read the completed driver code and stable Apex visuals. Avoid depending on partially written 2C.3 files. Use the existing rendering conventions and the smallest practical interface for building an accessory, applying a wheel treatment or styling a supplied body surface. If a shared hook is missing, document exactly where Task B should connect it. Use small standalone sample surfaces for unbuilt models. Never ship stand-in karts or duplicate driver models.

### A1. Headgear

Build one removable real 3D accessory per option. Fit it to a head-local point so the accessory moves with the driver's existing animation. Support a small per-driver placement offset, orientation and scale where needed. Use the default None to restore the exact original model.

| Headgear | Feature that must read at chase distance | Optional movement |
| --- | --- | --- |
| Turbo Prop | Two broad red blades on a gold post | Speed-linked spin with a capped rate |
| Glitch Halo | Broken cyan ring with a few square fragments above the head | Gently shift one segment, no flashing |
| Duck Pilot | Yellow rubber duck, goggles and a short red scarf | Scarf leans back slightly |
| Crooked Crown | Tilted gold points with a large red stone | One small settling movement on equip |
| Wind-Up | Thick orange-gold double-loop toy key | Brief quarter turn that returns slowly |
| Periscope | Red and white elbow tube, blue lens with brass rim | Small side glance in the garage |

Keep faces, ears, fins and hands clear. Fit around the cap, hair, headphones, fruit, antennae and bowl rim. Prefer moving or shrinking a mount over hiding an identity feature. If an existing removable accent directly obstructs a hat, temporarily hide only that accent on that instance and restore its previous state on removal. Never erase a permanent mesh or affect another player. Pay particular attention to Banana, Skull Rider, Alien, Cyber Ninja and Capybara. Keep Turbo Prop clear through a full rotation. No camera zoom or hitbox changes.

### A2. Wheel styles

Design each treatment to fit the host's existing diameter, width, hub, spin axis, steering and ground contact. Keep any studs inside the normal outer radius. Decorative spikes deal no damage. Provide a reusable motif for a round wheel face, a tread or rim band, and a small disc or roller. Stock restores the body's original parts.

| Style | Standard wheel | Compact translation for pods and track rollers |
| --- | --- | --- |
| Pole Position | Dark slick, twin yellow lines, gold spokes and red hub | Paired yellow bands and gold centre |
| Neon Circuit | Dark turbine spokes, bright cyan ring and directional chevrons | Cyan chevron band |
| Road Spikes | Chunky dark tyre, short silver studs and red rim | Low silver rivets on a red band |
| Jelly Pop | Candy pink tyre, bubble highlights and turquoise hub | Pink shell, turquoise centre and a few white glints |
| Lava Flow | Charcoal plates with orange fissures and hot centre | Jagged orange seams on dark discs |
| Donut Drift | Golden dough, dripping pink icing, colourful sprinkles and purple hub | Pink scalloped icing with a few bright sprinkles |

Use opaque stylised highlights for jelly and bright colour accents for neon and lava. Avoid dozens of meshes per wheel. No live refraction or post-processing dependency. Keep a marker visible from the rear where practical.

### A3. Paint finishes

Apply each finish only to designated bodywork. Original restores the exact factory paint, including stripes and trim. Use a clear base colour and bold markings anchored to the model so they stay in place as it turns. Preserve the existing lighting and outline passes.

| Finish | Essential design |
| --- | --- |
| Carbon Phantom | Graphite body, restrained diagonal weave and silver stripes |
| Liquid Chrome | High-contrast blue-silver light bands with a warm edge and crisp white highlights |
| Neon Tokyo | Deep purple base, magenta striped sunset and angular cyan streaks |
| Molten Core | Broad dark rock plates separated by branching orange-yellow seams |
| Galaxy | Midnight blue, violet nebula sweep and a few bright stars |
| Comic Chaos | Bold red, white, cyan and yellow comic bursts, dark outlines and sparse halftone dots |

These are six surface designs. A flat tint for each one would lose their identity. Prefer small locally authored textures, vertex colours or existing shader techniques. No per-frame environment captures, external image fetches, full-screen glow or new renderer. Avoid shimmer and fine grids that disappear at gameplay distance. Paint must not recolour the driver, hat, tyres, hover rings, weapons, lights, glass, hazard stripes, UI or other karts.

### A4. Ownership and evidence

Use one owner for each effect and restore original materials and visibility on detach. Avoid editing materials shared with unrelated instances. Test repeated application, removal, switching, unknown IDs and releasing one of two instances. Do not allocate geometry or textures every frame. Use the existing update mechanism for optional motion and respect reduced-motion settings.

Check all 12 drivers with all six hats where accessible, and all six wheel and paint treatments on Apex or representative fixtures. Render actual previews when the tooling allows. Label fixture previews honestly. Run applicable tests and distinguish failures in concurrent work from your own. Do not edit another agent's files to fix them.

Create **phase-2c4/TASK-A-HANDOFF.md**. Include new file paths, exact imports and usage, IDs and defaults, driver offsets, surface and mount requirements, ownership and cleanup, missing integration points, tests, preview paths and known limitations. State which results used fixtures. Stop after A when assigned A only.

## Task B • Integrate after both 2C.3B and 2C.4A

Inspect the handoff and the completed 2C.3 kart and 2C.2 driver code. Confirm both are available. Identify any missing files before proceeding with dependent work. Use the current selection and practice path. No need for a second garage, physics implementation or independent save system.

### B1. Finish Style

1. Replace the Style placeholder with Headgear, Wheels and Paint subtabs. Follow the existing cream panel, dark outlines, purple selected border and yellow check. Keep the kart visible. Preserve the Driver, Kart, Trail, KO and Victory tabs.
2. Show six named thumbnails in the approved order using the project's existing grid. Give each category a visible reset control labelled None, Stock or Original respectively, with an obvious active state. Reset affects only that category. Show the current selection by name. All three defaults must reproduce the existing build exactly.
3. Use actual cached previews or static renders of the new assets. Headgear can use the current driver's head, wheels a close-up of the selected treatment, and paint a body panel or compact kart view. Ensure thumbnails reflect the current host if shown. Avoid a separate live renderer per tile.
4. Apply selections immediately without moving the orbit, resetting the driver pose or changing scroll and focus. Preserve independent selections when switching driver, body, category or tab. Rapid input should leave just the last selection mounted. If a slot ID is invalid, restore only that slot's default.
5. Match existing keyboard, pointer and touch patterns. Use real labelled interactive controls, keyboard focus and selected states. Grid keys navigate while the grid is focused. Keep preview rotation separate from scrolling, selection and gameplay. Check narrow layouts for clipped names and inaccessible reset or practice controls.

### B2. Cover all six bodies

| Kart | Wheel treatment | Paintable regions |
| --- | --- | --- |
| Apex | Keep exposed wheel positions and steering | Side pods, nose and bumper faces |
| Viper | Respect the wheel arches at full steer | Nose, fenders, sides and rear panels |
| Ruckus | Keep large tyres and ride height. Match the spare where exposed | Hood, fenders and body panels, keeping the cage and lamps readable |
| Phantom | Place motifs around the four hover pads and their disc faces. Never show road wheels | Upper hull, side blades and rear shell, keeping jet rings distinct |
| Checkout | Scale the motifs to tiny casters and keep them rolling | Basket rim, handle caps, frame accents and motor cover. Keep the basket open and readable from the rear |
| Bunker | Decorate existing rollers and outer track trim. Keep continuous moving tracks intact | Armour plates and rear panels. Preserve lamps, exhausts and hazard markings |

Use the existing temporary practice flow from Style with the complete selected look. Preserve established Back, Escape and cancellation behaviour. Keep the full look through practice respawns and reset. Retain current end-of-run semantics. No permanent loadout storage or online synchronisation until 2C.6.

Keep cosmetics inside existing visibility, damage, shield and invisibility handling. A floating crown must never give away an invisible player. Ensure repeated swaps and exits release unused resources without breaking another player. Keep the same stats, collision dimensions, camera, controls, weapon origins and audio.

### B3. Verify the result

- **Six reference looks** — The first six rows of QA.csv correspond to 08-combinations.png. Render each in the actual Garage and capture a rear view in practice. Use the existing models even if the concept illustration differs. Check the six looks for clipping, legibility and identity.
- **Pairwise checks** — Rows P001–P084 collectively cover every possible pair of choices across driver, kart, headgear, wheel and paint, including defaults. Read the display names and map them to real IDs. Use the project's test tooling to apply and inspect each combination, or document what remains untested. Check correct selections, live attachments, no duplicate parts, current material ownership and successful removal. This matrix does not test every possible five-part combination. Review rendered images separately from automated assertions.
- **Edge cases** — Run the opening player test. Try Turbo Prop on Alien and Banana, Crooked Crown on Capybara, Periscope on Goldfish, Duck Pilot on Frog and Glitch Halo on Skull Rider. Check the actual motion, full 360° orbit and driver-specific idle poses. Compare Original to untouched factory materials on each body.
- **Gameplay** — Check steering and reverse, drift, reset, existing weapon effects, cancellation and the end of a practice run. Verify the other karts remain unchanged and there are no differences in gameplay physics.
- **Stability** — Alternate all three categories rapidly, enter and leave the Garage ten times, and check console errors and resource growth after caches warm. Compare a default and decorated kart under the same conditions. Investigate regressions or material leaks. Check desktop and a narrow viewport.
- **Handoff** — Run applicable tests, type checks, lint and production build. Report the launch command, changed paths, number of matrix cases actually executed and visually inspected, real screenshot paths, limitations and outstanding defects. Separate measured results from design targets. Fix issues introduced by this phase. Stop before 2C.5.
