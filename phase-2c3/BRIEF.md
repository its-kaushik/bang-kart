# Depot 07 • Phase 2C.3 | Six kart bodies

**Player test** — Put Capybara in Checkout. Spin the trolley around. Pick Bunker without losing Capybara, then switch to Goldfish without losing Bunker. Try that pair in practice. Reset, drive, drift and use a weapon. Switch back to Apex. Every driver and kart pairing should work just as well as this sequence.

## Read first

2C.1 and 2C.2 are reported complete. Inspect this checkout to see how they actually work. Read the applicable AGENTS.md and CLAUDE.md, inspect local changes, and preserve existing work. Check the present garage, driver catalogue, practice entry, player visuals, materials, steering and effects code. Use the project's actual stack, names and test commands. Summarise your approach briefly, then implement and verify the assigned task. No new physics, package dependencies or parallel menu system are needed.

Open all four images alongside this brief in an image viewer. Keep them out of the shipping game.

| Reference | Use |
| --- | --- |
| 01-current-game.webp | Original live visual style, player scale, framing and default red Apex. The current running game is authoritative. |
| 02-approved-garage.png | Original garage composition. Preserve the working controls from 2C.1 and 2C.2 even where the mockup differs. |
| 03-approved-karts.png | Six approved silhouettes and design details. Ignore the placeholder helmet and older orange Apex. |
| 04-kart-views.png | New simplified front and rear concepts with Rookie for scale. These are illustrative. Never add the extra nose exhausts shown on Apex. Use the existing model. |

**Ownership** — Codex does A first. Claude does B after A is available in the same checkout. A single agent can do both sequentially if requested. Avoid simultaneous edits to shared files. Never reset, discard, commit or push unrelated changes.

### Non-negotiable gameplay behaviour

- Six cosmetic appearances on the existing kart. Retain identical acceleration, speed, mass, braking, steering, drift, ground contact, jumps, boosts, hitboxes, weapon origins and targeting rules. Leave sound, networking, map and chase camera behaviour alone.
- Match the existing visual footprint. Measure Apex first. Keep the driver, steering contact points and road line consistent. If the model feels too big for its collider, reshape the art. Wheels, treads and hover pods are visual attachments. They must never feed dimensions or transforms back into physics.
- No driver is baked into a kart. Reuse all 12 existing drivers and their working motions. Preserve current defaults and IDs. Swapping one part must leave the other selection intact.
- Scope ends at the completed Garage and the same temporary practice selection flow used by 2C.2. Save/load, persistent inventory, online loadouts, custom wheels, paints, headgear, trails and new weapons are later work.

## Task A • Codex | Models and isolated verification

### A1. Establish the mounting points

Inspect the existing Apex mesh and how 2C.2 attaches the active driver. Record axes, units, seat position, steering pivot, hands, wheel centres, ground plane, effect anchors and rendering ownership. Reuse the existing kart visual interface if present. If a visual detail is hardwired into gameplay, isolate only the smallest necessary visual seam and document it. Keep Garage UI, game rules and practice selection untouched.

Build a small catalogue using the current Garage IDs and order. Each entry must provide a display name and a way to create its visual. Resolve unknown or missing IDs to Apex. Preserve the original default model and behaviour. Avoid building a second copy of Apex under the selected body. One visual per kart, one driver per visual. A fresh instance should not share mutable pose or animation state with another.

### A2. Build the five additional bodies

Start with Checkout and Phantom to test nonstandard shapes early. Then finish Ruckus, Viper and Bunker. Match the existing outline width, flat cel shading, simple geometry and clean contact shadows. Inspect the backs as carefully as the fronts.

| Body | Defining appearance | Motion and constraints |
| --- | --- | --- |
| Apex | Existing red open kart, white stripes, yellow hubs, black roll hoop, rear exhausts. | Reference for size and handling. Retain the original visual. |
| Viper | Low red wedge, open cockpit, sharp pale-blue headlamps, side intakes, full-width rear light bar and two triangular tailpipes. | Steer front wheels inside the arches. Keep the rear deck below the driver's shoulders. |
| Ruckus | Yellow off-roader, chunky tyres, four rally lamps, black roll cage, red springs and a small rear spare. | Build the lifted illusion into the panels. Keep tyres grounded and the spare below the helmet. No extra ground clearance. |
| Phantom | Purple angular hull, four flat hover discs with cyan bands and twin cyan rear rings. | Hide regular tyres. Leave a thin visual air gap with a contact shadow. Use flat bright accents. No flight, extra lights, boost or airborne immunity. |
| Checkout | Silver supermarket trolley, chunky open lattice, teal rear handle, four orange-hub casters and a tiny motor underneath. | Sit the driver inside the basket with face and hands visible. Keep the handle below the helmet in chase view. Use a few combined bars. No dense wire mesh. |
| Bunker | Olive mini tracked kart, open seat, rear exhaust stacks, yellow-black hazard bands, antenna and two treads. | No turret. Animate wheels inside the tracks or scroll a simple tread pattern using signed speed. Avoid a scene node per tread link. No extra armour. |

