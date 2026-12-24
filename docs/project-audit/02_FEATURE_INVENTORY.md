# 02 · Feature inventory

**123 features checked.** Groups such as "12 drivers" count once. Missing items are included because the audit brief asked about them.

| Status | Count | Meaning |
|---|---|---|
| VERIFIED | 69 | Seen working in the running game or a browser test |
| IMPLEMENTED | 2 | Code is present, not exercised here |
| PARTIAL | 3 | Works in part |
| PREVIEW ONLY | 1 | Shown only in a preview |
| DISCONNECTED | 2 | Built, but no player route to it in play |
| BROKEN | 2 | Does not behave as a player would expect |
| MISSING | 44 | Not in the game |

Browser tests are the project's own Playwright tests, run again for this audit. Sound was checked by state only, never by ear.

## Driving

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Accelerate, brake, reverse, steer | VERIFIED | `src/shared/kart.ts` | Real key presses, solo and online |
| Handbrake slide | VERIFIED | `src/shared/kart.ts` | Driving browser tests |
| Wall collisions and scraping | VERIFIED | `src/shared/collision.ts` | Driving browser tests |
| Kart-to-kart bumps | VERIFIED | `src/shared/combat/contacts.ts` | Two-browser test |
| Knockback | VERIFIED | `src/shared/combat/` | Horn moved a dummy 2.2 m in the capture run |
| Ramps, decks and falling | VERIFIED | `src/shared/relief.ts` | Two-level map test |
| Chase camera with obstacle avoidance | VERIFIED | `src/client/chaseCamera.ts` | Used in every run |
| Drift boost or any boost | MISSING | none | No boost code in the shared rules |
| Jump and air control | MISSING | none | Controls ignored in the air |
| Different handling per kart | MISSING | none | All bodies share one tuning |

## Input

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Keyboard controls | VERIFIED | `src/client/input.ts` | Real key presses |
| Release keys on focus loss | VERIFIED | `src/client/input.ts` | Browser tests |
| Escape closes a menu form | BROKEN | `src/client/input.ts:45` | Ignored while a text field has focus, which is how the form opens |
| Game controller | MISSING | none | No gamepad code |
| Touch controls | MISSING | none | Tapping did not move the kart |
| Key rebinding | MISSING | none | Fixed table in input.ts |

## Weapons

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Rocket Launcher | VERIFIED | `src/shared/combat/weapons/` | Fired in the running game, plus browser tests |
| Machine Gun | VERIFIED | `src/shared/combat/weapons/` | Fired in the running game, plus browser tests |
| Grenade | VERIFIED | `src/shared/combat/weapons/` | Fired in the running game, plus browser tests |
| Landmine | VERIFIED | `src/shared/combat/weapons/` | Fired in the running game, plus browser tests |
| MKB Aag, upgraded flamethrower (special 6) | VERIFIED | `src/shared/combat/weapons/` | Fired in the running game, plus browser tests |
| Energy Shield | VERIFIED | `src/shared/combat/weapons/` | Fired in the running game, plus browser tests |
| Gully Cricket (special 16) | VERIFIED | `src/shared/combat/weapons/` | Fired in the running game, plus browser tests |
| Jaldi Wahan Se Hato (special 13) | VERIFIED | `src/shared/combat/weapons/` | Fired in the running game, plus browser tests |
| Ruko Zara, Sabar Karo (special 1) | MISSING | none | Voice line only, in the F8 panel |
| Legendary Chappal (2) | MISSING | none | Voice line only, in the F8 panel |
| Pass the Parcel (3) | MISSING | none | Voice line only, in the F8 panel |
| Paisa Double (4) | MISSING | none | Voice line only, in the F8 panel |
| Delhi Traffic Police (5) | MISSING | none | Voice line only, in the F8 panel |
| Airstrike (7) | MISSING | none | Voice line only, in the F8 panel |
| Mr. India (8) | MISSING | none | Voice line only, in the F8 panel |
| Maaro Mujhe Maaro (9) | MISSING | none | Voice line only, in the F8 panel |
| Utha Le Re Baba (10) | MISSING | none | Voice line only, in the F8 panel |
| Control Uday, Control (12) | MISSING | none | Voice line only, in the F8 panel |
| Teen Guna Lagaan (14) | MISSING | none | Voice line only, in the F8 panel |

