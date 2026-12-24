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

### Game sounds

`public/audio/game/` holds every engine, tyre, collision, weapon, feedback and menu sound. All are cut and layered from studio recordings in the **Sonniss #GameAudioGDC bundles**, by `tools/audio/build.py`. `tools/audio/sources.json` names the bundle and file behind each one.

- **Licence:** Sonniss #GameAudioGDC Bundle Licensing Agreement. Royalty-free for unlimited personal and commercial projects, may be modified, no credit needed. The sounds may not be sold as they are, claimed as our own recordings, or used to train AI. A copy is in each bundle as `License.pdf`.
- **Where from:** copies of the bundles on the Internet Archive, not Sonniss's own site.
- These replace the generated effects in `sfx/`, which the game no longer loads.

Recorded by: 2496SoundEffects - Super Heroes Sound Design; 3maze - Buttons and Switches; 3maze - FINAL IMPACT; Airborne Sound - Elements Metal; Alexander Kopeikin - Black Metal; BlueZone - Heavy Metal Impact Sound Effects; Bluezone Corporation - War Zone (Designed Explosions); Coll Anderson - Car Destruction; David Dumais Audio -SCI-FI UI; Digital Rain Lab - Driving Forces; Double Trouble Audio - Wood Impacts and Debris; Effectsworks - Tech Future; Eiravaein Sound - BigBlock; Gamemaster Audio - Bullet Impact Sounds; Gamemaster Audio - Explosion Sound Pack; Gamemaster Audio - Gun Sound Pack; Gamemaster Audio - Guns, Bullets and Explosions; Gregor Quendel – Designed Fire; InspectorJ - Essentials 03 Fireworks; Ivo Vicic - Bora wind - European local wind; Kpow Sounds - UI SOUNDPACKS; Mechanical Wave - Hits Whoosh; PMSFX - Forgotten Neons; Pole Position - BMW S1000RR HP4 2012; Pole Position - Drone DJI Spreading Wings S900; Pole Position - Husaberg FE501 500cc 2013 dirtbike; Pole Position - M8 Greyhound Armored Car; Pole Position - Skids & Screeches Tarmac; Pole Position - The Burning House Library; Pole Position - Volvo A30E dump truck; Pole Position Production - M1919A4 Browning Machine Gun .30cal on turret; Pole Position Production - Plymouth Hemi Cuda 1971; SoundBits - Just Impacts - Extension II; SoundMorph - ENERGY; SoundMorph - RUPTURE; SoundMorph - STEAMPUNK WEAPONS; Soundrangers - Whooshes And Transitions; Soundreorganized - Keeway TX50 Moped; The AudioVille - Wooden Staffs and Sword Fight.

`Kart_Meme_Preview.mp3` is a listening reference only and is never loaded or built. Effects for the 11 later items are still missing, shown as `null` in `cues.json`.