Optional visual flourishes after core checks pass: let a Checkout caster briefly wobble as a slide ends and let Phantom's cyan rings brighten under throttle. Drive both from the existing update path. Keep motion subtle and disable decorative movement with reduced motion. Do not move the camera, driver hands, physics root or weapon spawns to achieve these effects.

### A3. Verify and hand off

- Use the actual model builders in the existing test or preview tooling. If a private preview is necessary, keep it out of production imports. Exercise six body IDs, twelve driver IDs, all 72 pairs and fallback. Confirm each pair constructs, updates and releases cleanly with finite transforms. Test the same body twice with independent state. An automated construction pass alone cannot establish that poses look right.
- Capture front and chase views with Rookie for all six. Inspect the actual rendered models. Check Ruckus with Banana, Checkout with Monitor Head, Viper with Shark, Phantom with Goldfish and Bunker with Alien for clipping. If browser access is unavailable, explicitly flag those checks for B.
- Compare object and draw-call costs against Apex in the same scene where measurements are available. Keep resources reusable and dispose only what the instance owns. Use one renderer and the existing update loop.
- Run applicable repository checks. Write **phase-2c3/TASK-A-HANDOFF.md** with real source paths, IDs, actual creation, attachment, update and disposal calls, default fallback, driver ownership, visual effect hooks, test results, screenshots and outstanding issues. Include which files B needs if agents have separate checkouts. Stop after A when assigned A only.

## Task B • Claude Code | Garage and practice

Read phase-2c3/TASK-A-HANDOFF.md and inspect the actual implementation. Confirm the 2C.2 Driver tab, practice flow and A's six bodies exist together. If a dependency is missing, identify the missing paths before trying to rebuild it. Keep working models intact unless a measured integration issue requires a correction.

### B1. Turn the Kart tab into a real picker

- Replace the unavailable kart tiles with the six working options in the existing two-column grid. Use Apex and Viper in row one, Ruckus and Phantom in row two, Checkout and Bunker in row three. Keep all six unlocked.
- Match the Driver tab's working interaction patterns. Use actual model thumbnails with consistent angle, framing and lighting. Reuse its thumbnail cache or generate one-time thumbnails. Do not start six WebGL contexts or keep six independent scenes animating.
- A selection updates the active preview, name, check mark and accessible selected state immediately. Preserve the active driver, orbit angle, panel focus and scroll. Preserve the chosen kart when changing drivers or tabs. Rapid input must leave only the final choice visible.
- Support mouse, touch and existing keyboard navigation. Arrow keys on the grid navigate, while the preview's rotate controls retain their own bindings. Preserve Back, Escape, reduced motion and narrow screen behaviour. Ensure all six remain reachable.
- Extend the existing temporary practice action to work from Driver and Kart using the same selected pair. Keep existing cancel semantics. Do not enable permanent Save look. Do not introduce a second copy of the selection state.

### B2. Verify the actual driving loop

Apply the pair through the existing practice visual path. Preserve input, camera, game state and sound. On reset or respawn, restore the tested pair for the remainder of that practice run. Keep the prior default behaviour when the test ends. No changes to other players, bots or online messages.

Check visible wheel steering, reverse, drift, ground contact and existing effects. Watch for old wheels under Phantom, leftover basket bars, duplicate steering wheels, stray shadows, or a hidden driver's attachments. Check that active shield, damage, invisibility and other appearance effects cover every visible body component where implemented. Preserve existing weapon origins and hit rules. Test firing near the taller bodies for distracting self-occlusion.

### B3. Release checks

1. Run the opening player test. Check return to Apex and reopening the Garage.
2. Exercise all 72 pairings through the integrated selection path. Prefer a temporary automated pass that renders front and chase contact sheets with labels. Inspect the sheets for floating hands, clipped helmets and obscured drivers. Distinguish pairs constructed from pairs visually reviewed.
3. Drive all six bodies in practice. Check reset, drift, pickup and weapon activation. Verify physics settings and collider shapes are independent of selected body. Where practical, replay the same fixed inputs and compare against Apex under identical initial conditions.
4. Rapidly alternate Checkout, Bunker and Phantom, then change drivers. Repeat ten Garage entry/exit cycles. Check for stuck inputs, duplicate listeners, orphaned models, console errors and resource growth after caches warm. Check desktop and narrow layouts.
5. Run existing tests, type checks, lint and production build where defined. Record actual results, including any pre-existing failures. Do not infer today's test count from an earlier phase.
6. Return a concise report with launch instructions, files changed, tested combinations, actual screenshots, performance observations, unverified checks and known defects. Fix regressions caused by this phase before handing back. Stop at 2C.3.