## Combat systems

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Health, knockout and respawn | VERIFIED | `src/shared/combat/damage.ts` | Practice and online runs |
| Spawn protection | VERIFIED | `src/shared/combat/` | Browser test and capture |
| Crates with random weapons | VERIFIED | `src/shared/combat/world.ts` | Collected online in the full match |
| Crate contention: one winner | VERIFIED | `src/shared/combat/world.ts` | Two-browser test |
| Burning and fire trails | VERIFIED | `src/shared/combat/fire.ts` | Browser tests |
| Projectile returns with the bat, including a perfect hit | VERIFIED | `src/shared/combat/weapons/bat.ts` | Browser tests |
| Smoke and fire at low health | VERIFIED | `src/client/combat/combatView.ts` | Seen in play |
| Knockout credit for shoves, assists | MISSING | none | Last damage only |
| Health pickups or repair | MISSING | none | Health returns only on respawn |

## Maps

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Depot 07 | VERIFIED | `src/shared/map.ts` | Driven and photographed, solo and online |
| Bellshot Bay | VERIFIED | `src/shared/arenas/bellshot/` | Driven and photographed, two-browser test |
| Interactive ship's bell | VERIFIED | `src/client/scenery.ts` | Two-browser map test |
| Map choice with pictures | VERIFIED | `src/client/screens/screens.ts` | Title screen and lobby |
| Hazards | MISSING | none | Water is decoration |
| Destructible scenery | MISSING | none | Not found |
| Map vote or rotation | MISSING | none | Not found |

## Multiplayer

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Private rooms with codes and invite links | VERIFIED | `src/server/game.ts` | Three separate browsers, normal server |
| Server decides all results | VERIFIED | `src/server/room.ts` | Code, network tests, matching results in every browser |
| Prediction and correction | VERIFIED | `src/client/net/predictor.ts` | Latency browser tests |
| Movement, weapon, pickup and score sync | VERIFIED | `src/shared/net/codec.ts` | Full match and browser tests |
| Looks and knockout effects sync | VERIFIED | `src/shared/net/looks.ts` | Looks identical in every browser |
| Eight players | VERIFIED | `src/server/room.ts` | Browser load tests |
| Late joining | VERIFIED | `src/server/room.ts:112` | Joined one minute into a real match |
| Recover from a dropped line | VERIFIED | `src/client/net/connection.ts` | Recovered in 0.8 s with score kept |
| Return after a page refresh | VERIFIED | `src/server/room.ts:117` | Same seat and score |
| Fair handling of leaving mid-match | BROKEN | `src/server/room.ts:117` | Returns at full health with no death. Leavers vanish from results |
| Host change | VERIFIED | `src/server/room.ts` | Host left, next player took over |
| Remove a player | PARTIAL | `src/server/game.ts` | Works, but the player can rejoin at once with the same code |
| Ping and connection warnings | VERIFIED | `src/client/net/matchHud.ts` | Seen in play |
| Public website with working multiplayer | PARTIAL | `DEPLOYMENT.md` | Railway answers. The repository's homepage link, on Vercel, has no server |
| Public matchmaking | MISSING | none | Not found |
| Computer-driven opponents | MISSING | none | Practice targets only |
| Spectating | MISSING | none | Not found |

## Modes and match flow

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Solo practice with drills | VERIFIED | `src/client/combat/practiceTools.ts` | Played |
| Online free-for-all | VERIFIED | `src/server/room.ts` | Full 300 s match on the normal server |
| Countdown, clock and standings | VERIFIED | `src/client/net/matchHud.ts` | Seen in play |
| Tab scoreboard | VERIFIED | `src/client/net/matchHud.ts` | Seen in play |
| Results and ranking | VERIFIED | `src/shared/net/rules.ts` | Identical in both browsers checked |
| Rematch | VERIFIED | `src/server/room.ts` | Scores and health reset |
| Shared wins | VERIFIED | `src/shared/net/rules.ts` | Unit tests and probe |
| Choose match length or score limit | DISCONNECTED | `src/server/room.ts` | The server supports length, but only as a developer command |
| Team mode | MISSING | none | Not found |
| Racing | MISSING | none | Not found |
| Custom game rules | MISSING | none | Not found |
| Overtime | MISSING | none | Not found |

