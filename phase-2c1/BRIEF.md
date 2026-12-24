# Kart Arena • Depot 07
## Phase 2C.1 — Build the Garage

Implement the approved **Option D** in this repository. Deliver a working screen I can open, rotate and exit in the browser. Inspect the existing project, state a short plan, then implement and test it in the same session. Stop at 2C.1.

**The first five seconds should feel familiar.** I open Garage from the menu. My red kart and blue-helmeted driver are parked on the yellow circle in Depot 07. The camera settles into a front three-quarter view. I can drag to inspect the kart, browse the tabs and go back without disturbing the game.

### 1. Look at both images before editing

Open the two files next to this brief with your image viewer.

- **01-current-game.webp** is the real game. Use it for the actual models, materials, lighting, container yard, colours, font and HUD styling. Ignore the browser chrome and development overlays.
- **02-approved-garage.png** is the target composition. Use it for framing, spacing, visual hierarchy, controls and selection states. It illustrates the eventual full roster. For this milestone only the existing kart and driver need working models.

When the images disagree, existing game geometry wins. The concept draws exhaust pipes near the nose. Keep them on the rear of the real kart. Preserve the existing proportions and details. Neither reference image should be bundled into the game or used as a background, texture or UI screenshot.

Read the applicable AGENTS.md and CLAUDE.md. Inspect the working tree, existing menu flow, renderer, scene setup, kart and driver creation, camera updates, HUD, input handlers, audio and test scripts. Use the project's current stack and conventions. Preserve unrelated edits and keep changes local to this feature.

### 2. Enter and leave cleanly

- Add a visible **Garage** button to the existing main menu using its button style. If the only entry screen is the practice menu, use that entry and return to it with practice still paused. Keep the current launch flow intact.
- Open the Kart tab by default. Move focus into the garage. Back and Escape should exit exactly once and restore focus to the entry button. Esc must never also toggle the underlying menu.
- While the garage is active, hide the gameplay HUD, KO count, HP, weapon slot, practice shortcuts, key guide and debug stats. Suspend local practice activity if necessary. No background weapon sounds, bots, damage or spawns. Do not pause a shared server or add a route from a live multiplayer match.
- Consume garage controls before gameplay sees them. Clear held driving and firing inputs on entry, exit and focus loss. A held arrow or Space must not steer or fire on return. Restore previous camera, HUD visibility, input mode and audio state, including the user's debug and mute preferences.

### 3. Stage the real kart in Depot 07

Reuse the existing renderer, render loop, yard assets and kart visuals. Use the existing painted circle as the parking spot. If the scene cannot safely be shared, use the existing environment builder in a lightweight preview scene with the same renderer. Do not start a second game, physics world, network session or WebGL context.

Keep the blue sky, simple white clouds, coloured containers, faceted trees, water tower and hard cel-shaded shadows. Pick a clean sightline. Hide practice dummies, pickups and obstructing barriers for the preview only. Leave the playable map untouched. Avoid glossy showroom effects, bloom and expensive post-processing.

Use a visual-only kart and driver, grounded with a contact shadow. Do not teleport a live player, write to physics transforms or change any collider. No stat changes. Use **Apex** and **Rookie** as display names for the existing red kart and blue-helmeted driver unless the project already has canonical names. Keep existing IDs.

### 4. Match the camera and make rotation enjoyable

- At 16:9 the preview occupies approximately the left 63% of the screen. Centre the kart at about 37% of the viewport width and 58% of its height. Aim for roughly 60% of screen height from helmet crest to tyre contact. Use these as starting points and check against the mockup.
- Start slightly above the driver, looking down gently at the front and one side. Show all four wheel positions naturally, with the front bumper, visor and rear roll hoop readable. Keep the whole silhouette inside the preview area at every angle. Frame against the available area using model bounds and responsive margins.
- Keep the yard and camera steady during inspection. Rotate the preview assembly around its vertical centre, like a turntable. Support full 360° horizontal drag with mouse or touch, plus clickable left/right arrows. A key tap rotates about 15°, holding rotates smoothly at about 90° per second. Use elapsed time. No tilt, zoom or automatic spinning.
- Start drag only on the preview. Capture the pointer, handle cancellation and release it on exit. Scrolling the panel or clicking a control must never rotate the kart. Arrow keys rotate while preview controls have focus. Let the tab strip use its own arrow-key navigation.
- Ease into the initial framing over roughly 300 ms. Add a subtle occasional helmet glance or breathing motion if the existing rig supports it. Keep tyres planted. Respect reduced-motion preferences and skip unnecessary movement. Retain the chosen angle across tabs.

