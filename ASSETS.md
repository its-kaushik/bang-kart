# Assets and licences

All models, textures, signs, weapon icons, garage icons, effects, liveries and the arena layout are original and generated in code. Freight company names are invented.

| Asset | Source | Licence |
| --- | --- | --- |
| Baloo 2 font (Latin and Devanagari) | npm `@fontsource/baloo-2` | SIL Open Font License 1.1 |
| Three.js | npm `three` | MIT |

## Audio

Supplied by the owner in `Kart_Meme_VO/`. The game serves unmodified copies from `public/audio/`, and a test checks that they match.

| Files | Source | Licence |
| --- | --- | --- |
| `vo_original/` (14 meme lines) | Edits from public meme uploads, listed in `Kart_Meme_VO/SOURCES.md` | **Not cleared.** The owner must arrange permissions before release |
| `sfx/` (swing, hit, horn, flame, ignite) | Generated weapon sounds, per `SOURCES.md` | Supplied by the owner |

Engines, tyres, collisions, weapons, pickups, knockouts and menu sounds are original. They are made in code when the game loads (`src/client/audio/engines.ts` and `gameSounds.ts`), with no samples or files.

`Kart_Meme_Preview.mp3` is a listening reference only and is never loaded or built. Effects for the 11 later items are still missing, shown as `null` in `cues.json`.
