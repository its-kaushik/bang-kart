# Assets and licences

All models, textures, signs, weapon icons, garage icons, visual effects, liveries and the arena layout are original and generated in code. Freight company names are invented.

| Asset | Source | Licence |
| --- | --- | --- |
| Baloo 2 font (Latin and Devanagari) | npm `@fontsource/baloo-2` | SIL Open Font License 1.1 |
| Three.js | npm `three` | MIT |

## Audio

Supplied by the owner in `Kart_Meme_VO/`. The game serves unmodified voice lines from `public/audio/`, and a test checks that they match. The old `sfx/` files are unused.

| Files | Source | Licence |
| --- | --- | --- |
| `vo_original/` (14 meme lines) | Edits from public meme uploads, listed in `Kart_Meme_VO/SOURCES.md` | **Not cleared.** The owner must arrange permissions before release |
| `sfx/` (swing, hit, horn, flame, ignite) | Generated weapon sounds, per `SOURCES.md` | Supplied by the owner |

### Game sounds

The 85 game files in `public/audio/game/` use the [Sonniss #GameAudioGDC Bundle licence](https://sonniss.com/gdc-bundle-license/). It permits editing and synchronization in published commercial games without royalties or attribution. Copyright stays with the original owners. Do not redistribute the effects as standalone sounds or a sound library, claim authorship, or use them for AI training. Keep the original recordings outside the repo.

The source files came from Internet Archive's normalized copies of the GDC bundles for [2015](https://archive.org/details/sonniss-gdc-2015-game-audio-bundle-normalized), [2016](https://archive.org/details/sonniss-gdc-2016-game-audio-bundle-normalized), [2017](https://archive.org/details/sonniss-gdc-2017-game-audio-bundle-normalized), [2018](https://archive.org/details/sonniss-gdc-2018-game-audio-bundle-normalized), [2019](https://archive.org/details/sonniss-gdc-2019-game-audio-bundle-normalized), [2020](https://archive.org/details/sonniss-gdc-2020-game-audio-bundle-normalized), [2023](https://archive.org/details/sonniss-gdc-2023-game-audio-bundle-normalized), [2024](https://archive.org/details/sonniss-gdc-2024-game-audio-bundle-normalized) and [2026](https://archive.org/details/sonniss-gdc-2026-game-audio-bundle-normalized). [The source manifest](tools/audio/sources.json) maps every game file to an archive item, exact recording path and edit. The same licence above applies to every row.

| Game cue | Source and use |
| --- | --- |
| Apex | Pole Position, 1972 Porsche 911 ST onboard fast drive. Low running section for idle, loaded flat-six for acceleration. A race-car substitute for a racing kart. |
| Viper | Pole Position, 2016 McLaren 570S onboard exhaust during a fast drive |
| Ruckus | Pole Position, 2017 Arctic Cat SVX 450 snow bike, onboard engine |
| Phantom | Pole Position Production, 2018 Kia Niro hybrid, electric drive and stops. Only the first 65 seconds of the recording are needed. |
| Checkout | Pole Position, 1993 Piaggio Ape TM P703V intake. Hzandbits' loose rolling metal supplies the cart rattle. |
| Bunker | Pole Position, M5 High Speed Tractor, tracked vehicle idling and driving |
| Reverse and speed | SoundHolder, Audi A4 Allroad reversing. Pole Position Production, gusting wind. |
| Drift and brake | Pole Position Skids & Screeches Tarmac. Two different dry tarmac takes for scrub and squeal, wet tyres for braking. |
| Wall tap, crash and scrape | SoundMorph Rupture car and concrete impacts, Alexander Kopeikin steel frame drag |
| Containers and steel posts | SoundBits metal jolt and Pole Position Peugeot impact on steel plates |
| Wooden obstacles | David Dumais Audio wood impact and wood crash with debris |
| Kart bump | Pole Position Car Destruction, two chassis impacts |
| Flamethrower and ignition | SoundMorph Firestorm Flamer attack joined to a Digital Rain Lab gas burner. Gregor Quendel fire burst on the target. The sustained flame is a stand-in for a weapon field recording. |
| Machine gun and impacts | Four individual rounds from Super Thump’s designed M1919 burst. Gamemaster Audio heavy bullet impact for kart panels, 3maze metal hit for steel, Double Trouble Audio wood crack for crates and Olivier Girardot rock strike for walls. |
| Rocket launch, flight and blast | Pole Position The Warfare 2 Library RPG launch, trimmed before its recorded impact. 344 Audio jet blast for flight. Stefano Cremona DeepExplosion02 at the in-game impact. |
| Grenade throw, bounce and blast | Soundrangers fast whoosh, Mechanical Wave bouncing metal, SoundMorph Future Weapons 3 grenade launcher impact (designed effect) |
| Mine drop, blast and expiry | 344 Audio bolt latch followed by two alternate Christophe Davaille 10 kg plate drops, Coll Anderson mortar blast, SoundMorph mine system tail |
| Shield on, hum, block and off | SoundMorph Future Weapons 3 shield start, sustain and release. Mechanical Wave hard metal hit for a block. |
| Bat swing and contact | Justsoundeffects wood stick swish and two Mechanical Wave swishes. Two aluminium bat strikes by Rock The Speakerbox. The local swing pans right to left over the bat’s active window. |
| Horn | c2caudio Space Horn 4. Pitch and level fall as the visible wave expands. |
| Crate pickup and return | Noisecreations ARCADIA item pickup, fascinatedsound power-up |
| Confirmed hit, damage, low health and empty | SoundMorph confirmation beep, Mechanical Wave metal hit, one ShapingWaves stethoscope heartbeat, Pole Position Production Steyr TMP dry fire |
| Knockout, scoring a knockout and respawn | BlueZone District 10 explosion, Noisecreations ARCADIA notification, Gamemaster Audio device power-up |
| Hover, click, open, back, select and confirm | L.A. Sounds hover, Glitchedtones click, Kpow UI packs 13 and 8 for open/back/select, InspectorJ mechanical confirm |

#### Rebuilding the game pack

Put the licensed FLACs in a local folder and name each file by source ID (for example `apex.flac` and `browning.flac`). Run `python3 tools/audio/build.py /path/to/recordings` with NumPy and FFmpeg installed. Each cut lists start and duration in seconds, then optional crossfade length. The optional fourth field describes the one-time attack by source ID, start, duration, join length and optional gain. The mine release leads into the landing about 150 ms after firing. For loops the attack plays only once. The builder trims, fades, applies constant gain with peak headroom, and writes high-quality variable bitrate MP3s. Point sources use mono so Web Audio can position them in the arena. A 120 ms margin on both ends keeps the repeat away from codec boundaries. Only the game files and generated `src/client/audio/recordings.json` ship with the game.

Bellshot Bay keeps its original ship’s bell from the game code. The 12 trail and knockout effect sounds also come from the game code (`src/client/flair/`). The six victory tracks in `public/audio/victory/` are original too, made by `phase-2c5/victory/sounds.mjs` from oscillators and noise, with no samples or borrowed tunes.

`Kart_Meme_Preview.mp3` is a listening reference only and is never loaded or built. Effects for the 11 later items are still missing, shown as `null` in `cues.json`.