### 5. Build a usable interface

Reuse the game's cream panels, dark navy outlines and offset shadows, chunky rounded type, yellow accents, purple selection border and light keycaps. Use real interactive controls. Match the supplied reference at desktop size and use the existing UI system.

| Area | Required behaviour |
| --- | --- |
| Top left | Back arrow, **Garage** title and yellow **07** badge. |
| Top right | **Driver · Kart · Style · Trail · KO · Victory** in that order. Selected tab has a yellow fill. Each tab opens its own panel. |
| Left, bottom | Current kart and driver labels with two rotate buttons and a **Rotate** hint. Make the preview focusable and explain drag and keyboard controls accessibly. |
| Right | Cream rounded panel headed **Kart body**. Two columns by three rows. Selected tile has a purple border and a yellow check. |
| Footer | **Save look** in the same position as the mockup. In 2C.1 leave it visibly disabled with a short on-screen explanation such as “Default look equipped”. Never claim anything was saved. |

**Kart body** grid, in reading order

| Left | Right |
| --- | --- |
| Apex — current red kart, selected | Viper — red sports kart |
| Ruckus — yellow off-roader | Phantom — purple hover kart |
| Checkout — teal shopping trolley | Bunker — olive tracked kart |

Use the actual kart for the Apex thumbnail if an existing thumbnail or cheap one-time render is available. The five upcoming bodies should be recognisable from simple lightweight silhouettes or original static icons, labelled and visibly unavailable. Use existing assets if present. Do not commission or model five vehicles in this phase. No per-card live renderers. Never show a different name on the unchanged Apex preview as if a swap succeeded.

**Driver** shows the current driver selected. **Style** shows Headgear, Wheels and Paint as upcoming options. **Trail**, **KO** and **Victory** each show a concise, category-specific empty state. Keep the preview visible. No popups, fake unlock costs, shops, currencies, extra inventories or persistence.

On narrow screens, place the preview above a compact scrollable panel. Keep Back, active category and rotation controls reachable. Allow horizontal tab scrolling if needed. Ensure the driver and kart remain visible, the page does not overflow sideways and touch gestures stay local to the relevant area. Provide visible keyboard focus, text labels and accessible selected/disabled states.

### 6. Scope and finish quality

No new driver roster, working body swaps, cosmetics, trails, KO effects, victory animations, loadout storage, multiplayer changes, weapons or voice lines. Do not alter handling, hitboxes, damage or existing power-ups. Avoid unrelated refactors and new dependencies. Keep menu selection state local and simple. Use the existing cleanup mechanism for animation, event handlers, listeners and preview-owned resources. Never dispose of shared game assets.

### 7. Verify before handing back

Run the project's available build, type, lint and relevant test commands with its existing package manager. Use the available browser tooling to inspect the actual running game. Fix issues you introduce. Distinguish pre-existing failures from regressions.

- **Visual check** — Capture the default Garage at 1440×810. Compare it side by side with the approved mockup and correct the largest framing, spacing and colour mismatches. Check 1280×720 and 390×844 as well. Inspect front, side and rear for clipping or UI overlap.
- **Interaction check** — Test drag across the panel boundary, pointer release outside the preview, keyboard rotation, switching every tab, disabled options, Escape, Back and window focus loss. Confirm unavailable items never change the preview or pretend to save.
- **Regression check** — Enter and exit ten times. Confirm one active render loop, no accumulating canvases or duplicate inputs, no console errors, no stuck controls and no sound leaks. Start or resume practice, drive, slide, pick up a crate and fire a weapon. Check that the normal HUD and camera return.
- **Performance check** — Where instrumentation exists, compare idle frame time and renderer resource counts on the same browser and resolution after warm-up and after ten visits. Investigate persistent growth. Avoid unsupported FPS claims.

Return a short handoff with the launch command, exact way to enter Garage, changed files, checks passed or blocked, screenshot paths and any visible differences from the reference. If you cannot run a browser, state which visual checks remain unverified and provide a short manual test. Do not claim a visual match without inspecting it. Do not proceed to Phase 2C.2.
