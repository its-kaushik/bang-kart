# 06 · Audio and cosmetics

## Audio system

The team built its own mixer on the browser's Web Audio. It has separate volume for master, meme voices, effects and engines, sound that pans and fades with distance, one voice line at a time, quieter engines under speech, a limit on simultaneous sounds, and a **streamer mode** that skips explicit lines.

**Nobody listened to the sounds for this audit.** Playback state was checked through the game's own readings and the browser tests. Quality needs human ears.

| Group | Amount | Used in play? |
|---|---|---|
| Generated game sounds (engines, skids, impacts, weapons, menus, bell) | About 40 | Yes |
| Recorded weapon effects (`public/audio/sfx`) | 5 files, 560 kB | Yes: bat swing and hit, horn, flame, ignition |
| Meme voice lines (`public/audio/vo_original`) | 14 files, 2.0 MB | **3 of 14**: Gully Cricket, Jaldi Wahan Se Hato, MKB Aag |
| Generated trail and knockout sounds | 12 | Six knockouts yes. Six trails in the garage only |
| Victory tracks (`public/audio/victory`) | 6 files, 2.1 MB | Yes, on online results |
| Music | 0 | **Missing** |
| Countdown, final seconds, win and lose stings | 0 | **Missing**, apart from victory tracks |

**Unused in play: 11 voice lines** (Ruko Zara, Chappal, Parcel, Paisa Double, Traffic Police, Airstrike, Mr. India, Maaro Mujhe Maaro, Utha Le Re Baba, Control Uday, Teen Guna Lagaan). They ship with the game and play only in the F8 panel.

**Rights.** `ASSETS.md` marks all 14 voice lines "Not cleared". They are cut from public meme uploads, and speakers and original owners are unknown. They are in a public repository and on two public sites.

**Explicit content.** MKB Aag's line is explicit and on by default. Streamer mode is off by default.

**Work by other developers**
- Yashneet's generated engine, driving, collision, weapon and menu sounds are in the game.
- Yashneet's open PR #8 would replace most of them with 85 licensed recordings.
- Saksham added the Bellshot Bay bell.

## Garage

![Garage](screenshots/garage/01-kart.jpg)

Six tabs: Driver, Kart, Style, Trail, KO and Victory. You can turn the kart, preview effects with sound, equip, try in practice and reset. Everything is free and available from the start.

| Category | Planned | Present | Names |
|---|---|---|---|
| Drivers | 12 | **12** | Rookie, Cyber Ninja, Astronaut, Skull Rider, Raccoon, Frog, Shark, Capybara, Monitor Head, Goldfish, Banana, Alien |
| Kart bodies | 6 | **6** | Apex, Viper, Ruckus, Phantom, Checkout, Bunker |
| Headgear | 6 | **6** | Turbo Prop, Glitch Halo, Duck Pilot, Crooked Crown, Wind-Up, Periscope |
| Wheels | 6 | **6** | Pole Position, Neon Circuit, Road Spikes, Jelly Pop, Lava Flow, Donut Drift |
| Paints | 6 | **6** | Carbon Phantom, Liquid Chrome, Neon Tokyo, Molten Core, Galaxy, Comic Chaos |
| Boost trails | 6 | **6, preview only** | Afterburner, Live Wire, Starfall, Pixel Rush, Ink Splash, Quack Attack |
| Knockout effects | 6 | **6** | Comic Boom, RIP, Alien Abduction, Chicken Burst, Black Hole, Soul Departure |
| Victory animations | 6 | **6** | Trophy Flex, Deal With It, Money Rain, Gigachad, Grave Dancing, Accidental Launch |
| Extras | none | 20 colours | Ten primary and ten secondary colours, plus a stock choice in every category |

## Where cosmetics really appear

| | Garage | Practice | Online, seen by others | After respawn | After refresh |
|---|---|---|---|---|---|
| Driver, body, headgear, wheels, paint, colours | Yes | Yes | Yes | Yes | Yes |
| Knockout effect | Yes | Yes | Yes | Yes | Yes |
| Victory animation | Yes | No, practice has no win | Yes, on results | n/a | Yes |
| **Boost trail** | Yes | **No** | **No** | n/a | Saved, never seen |

Trails cannot appear in play because `CombatView.boost` always returns 0 (`src/client/combat/combatView.ts:102`). The garage says so honestly: "Karts cannot boost yet, so trails only show here for now."

**Notes**
- Looks save in the browser only. They do not follow a player to another device.
- Looks cannot change during a match.
- Every body is cosmetic, with its own engine sound but identical handling.
- Afterburner, Live Wire and Black Hole are bright and fast. Nobody has assessed them for photosensitivity. The game does respect the system's reduced-motion setting.