## Audio

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Mixer with volumes and mutes | VERIFIED | `src/client/audio/manager.ts` | Browser tests. Not listened to |
| Engine sounds for six bodies | VERIFIED | `src/client/audio/engines.ts` | Browser tests. Not listened to |
| Driving, weapon and menu sounds | VERIFIED | `src/client/audio/gameSounds.ts` | Browser tests. Not listened to |
| Three connected voice lines | VERIFIED | `Kart_Meme_VO/audio/cues.json` | Captions seen, browser tests |
| Eleven other voice lines | DISCONNECTED | `public/audio/vo_original/` | Play only in the F8 panel |
| Voice captions | VERIFIED | `src/client/combat/practiceTools.ts` | Seen in practice, element is live online |
| Streamer mode | VERIFIED | `src/client/audio/settings.ts` | Browser test |
| Music | MISSING | none | Not found |
| Countdown and end-of-match sounds | MISSING | none | Only victory tracks exist |

## Garage and cosmetics

| Feature | Status | Source | Evidence |
|---|---|---|---|
| 12 drivers | VERIFIED | `src/client/drivers/` | Every one selected and shown |
| 6 kart bodies | VERIFIED | `src/client/bodies/` | Every one selected and shown |
| 6 headgear | VERIFIED | `src/client/cosmetics/` | Every one selected and shown |
| 6 wheel sets | VERIFIED | `src/client/cosmetics/` | Every one selected and shown |
| 6 paint finishes | VERIFIED | `src/client/cosmetics/` | Every one selected and shown |
| Primary and secondary colours | VERIFIED | `src/client/cosmetics/coat.ts` | Browser tests |
| 6 boost trails | PREVIEW ONLY | `src/client/combat/combatView.ts:102` | Garage only, because nothing boosts |
| 6 knockout effects | VERIFIED | `src/client/flair/` | Previewed, and seen in play |
| 6 victory animations | VERIFIED | `src/client/victory/` | Previewed, and played on online results |
| Saved looks | VERIFIED | `src/client/loadout.ts` | Kept after a refresh, knockout and respawn |
| Unlocks or earning cosmetics | MISSING | none | Everything is free |

## Screens and access

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Title, create, join, settings, lobby, results, menus | VERIFIED | `src/client/screens/` | All photographed |
| Clear error messages | VERIFIED | `src/client/screens/screens.ts` | Missing name, unknown room, removal by host and unreachable server seen |
| In-game HUD | VERIFIED | `src/client/combat/hud.ts` | Photographed at five sizes |
| Controls help in practice | VERIFIED | `index.html` | Seen |
| Controls help online | MISSING | `src/client/screens/screens.css:144` | The card is hidden online |
| Reduced-motion support | IMPLEMENTED | several | In code and covered by tests, not reviewed by eye |
| Phone layout of menus | PARTIAL | `src/client/screens/screens.css` | Menus adapt, but the game cannot be driven |
| Graphics settings | MISSING | none | Not found |

## Extra tools

| Feature | Status | Source | Evidence |
|---|---|---|---|
| F8 sound test panel | VERIFIED | `src/client/audio/testPanel.ts` | Opened |
| F9 network figures | IMPLEMENTED | `src/client/net/netStats.ts` | Needs ?netstats on normal builds. Not opened |
| Practice debug readout | VERIFIED | `src/client/ui.ts` | Always visible in practice |
| kartDev browser hooks | VERIFIED | `src/client/main.ts` | Used by this audit. Present in public builds |
| Server health page | VERIFIED | `src/server/main.ts` | Read locally and on Railway |

## Wider systems

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Accounts and profiles | MISSING | none | No code found |
| Friends and parties | MISSING | none | No code found |
| Text chat | MISSING | none | No code found |
| Emotes | MISSING | none | No code found |
| Experience and currency | MISSING | none | No code found |
| Achievements | MISSING | none | No code found |
| Statistics and match history | MISSING | none | No code found |
| Analytics | MISSING | none | No code found |
| Replays and clips | MISSING | none | No code found |
| Admin and moderation tools | MISSING | none | No code found |

## Unexpected finds

Things the audit brief did not list, or that the documents do not mention:

1. **Two live websites**, although the documents say nothing is deployed.
2. **A second, two-level map** with an interactive ship's bell.
3. **A public repository**, although the notes call it private.
4. **Fire that stays on the ground** and burns whoever drives through it.
5. **A timing contest on the bat**, with a perfect window and early or late feedback.
6. **A sound test panel (F8)** in every build, able to play all 14 voice lines.
7. **Practice drills** where dummies shoot at you on request.
8. **Streamer mode** for explicit lines.
9. **An open audio overhaul** with 85 licensed recordings, waiting in PR #8.
10. **Reduced-motion support** across the menus, camera and effects.
11. **Network figures** for any player who adds `?netstats` to the address.
