# Depot 07 · Phase 2C.4 · Task B

All 18 cosmetics are in the Garage's Style tab and in solo practice. Implemented and tested on `main`. The owner has not yet reviewed the look. 2C.5 has not started.

Run it with `npm run dev`, then Escape, **Garage**, **Style**.

## What changed

| Files | Change |
| --- | --- |
| `src/client/cosmetics/coat.ts` (new) | Colours, region masks and paint motion, in one shader hook |
| `src/client/cosmetics/` `paint` `hosts` `finishes` `headgear` `wheels` `index` | Tints, second-colour regions, reactions to hits, `Style` type and `cleanStyle` |
| `src/client/kartView.ts` | `dress()`, slot upkeep across driver and body swaps, flash, `debris()` |
| `src/client/garage/` | Style tab, cached pictures, hidden sitter kart, room for hats in the camera fit |
| `src/client/combat/` `combatView` `fighterView` `wreck`, `src/client/main.ts` | Full look in practice and in knockout debris. `kartDev.styles()` for tests |
| `tests/cosmetics` `tests/bodyEffects`, `e2e/cosmetics` (new) `e2e/garage` `e2e/drivers` | New coverage. Old expectations that Style was empty were updated |
| `phase-2c4/shoot.mjs` (new) | Retakes every picture below from the running game |

No simulation, tuning, collision, weapon, input or audio file changed. No new dependency.

## Decisions to review

- **Colours** were requested with this task and are not in the brief. Ten colours plus Own, for primary and secondary. On Original they recolour the factory paint. Ruckus has a single factory colour, so its fenders take the secondary.
- Choosing a finish starts it in its own colours, so it matches its picture. Original clears the finish and both colours.
- Neon Tokyo keeps its magenta sunset, Comic Chaos its white and cyan, and Galaxy its white stars, whatever the colours.
- Paint motion: a slow gleam (Carbon, Chrome), light running along the lines (Tokyo), breathing seams (Molten), twinkling stars (Galaxy), a stepped shine (Comic).

## Evidence

Pictures are in `implemented/task-b/`, all from the real game.

| Sheet | Shows |
| --- | --- |
| [builds](implemented/task-b/builds.png) | R001 to R006 in the Garage and in practice |
| [matrix-1](implemented/task-b/matrix-1.jpg) [2](implemented/task-b/matrix-2.jpg) [3](implemented/task-b/matrix-3.jpg) [4](implemented/task-b/matrix-4.jpg) | P001 to P084, front and rear |
| [edge](implemented/task-b/edge.png) | The six named driver and hat pairs from four sides |
| [effects](implemented/task-b/effects.png) | Armed, shielded, drifting and knocked out |
| [colours-original](implemented/task-b/colours-original.png), [colours-finishes](implemented/task-b/colours-finishes.png) | Colours on every body and every finish |
| [motion](implemented/task-b/motion.png) | Each finish at four moments |
| `style-*.png` | The Style tab, desktop and 390 px wide |

- **Matrix:** 90 of 90 rows applied through the Garage and into practice by `e2e/cosmetics.spec.ts`, and 90 of 90 reviewed by eye at sheet size by Claude. This covers pairs, not every five-part combination.
- **Tests:** 402 Vitest and 78 Playwright, no console errors. Type checks and build pass. There is no lint script.
- **Physics:** the six dressed builds matched plain Apex on kart state, contact, ammo and health at each of 150 ticks.
- **Frame time**, uncapped 1080p, Apple M5, 2.5 s runs, two each. Means went from 1.6 to 2.1 ms plain to 1.6 to 2.4 ms dressed, 99th percentile from 3.5 to 5.0 ms to 3.5 to 6.6 ms, draw calls from 39 to 57 to 58 to 75.
- **Memory:** five batches of 840 rounds, seven changes each, all ended on 252 geometries, 38 textures, 34 shader programs and a 10.1 to 10.2 MB heap.
- **First use:** the first click on any option with cold caches took at most 22 ms of script and showed within two frames.

Found and fixed on the way: styled wheels flew off white after a knockout, because the fatal hit's flash was copied with them.

## Known limits

- The Task A limits on Viper's and Bunker's hidden wheels, Apex's beacon and paint seams still apply.
- Finishes keep shared textures for the life of the page, at most two per finish.
- Dummies always wear the defaults. Nothing is saved or sent online until 2C.6.
- Invisibility does not exist in the game yet. Hats hang under the kart root, so hiding it hides them.
- Not checked: real phones, integrated graphics, screen readers, Safari, Firefox, sustained 60 Hz on other laptops.
