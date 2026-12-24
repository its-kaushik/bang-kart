# Kart Arena · Master game audit

This file contains the whole audit, so it can be read without the repository. Pictures are in `screenshots/`.

**Terms.** *KO* means knocking a kart out. *Shared rules* means the game code used by both browser and server. *Crate* means a pickup that gives a random weapon.

## Contents

- 01 · Executive summary
- 02 · Feature inventory
- 03 · Gameplay and combat
- 04 · Multiplayer
- 05 · Maps and modes
- 06 · Audio and cosmetics
- 07 · Technical architecture
- 08 · Bugs and performance
- 09 · Team contributions
- 10 · Recommended roadmap

---

## 01 · Executive summary

**Kart Arena** is a free-for-all kart combat game in the browser, with cel-shaded graphics and Indian meme humour. Friends join a private room by link and fight for five minutes with weapons from crates.

| | |
|---|---|
| Audited commit | `822a591de315afe296ae8a773f139cc130800c8d`, latest `origin/main` |
| Audit date | 24 December 2026 |
| Method | Code reading, all project tests, and scripted play in real Chrome sessions. No human playtest |
| Features checked | 123 |

![Title screen](screenshots/screens/02-title-bellshot-bay.jpg)

### Verdict

**The foundation is strong and the game is playable today. The next gains come from movement, variety and a real playtest, not from more infrastructure.**

A full five-minute match ran correctly on an ordinary server with four separate players. It covered joining by link, a late arrival, a dropped connection, matching results and a victory animation. For a project whose whole history fits in one day, the engineering quality is unusually high.

The game is thinner than its presentation suggests. The garage offers 54 finished cosmetics, while combat has 8 weapons, one mode and no boost. Most of the promised meme powers do not exist yet.

### At a glance

| Status | Features |
|---|---|
| VERIFIED | 69 |
| IMPLEMENTED | 2 |
| PARTIAL | 3 |
| PREVIEW ONLY | 1 |
| DISCONNECTED | 2 |
| BROKEN | 2 |
| MISSING | 44 |

| Area | State |
|---|---|
| Driving | Works well. No boost, jump or drift reward |
| Weapons | 8 of 8 built weapons work. 6 standard and 3 special, with the flamethrower counted in both |
| Specials | **3 of 14**. The other 11 have only a voice line |
| Maps | 2, both playable alone and online |
| Modes | 2: solo practice and online free-for-all |
| Multiplayer | Works for 2 to 8 friends in private rooms |
| Cosmetics | 54 across eight categories. The 6 trails show only in the garage |
| Tests | 1,105 unit and network tests pass. Browser tests: 133 passed, 0 failed |
| Speed | 60 fps on an Apple M5. Ordinary laptops not tested |

### Five most urgent concerns

1. **The public link is wrong.** The repository's homepage opens a copy at Vercel where creating a room always fails. A working copy runs on Railway.
2. **Invited friends are never shown the controls.** The help card appears only in practice.
3. **The meme recordings are not cleared for use**, and they are in a public repository and on public sites. One is explicit and on by default.
4. **Fights lack depth.** Movement has no payoff, three of the eight crates rarely or never score, and simulated results favour the flamethrower heavily.
5. **Leaving can be rewarded.** Anyone away for over 3 s returns with full health and no death, and leavers vanish from the results.

### Strongest assets

- One set of game rules shared by practice, server and browser.
- Clear, characterful art made entirely in code, so the first load is only 1.4 MB.
- Two genuinely original weapons: the timed cricket bat and the horn.
- Knockout and victory effects that are funny to watch.
- Thorough automated tests.

### Recommended next step

A short **"Friends' night"** milestone: one correct link, controls shown online, the leaving loophole closed, a decision on the recordings, drift-to-boost with the finished trails, and a real playtest with 6 to 8 people. Details are in file 10.

### What this audit could not establish

- Whether the game is fun. Nobody played it for this report.
- How it sounds.
- How it runs on ordinary laptops, phones, Safari or Firefox.
- How it plays between people on different home networks.

### Files

| File | Content |
|---|---|
| 02 | Every feature with its status |
| 03 | Driving, weapons, balance, problems and opportunities |
| 04 | Multiplayer design and test results |
| 05 | Maps, modes and match flow |
| 06 | Audio and cosmetics |
| 07 | Architecture |
| 08 | Bugs and performance |
| 09 | Who built what, and unmerged work |
| 10 | Roadmap |

---

## 02 · Feature inventory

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

### Driving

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

### Input

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Keyboard controls | VERIFIED | `src/client/input.ts` | Real key presses |
| Release keys on focus loss | VERIFIED | `src/client/input.ts` | Browser tests |
| Escape closes a menu form | BROKEN | `src/client/input.ts:45` | Ignored while a text field has focus, which is how the form opens |
| Game controller | MISSING | none | No gamepad code |
| Touch controls | MISSING | none | Tapping did not move the kart |
| Key rebinding | MISSING | none | Fixed table in input.ts |

### Weapons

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

### Combat systems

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

### Maps

| Feature | Status | Source | Evidence |
|---|---|---|---|
| Depot 07 | VERIFIED | `src/shared/map.ts` | Driven and photographed, solo and online |
| Bellshot Bay | VERIFIED | `src/shared/arenas/bellshot/` | Driven and photographed, two-browser test |
| Interactive ship's bell | VERIFIED | `src/client/scenery.ts` | Two-browser map test |
| Map choice with pictures | VERIFIED | `src/client/screens/screens.ts` | Title screen and lobby |
| Hazards | MISSING | none | Water is decoration |
| Destructible scenery | MISSING | none | Not found |
| Map vote or rotation | MISSING | none | Not found |

### Multiplayer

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

### Modes and match flow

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

### Audio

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

### Garage and cosmetics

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

### Screens and access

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

### Extra tools

| Feature | Status | Source | Evidence |
|---|---|---|---|
| F8 sound test panel | VERIFIED | `src/client/audio/testPanel.ts` | Opened |
| F9 network figures | IMPLEMENTED | `src/client/net/netStats.ts` | Needs ?netstats on normal builds. Not opened |
| Practice debug readout | VERIFIED | `src/client/ui.ts` | Always visible in practice |
| kartDev browser hooks | VERIFIED | `src/client/main.ts` | Used by this audit. Present in public builds |
| Server health page | VERIFIED | `src/server/main.ts` | Read locally and on Railway |

### Wider systems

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

### Unexpected finds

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

---

## 03 · Gameplay and combat

**How to read this file.** *Observed* means seen in the running game or measured. *Rule* means read from the code. *Opinion* is design judgement. Nobody other than the audit scripts played the game for this report, so fun is assessed by reasoning and not by playtest.

### Driving

All values are in `src/shared/tuning.ts` and `src/shared/kart.ts`.

| Property | Value |
|---|---|
| Top speed, reverse | 22 m/s, 8 m/s |
| Time to top speed | about 1.8 s (acceleration falls from 16 to 9 m/s²) |
| Braking, coasting | 31.5 m/s², 7 m/s² |
| Turn rate | 2.7 rad/s slow, 1.95 rad/s fast. Minimum radius 3 m |
| Grip | 9.5, dropping to 2.3 on the handbrake |
| Handbrake | Turns 1.6 times faster, 65% power, extra drag 6. The slide is limited, so the kart cannot spin out |
| Wall contact | 22% bounce above 4 m/s. Karts straighten along the wall |
| Kart contact | 25% bounce, equal mass for every body |
| Gravity | 22 m/s². Only matters when dropping off the Bellshot Bay deck |
| Camera | 6 m behind (6.9 at speed), 3.5 m up, field of view 62° to 70°, avoids obstacles |

- **All six bodies drive identically.** They are cosmetic.
- **There is no boost, jump, drift reward or air control.** The handbrake slide loses speed, so it helps only in tight turns.
- **Input is keyboard only.** W A S D or arrows, Shift, Space, R (practice), Esc, Tab. There is no controller, touch or key rebinding.

### Combat rules

| Rule | Value |
|---|---|
| Health | 100. It never recovers except by respawning |
| Respawn | 2 s, then 1.5 s of protection that ends on firing |
| Weapon slot | One. You cannot swap or drop a weapon, only use it up |
| Crates | Ready again after 5 s. All eight weapons are equally likely, **12.5% each** |
| Scoring | 1 per knockout. Knocking yourself out costs nothing except a death |
| Credit | The last source of damage. No assists, and no credit for shoving someone into danger |

### The eight working weapons

All eight come from ordinary crates in practice and online. Number keys 1 to 8 also equip them in practice. All were fired in the running game (`screenshots/weapons/`) and all are covered by browser tests.

| # | Weapon | Ammo | Numbers | Effects and voice | Counterplay |
|---|---|---|---|---|---|
| 1 | **Rocket Launcher** `rocket` | 1 | 42 m/s, lasts 3 s, 100 direct, 60 splash falling to 0 over 4 m, shove 11 | Trail, blast, shake. No voice | Dodge, cover, shield, bat, horn |
| 2 | **Machine Gun** `machineGun` | 20 | 10 per hit, 10 shots a second, 48 m, instant. A knockout takes 1 s of steady hits | Muzzle flash, tracers | Break line of sight, shield |
| 3 | **Grenade** `grenade` | 2 | 1.6 s fuse, 100 within 2 m falling to 0 at 6 m, shove 15. Landing marker shown | Pulsing fuse, blast | Leave the marker, bat, horn |
| 4 | **Landmine** `landmine` | 3 | Arms in 0.8 s, lasts 15 s, 2 m trigger, 100 within 2.4 m falling to 0 at 4.5 m. Up to six per kart | Blinking light | See it and steer round it, horn pushes it |
| 5 | **MKB Aag** `flamethrower` (special 6) | 5 s fuel | 40 damage a second, 8 m, cone widens 17° to 30°, burn 5 a second for 2 s, leaves fire trails, pushes you back | Flames, fire patches, *"Maa ka bhosda, aag!"* (explicit) | Distance, cover, shield |
| 6 | **Energy Shield** `shield` | 5 s | Blocks all damage but not shoves. Warns 1.5 s before ending. You cannot fire while it holds the slot | Bubble, hum | Wait, or shove |
| 7 | **Gully Cricket** `bat` (special 16) | 3 swings | 3 m reach. A 0.1 s perfect window returns a projectile 1.5 times faster. Shove 12, **no damage** | "SIXER!", *"Sahi khel gaya!"* | Stay out of reach |
| 8 | **Jaldi Wahan Se Hato** `horn` (special 13) | 1 | 90° cone, 12 m, shove 15 falling to half, turns projectiles and pushes mines, **no damage** | Shockwave, *"Jaldi wahan se hato!"* | Stay behind or behind cover |

**The numbering overlaps.** The six standard weapons are 1 to 6. The fourteen approved specials include MKB Aag, which is the upgraded standard flamethrower. So the plan is 19 distinct weapons, and 8 exist.

### The eleven missing specials

None has any gameplay code. Each has a recorded voice line that plays only in the F8 sound panel, and each has empty slots for its effect sounds.

| Special | Approved idea |
|---|---|
| 1 Ruko Zara, Sabar Karo | Freeze nearby projectiles, then release them along your heading |
| 2 Legendary Chappal | A returning slipper that grows with every catch |
| 3 Pass the Parcel | A sticky bomb passed on by touching another kart |
| 4 Paisa Double | A gate that doubles projectiles passing through |
| 5 Delhi Traffic Police | Hook and tow a rival for 4 s |
| 7 Airstrike | Aim a line of bombs, with a 2 s warning |
| 8 Mr. India | 8 s of invisibility and one ram knockout |
| 9 Maaro Mujhe Maaro | Absorb damage for 4 s, then release it as a shockwave |
| 10 Utha Le Re Baba | A giant hand lifts the kart for a ground slam |
| 12 Control Uday, Control | Reverse a rival's steering for 4 s |
| 14 Teen Guna Lagaan | Three decoys, one of which you can swap with |

### Pacing and balance, simulated

Twelve matches per row, 300 s each, on the real game rules. Every kart used the same simple script: fetch the nearest crate, chase the nearest rival, fire when lined up. **These are not people.** The scripts never dodge, time a bat swing or play for position. Use the numbers to compare weapons and maps, not to predict real scores.

| Map and karts | KOs per 5 min match | Seconds between KOs | Self-KO share | Time holding a weapon | Mean speed |
|---|---|---|---|---|---|
| Depot 07, 2 karts | 9.3 | 32.1 | 15% | 81% | 8.7 m/s |
| Depot 07, 4 | 30.3 | 9.9 | 14% | 72% | 8.9 m/s |
| Depot 07, 8 | 82.2 | 3.7 | 15% | 67% | 8.5 m/s |
| Bellshot Bay, 2 | 5.7 | 52.9 | 12% | 53% | 13.3 m/s |
| Bellshot Bay, 4 | 19.9 | 15.1 | 10% | 57% | 10.9 m/s |
| Bellshot Bay, 8 | 57.3 | 5.2 | 8% | 59% | 10.7 m/s |

**Knockouts per crate collected, by weapon**

| Weapon | Depot 07, 2 karts | Depot 07, 4 | Depot 07, 8 | Bellshot Bay, 2 | Bellshot Bay, 4 | Bellshot Bay, 8 |
|---|---|---|---|---|---|---|
| MKB Aag (flamethrower) | 0.96 | 1.02 | 1.00 | 1.27 | 1.32 | 1.32 |
| Landmine | 0.60 | 0.91 | 1.44 | 0.70 | 0.62 | 1.02 |
| Machine Gun | 0.43 | 0.44 | 0.48 | 0.48 | 0.64 | 0.58 |
| Rocket Launcher | 0.37 | 0.29 | 0.44 | 0.17 | 0.19 | 0.37 |
| Grenade | 0.13 | 0.24 | 0.32 | 0.09 | 0.20 | 0.22 |
| Energy Shield | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| Gully Cricket | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| Jaldi Wahan Se Hato | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |

What this suggests, to be checked with people:

- **MKB Aag is the strongest crate** in most rows, at 0.96 to 1.32 knockouts each.
- **Landmines scale with crowds**, from 0.60 with two karts to 1.44 with eight. Scripts do not avoid mines, so this is overstated.
- **Grenades are the weakest damaging weapon**, at 0.09 to 0.32.
- **Three of the eight crates (37.5%) cannot score directly.** The shield and horn never can. The bat can only by returning a projectile.
- **Bellshot Bay is too large for two players.** Knockouts came every 53 s, against 5 s with eight.

### Five players' views (opinion)

| Player | Likely first ten minutes |
|---|---|
| **New player** | The title screen is clear and driving is forgiving. Practice explains the controls. **A friend who follows an invite link never sees them**, because the controls card is hidden online |
| **Casual group** | Starting is quick: one link, one name, one button. The voice lines and knockout effects give early laughs. With three voice lines and one mode, novelty may run out within a few matches |
| **Competitive player** | Prediction, clear timings and the bat's perfect window are good foundations. Movement offers little to master, and random equal crates decide many fights |
| **Low-end laptop** | There are no graphics settings to turn down. Bellshot Bay draws about 1.1 million triangles a frame. Not tested on such a machine |
| **Player with latency** | Automated runs held up at 50 to 200 ms. Your own kart responds at once. Hits are judged on the server's current positions without rewinding, so fast shots need some lead |

### Design assessment (opinion, 1 to 5)

| Quality | Score | Reason |
|---|---|---|
| Driving feel | 3 | Responsive and stable, but no burst of speed or trick to look forward to |
| Combat feel | 4 | Strong feedback: hit direction, shake, smoke at low health, distinct knockouts |
| Weapon variety | 3 | Eight weapons with real differences. Two are inventive |
| Balance | 2 | Wide spread between best and worst crates |
| Skill ceiling | 2 | The bat is the main skill. Movement adds little |
| Counterplay | 4 | Almost everything can be dodged, blocked, returned or pushed |
| Comeback | 2 | Fast respawn helps, but nothing helps a player who is behind |
| Chaos | 3 | Good with eight, thin with two |
| Humour | 3 | Excellent tone, limited quantity |
| Readability | 4 | Clear shapes, markers and warnings. The practice screen is crowded |
| Replayability | 2 | One mode, two maps, no goals or progress |
| Shareable moments | 3 | Knockout effects and victories are made for clips. The game has no replay or capture |

### Ten biggest problems

1. **The public homepage link cannot host multiplayer.** The repository points to the Vercel copy, which has no game server. *Observed.*
2. **Most of the promised humour is missing.** 11 of 14 specials do not exist. *Observed.*
3. **Movement has no payoff.** With no boost or drift reward, driving is only transport between fights. *Rule and opinion.*
4. **Invited players never see the controls.** *Observed.*
5. **A third of crates rarely score.** Shoves from the bat and horn lead nowhere, because no map has anything to be shoved into. *Rule.*
6. **You cannot play a real match alone.** No bots and no public matchmaking. Practice dummies follow fixed routes and shoot only on command. *Observed.*
7. **One mode with no options.** Always free-for-all, always five minutes. *Observed.*
8. **Leaving can beat staying.** Drop out for over 3 s and you return with full health and no death. A leader who leaves vanishes from the results. *Observed.*
9. **The voice recordings are not cleared**, and one is explicit and on by default. *Documented by the team.*
10. **Little to return for.** No statistics, unlocks, goals or match history. *Observed.*

### Ten highest-impact opportunities

1. **Drift to earn boost.** It adds skill and speed, and switches on six finished trails that players can already select.
2. **Make shoves matter.** Water that knocks you out on Bellshot Bay, with credit for whoever pushed you.
3. **Send everyone to the working link**, and check it with a real group.
4. **Show the controls during the online countdown.**
5. **Ship specials in small batches**, starting with the simplest and funniest.
6. **Give the leader a visible bounty** or a crown, so trailing players have a target.
7. **Weight crates by position and by outcome**, so trailing players draw better weapons and weak ones appear less.
8. **Add simple bots** to fill small rooms. The rules already run without a screen, which makes this practical.
9. **Offer 3, 5 and 8 minute matches or first to a score**, then a team mode.
10. **Capture the winning moment** as a short clip or picture with the victory animation.

---

## 04 · Multiplayer

**Verdict: ready for private games with friends, on the right link.** The full journey was tested on a normal server, and briefly on the live Railway site. It is not ready for strangers or a public launch.

### Design

| Topic | How it works |
|---|---|
| Technology | Socket.IO 4.8 over WebSocket, with a Node server |
| Authority | The server decides positions, pickups, ammunition, damage, scores and time. Clients send controls only |
| Rates | Rules at 60 steps a second. Controls sent 30 times a second, snapshots received 30 times a second |
| Your own kart | Predicted at once, corrected by replaying unconfirmed steps |
| Other karts | Projected forward from their last controls for up to 0.4 s, then smoothed. This is extrapolation, not interpolation |
| Hits | Judged at the server's current positions. The server does not rewind for a shooter's delay |
| Rooms | Private only. 6-character code or link, 2 to 8 players, 200 rooms per server |
| Dropped players | Seat held 30 s. After 3 s the kart leaves the field |
| Storage | Memory only. A restart ends every room |

### What was tested in this audit

Each player was a separate Chrome session with its own storage.

#### Full 300 s match, three players plus a late joiner, normal server

| Check | Result |
|---|---|
| Create, invite link, join, names and looks in the lobby | Pass. Every look matched |
| Host cannot start alone, guests have no Start button | Pass |
| Two players driving at once with real key presses | Pass. Both screens agreed on positions to within 1 mm at rest |
| Pickups, weapons, damage, knockouts, scores | Pass. All eight weapons came from crates during the match |
| Late joiner after 60 s | Pass. In play at once with full health, seeing the same looks |
| Line cut mid-match | Pass. Back in 0.8 s with score and deaths kept |
| Leaving the page for 4.2 s, then returning | Same seat and score, **but health went from 46 to 100 with no death** |
| Results | Pass. Identical on both screens compared |
| Victory animation | Pass |
| Console errors | Not recorded for this run, because the test script stopped after the results screen. The shorter checks below recorded none |

#### Shorter checks

| Check | Result |
|---|---|
| Rematch | Pass. Scores, health and weapons reset |
| Nobody scores | Everyone is told "Shared win!" |
| Host leaves | Pass. The next player becomes host |
| Remove a player | Works, but **they rejoined at once with the same code** |
| Everyone else leaves | Pass. Back to the lobby with a message |
| Leader leaves before the end | **They disappear from the results** |
| Bellshot Bay online | Pass |

#### Live sites

| Site | Result |
|---|---|
| Railway | Two browsers finished the countdown and drove together. Ping 77 ms, 30 snapshots a second, both screens agreed. Both browsers were on one computer in India |
| Vercel | **Fails.** "The game server is not answering. Check your connection and try again." (`screenshots/screens/09-vercel-create-room-fails.jpg`) |

#### Traffic and server cost

| Measure | Value |
|---|---|
| Received per player, 4-player match average | 15.8 kB/s |
| Received per player, 8 players firing constantly | 20.4 kB/s |
| Sent per player | 0.5 to 0.6 kB/s |
| Server time per step, 8 players | 0.077 ms median, 0.16 ms at the 99th percentile |
| Server memory after the match | about 85 MB |

A step has 16.7 ms available, so processing is far from a limit on this computer. Railway's own capacity was not tested.

#### Latency

The project's browser tests ran two players through a simulated slow line. Results are in the table below.

| Simulated round trip | Own kart, largest jump | Rival, largest jump | Kart moving backwards | Measured ping |
|---|---|---|---|---|
| 50 ms | 0.04 m | 0.02 m | 0 frames | 52 ms |
| 100 ms | 0.02 m | 0.05 m | 0 frames | 103 ms |
| 150 ms | 0.03 m | 0.08 m | 0 frames | 152 ms |
| 200 ms | 0.02 m | 0.11 m | 0 frames | 202 ms |
| 100 ms with 20 ms jitter and 2% resends | 0.02 m | 0.15 m | 0 frames | 234 ms |


### Input safety

| Probe | Result |
|---|---|
| Malformed names, looks, controls and commands | Rejected or cleaned. The server stayed up |
| Developer commands on a normal server | Ignored |
| Oversized messages, too many messages | Limited to 8 KB and by rate |
| Another website opening a connection | **Accepted.** There is no check on where a connection comes from. The effect is small, because there are no accounts or cookies |
| One computer opening many rooms | **It could hold 199 rooms, after which every other host was told the server is busy** |
| Information cheating | Every client receives every kart's position, and the contents of a crate once any unarmed kart is within 14 m. A modified client could show both |

### Readiness

| Use | Ready? | What is missing |
|---|---|---|
| Friends with a link | **Yes, using the Railway address** | Fix the leaving loophole, show controls online |
| A company or community event | Nearly | Real network test with 6 to 8 people, restart plan |
| Public launch | No | Matchmaking, limits per address, name moderation, more than one server, monitoring |

### Not tested

- Players on different real networks, phones or countries.
- Safari and Firefox.
- More than one busy room at a time on the live site.
- What happens to players when a new version deploys mid-match. By design the rooms end.

---

## 05 · Maps and modes

Both maps are open to everyone in practice and online. No hidden or unfinished map was found.

### Depot 07 (`depot-07`)

![Depot 07 plan](screenshots/maps/depot-07/3-plan.jpg)

| Item | Detail |
|---|---|
| Theme | A sunny Indian freight depot with stacked containers, bilingual signs, trees and a yellow gantry |
| Size and layout | 100 × 80 m, flat, with cut corners. Container islands form lanes around an open centre |
| Spawns and crates | 8 spawns, 8 crates |
| Obstacles | Containers, wooden boxes, striped barriers, gantry legs, a 1 m outer wall |
| Height, hazards, moving parts | None |
| Best for | 2 to 8 players. The most even pace in simulation |

Screenshots: `screenshots/maps/depot-07/`

### Bellshot Bay (`bellshot-bay`)

![Bellshot Bay from above](screenshots/maps/bellshot-bay/2-overview.jpg)

| Item | Detail |
|---|---|
| Theme | A pirate beach island with a shipwreck bridge, a giant brass bell and a crab |
| Size and layout | Ellipse of about 180 × 122 m. A ship's deck crosses the middle, with a lighthouse, palm fort, fish market and dry dock around it |
| Spawns and crates | 12 spawns, of which the first 8 start a match and all serve respawns. 11 crates |
| Obstacles | Four large landmarks, six reefs, ship rails, a rounded edge |
| Height | Two real driving levels. Ramps climb 5.9 m to the deck, and karts can drive underneath or drop off the open sides |
| Interactive | Taking the deck crate rings the ship's bell for everyone |
| Hazards | **None. The water is only painted ground**, with no drag and no danger |
| Best for | 5 to 8 players. Quiet with two |

Screenshots: `screenshots/maps/bellshot-bay/`

### Map comparison

| | Depot 07 | Bellshot Bay |
|---|---|---|
| Area | about 8,000 m² | about 17,000 m² |
| Crates per 1,000 m² | 1.0 | 0.6 |
| Triangles per frame (measured, practice) | 303,000 to 555,000 | 834,000 to 1,100,000 |
| Draw calls per frame (measured, practice) | 115 to 297 | 201 to 368 |

**No destructible scenery, boost pads, moving obstacles or map-specific rules exist on either map.** Bellshot Bay's lack of water danger is the clearest missed chance, because the map looks as though it should have it.

**Choosing a map.** Pick a picture on the title screen or, as host, a button in the lobby. The choice locks during a match. There is no vote, random choice or rotation, and changing maps between matches requires returning to the lobby.

### Modes

| Mode | State | Notes |
|---|---|---|
| Solo practice | **VERIFIED** | All weapons on number keys, four drills, dummies that fire on command, unlimited time, no score target |
| Free-for-all, online | **VERIFIED** | 2 to 8 players, 5 minutes |
| Team battle | MISSING | No team concept in the rules |
| Racing | MISSING | No laps, checkpoints or track. Parked by the brief |
| Custom games | MISSING | The host can only choose the map |
| Play against computer drivers | MISSING | Dummies are targets, not opponents |

### Match flow

| Stage | What happens |
|---|---|
| Invite | Link or 6-character code. The name is remembered |
| Lobby | Real karts on show, map choice, look changes, remove a player. No ready check |
| Countdown | 3 s, silent |
| Match | 300 s fixed. Live standings, knockout feed, Tab scoreboard |
| Knockout | 2 s wait with the culprit named, then 1.5 s of protection |
| Late arrival | Enters at once with 0 knockouts |
| End | Most knockouts wins, then fewest deaths. Full ties share the win |
| Results | Ranking, then each winner's victory animation in turn |
| Next | Host presses Rematch, or returns to the lobby |

**Differences from the project brief.** The brief asks for 180 s, late joiners waiting for the next round, and equal knockouts sharing the win. The game does otherwise in all three. These may be deliberate, but no recorded decision was found.

**Gaps**
- If nobody scores and nobody dies, **every player wins** and all the victory animations play in turn.
- There is no overtime or sudden death.
- The countdown and the last seconds have no sound.
- Only the host can start a rematch. If the host walks away without closing the page, everyone waits.
- There are no awards such as longest streak or best shot.

### First-time journey

| Step | Works? | Friction |
|---|---|---|
| Open the link | Yes | The repository's public link leads to the copy without multiplayer |
| Understand the title screen | Yes | None seen |
| Create a room and invite | Yes, about four actions | None seen |
| Friend joins | Yes, name and one button | None seen |
| Learn the controls | **Practice only** | Invited friends get no explanation online |
| Play, finish, rematch | Yes | No sound at the start or end |
| Come back tomorrow | Look, name and map are remembered | Nothing else is |

---

## 06 · Audio and cosmetics

### Audio system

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

### Garage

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

### Where cosmetics really appear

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

---

## 07 · Technical architecture

Audited revision: `822a591de315afe296ae8a773f139cc130800c8d`. File references are relative to the repository root.

### Summary

Kart Arena is one TypeScript codebase with three parts: shared game rules, a browser client and a Node server. The rules run at a fixed 60 steps per second and contain no rendering, input or network code. Practice, the server and the online client all run the same rules, so a weapon behaves the same everywhere. This is the project's strongest technical asset.

| Part | Lines | Contents |
|---|---|---|
| `src/shared` | 3,412 | Driving, collisions, combat, maps, network encoding, cosmetic IDs |
| `src/server` | 707 | Rooms, Socket.IO, static files, health page |
| `src/client` | 18,729 | Rendering, audio, menus, garage, prediction, all models and effects |
| `tests` | 4,544 | Unit, simulation and network tests |
| `e2e` | 3,285 | Playwright tests in real Chrome |

**Stack:** TypeScript 7, Vite 8, Three.js 0.188, Socket.IO 4.8, sirv 3, Node 22.12 or later, Vitest 5, Playwright 1.66. There are five runtime dependencies and no database.

### How the parts fit

```mermaid
flowchart LR
  subgraph Browser
    Input[Keyboard] --> Pred[Predictor]
    Pred --> View[CombatView, KartView, effects]
    Pred --> Sound[GameAudio, CombatAudio]
    UI[Screens, Garage, HUD] --> Conn[Connection]
    Conn <--> Pred
    Prac[Practice world] --> View
  end
  subgraph Shared rules
    Sim[stepWorld, 60 Hz]
    Codec[Binary codec]
    Maps[Maps and tuning]
  end
  subgraph Node server
    Game[attachGame: sockets, limits] --> Room[Room: members, match clock]
    Files[sirv: built client]
    Health["/healthz"]
  end
  Pred --> Sim
  Prac --> Sim
  Room --> Sim
  Conn <-->|Socket.IO over WebSocket| Game
  Room --> Codec
  Codec --> Pred
  Sim --> Maps
```

### One online step

```mermaid
sequenceDiagram
  participant K as Keyboard
  participant C as Client predictor
  participant S as Server room
  participant O as Other clients
  K->>C: held keys
  C->>C: run tick N now, using a guess
  C->>S: one byte per tick, two ticks per message
  S->>S: run tick N with everyone's controls (authoritative)
  S->>C: snapshot at 30 Hz, with events
  S->>O: the same snapshot
  C->>C: rewind to the snapshot, replay unconfirmed ticks
  C->>C: spread any visible correction over several frames
```

The server decides positions, pickups, ammunition, damage, scores and time. Clients send controls only.

### Room life

```mermaid
stateDiagram-v2
  [*] --> Lobby: create room
  Lobby --> Playing: host starts, 2 or more connected
  Playing --> Results: 3 s countdown + 300 s
  Playing --> Playing: host restarts
  Playing --> Lobby: host ends it, or one player is left
  Results --> Playing: rematch
  Results --> Lobby: host returns
  Lobby --> [*]: everyone leaves
```

### Client modes

```mermaid
flowchart TD
  Home[Title] --> Create & Join & Practice & Garage & Settings
  Create --> Lobby
  Join --> Lobby
  Invite["/?room=CODE"] --> Join
  Lobby --> Match --> Results
  Results --> Match
  Results --> Lobby
  Practice --> Pause --> Garage
  Lobby --> Garage
```

### Main modules

| Area | Files | Notes |
|---|---|---|
| Driving | `src/shared/kart.ts`, `tuning.ts`, `collision.ts`, `relief.ts` | Central tuning. `relief.ts` adds the raised deck |
| Combat | `src/shared/combat/` | One module per weapon. Damage is collected, then settled once per tick |
| Networking | `src/shared/net/`, `src/server/`, `src/client/net/` | Codec, room, predictor |
| Rendering | `src/client/cel.ts`, `kartView.ts`, `combat/`, `flair/` | Toon shading with inverted-hull outlines. All models are generated in code |
| Garage | `src/client/garage/`, `drivers/`, `bodies/`, `cosmetics/`, `victory/` | Uses the live renderer for previews |
| Audio | `src/client/audio/` | About 40 sounds generated at load, plus WAV files |
| Start-up and wiring | `src/client/main.ts` | 640 lines, and the main merge hotspot |

### Persistence

| Key | Where | Content |
|---|---|---|
| `kart-arena.loadout` | localStorage | Version 1, ten cosmetic IDs |
| `kart-arena.name`, `kart-arena.map` | localStorage | Player name, last map |
| Sound settings, dismissed hint | localStorage | Volumes, mutes, streamer mode |
| Seat token | sessionStorage | Lets a refresh return to the same seat |

Nothing is stored on the server. A restart or deploy ends every room.

### Deployment

| Host | State on 24 December 2026 | Multiplayer |
|---|---|---|
| Railway, `bang-kart-production-9c1ea696.up.railway.app` | Live, serving the audited build | Server answers |
| Vercel, `bang-kart.vercel.app` | Live, same build. It is the GitHub repository's homepage link | **Cannot work. No game server (`/socket.io/` returns 404)** |
| Fly.io | `Dockerfile` and `fly.toml` present | No sign of a deployment |

`DEPLOYMENT.md` says "Nothing has been deployed yet". That is out of date.

### Assessment

**Strong**
- One rule set for practice, client and server, with a fixed step independent of frame rate.
- Real input validation, per-socket rate limits, message size caps, and one broken room cannot stop the others.
- Small dependency list. The production audit reported no known vulnerabilities.
- Heavy automated testing for a one-day-old project.

**Limits**
- **One process only.** Rooms live in memory, so a second instance would split players. Fine for private play, but not for public scale.
- **No continuous integration.** There is no `.github` workflow or lint script. The hosts build each push, but nothing runs the 1,105 unit tests or the browser tests before a merge.
- **`main.ts` and `CombatView` are central.** Nearly every feature branch edits them.
- **One 1.1 MB script bundle.** Practice, garage, both maps and all victory scenes load together.
- **The repository carries about 130 MB of phase evidence** (`phase-2c4` alone is 45 MB), against 1.4 MB of source. Every clone and container build copies it.
- **No version check between client and server** beyond the map revision. An open tab can outlive a deploy that changes the rules.

---

## 08 · Bugs and performance

### Test environment

| Item | Value |
|---|---|
| Computer | Apple M5, 10 cores, 24 GB memory, macOS |
| Browser | Chrome 159, headless, using the real graphics chip through Metal |
| Node | 24.16.0 |
| Build | Production build of `822a591`, in a separate worktree |
| Date | 24 December 2026 |

This is a fast computer. **The results say little about ordinary laptops.**

### Automated checks

| Check | Result |
|---|---|
| Type checks | Pass |
| Production build | Pass, with a warning about bundle size |
| Unit and simulation tests | **1,067 of 1,067 pass** |
| Network tests | **38 of 38 pass** |
| Browser tests, one worker | **133 passed, 0 failed** |
| Known vulnerabilities in runtime packages | 0 |
| Lint, continuous integration | None exist |

### Defects found

| # | Severity | Problem | How to see it | Where |
|---|---|---|---|---|
| 1 | **High** | The public homepage link cannot host or join rooms | Open `bang-kart.vercel.app`, create a room | Hosting |
| 2 | **High** | Players joining online never see the controls | Follow an invite link on a fresh browser | `src/client/screens/screens.css:144` |
| 3 | Medium | Leaving for over 3 s restores full health with no death | Refresh slowly, or close and reopen the tab at low health | `src/server/room.ts:117` |
| 4 | Medium | A player who leaves is removed from the results, even when leading | Leave, then wait for the end | `src/server/room.ts`, `remove` and `finish` |
| 5 | Medium | One computer can use up every room | Open 200 connections that each create a room | `src/server/game.ts` |
| 6 | Low | A removed player can rejoin with the same code | Remove, then rejoin | `src/server/game.ts` |
| 7 | Low | Everyone wins a match with no knockouts and no deaths | Start a match and wait | `src/shared/net/rules.ts` |
| 8 | Low | Escape does nothing in Create room and Join room while typing. The text field is focused on opening | Open Create room, press Escape | `src/client/input.ts:45` |
| 9 | Low | Pop-up messages have lost their padding, so text touches the box edge | Have the other player leave | `src/client/screens/screens.css` |
| 10 | Low | On an upright phone the controls card covers the weapon panel | `screenshots/responsive/phone-portrait-practice.jpg` | `src/client/style.css` |
| 11 | Low | On large screens the practice panel and pause menu stay small | `screenshots/responsive/desktop-1080p-practice.jpg` | `src/client/combat/practiceTools.css` |

Items 3, 4 and 7 follow from the current rules and may be deliberate. They are listed because they can surprise players.

**No crash, failed asset or console error appeared in the solo, garage, map, phone-size and short multiplayer runs.**

### Frame rate

At the normal 60 frames a second cap, every solo case held **59.9 fps, with 99% of frames at 16.8 ms**: both maps, driving and fighting, at 1280 × 720 and 1920 × 1080. One of the browsers in the four-player match also held 60 fps for the whole match, with no frame over 16.8 ms.

**Eight players**, from the project's browser tests: 60 fps with one real browser and seven simulated players, and 60 fps in the three browsers measured while eight real ones shared this computer. 95% of frames were under 17.7 ms.

With the cap removed:

| Case | Mean frame | 99% of frames under |
|---|---|---|
| Depot 07 1280x720 driving | 1.61 ms | 4.9 ms |
| Depot 07 1280x720 fighting | 1.62 ms | 4.9 ms |
| Depot 07 1920x1080 driving | 1.75 ms | 4.7 ms |
| Depot 07 1920x1080 fighting | 1.7 ms | 4.6 ms |
| Bellshot Bay 1280x720 driving | 1.91 ms | 4.6 ms |
| Bellshot Bay 1280x720 fighting | 1.74 ms | 3.5 ms |
| Bellshot Bay 1920x1080 driving | 2.49 ms | 5.1 ms |
| Bellshot Bay 1920x1080 fighting | 2.37 ms | 4 ms |


- Uncapped fighting runs had four pauses each, of about 100 to 135 ms at worst. They did not appear in the capped runs, and the cause was not found.
- With Chrome's processor slowed six times, Bellshot Bay still held 60 fps. That setting does not slow the graphics chip, so it does not stand in for a weak laptop.

### Scene cost

| Map, practice | Draw calls | Triangles per frame |
|---|---|---|
| Depot 07 | 115 to 297 | 303,000 to 555,000 |
| Bellshot Bay | 201 to 368 | 834,000 to 1,100,000 |

Bellshot Bay costs roughly twice as much as Depot 07. It is the map to watch on integrated graphics.

### Loading

| Measure | Local | 10 Mbit/s with 40 ms delay (simulated) |
|---|---|---|
| Ready to use | 0.35 s | 0.85 s |
| Downloaded in the first seconds | 1.4 MB | 1.4 MB |

The live sites were ready in 1.4 s (Railway) and 2.1 s (Vercel) on the audit connection.

| Build part | Size |
|---|---|
| Whole site on disk | 7.2 MB, including compressed copies |
| Script | 1,116 kB, 342 kB compressed |
| Styles | 40 kB, 9 kB compressed |
| Audio | 4.7 MB of uncompressed WAV. 11 voice lines (about 1.6 MB) load only from the F8 panel |
| Models | None. They are generated in code |

### Memory

Sampled every 30 s through the full match, after forcing clean-up:

| Second | Memory | Shapes on the graphics chip | Textures |
|---|---|---|---|
| 3 | 13 MB | 96 | 36 |
| 30 | 13.5 MB | 139 | 40 |
| 60 | 14 MB | 145 | 40 |
| 90 | 14.6 MB | 177 | 40 |
| 120 | 14.7 MB | 187 | 40 |
| 150 | 14.9 MB | 187 | 40 |
| 180 | 15 MB | 187 | 40 |
| 210 | 15 MB | 187 | 40 |
| 240 | 15.1 MB | 187 | 40 |
| 270 | 15 MB | 187 | 40 |


Memory levelled off at about 15 MB after two minutes, and shapes and textures stopped growing. **No leak was seen in a five-minute match.** Longer sessions were not measured.

### Technical debt

| Item | Effect |
|---|---|
| No automated checks before merging | Breakage is found by hand |
| `src/client/main.ts` wires everything | Merge conflicts |
| One large script bundle | Slower first load as content grows |
| About 130 MB of phase pictures and notes in the repository | Slow clones and builds |
| Out-of-date documents | See file 09 |
| Two unused functions, `inTide` and `pastShore`, prepared for water effects | Trivial |
| Trails, 11 voice lines and server match length | Finished parts waiting for a feature |

### Not tested

- Integrated graphics, Windows, older computers, real phones, Safari, Firefox.
- How anything sounds.
- Screen readers and photosensitivity.
- Sessions longer than one match.

**About the pictures.** All come from the running game. A private network address was painted out of five lobby pictures. In `practice/03-knocked-out.jpg` and `garage/13-black-hole-knockout.jpg`, "your own machine gun" appears because the audit script applied the damage.

---

## 09 · Team contributions

From the Git history of `origin/main` at `822a591`. All work is dated 24 December 2026. Line counts are per commit, include tests, documents and data, and do not measure effort. Commits written with AI tools appear under the person who committed them.

### Who built what

| Contributor | Commits on main | Main contributions |
|---|---|---|
| Mayank Kaushik | 24, including merges | Driving, Depot 07, cel-shaded look, combat and all eight weapons, meme voice system, garage, 12 drivers, 6 bodies, cosmetics, trails, knockout effects, victory animations, saved looks |
| Saksham Bhatia (also `saksham-unberry`) | 8, including merges | All online multiplayer, Bellshot Bay, the title screen, Fly.io files |
| Yashneet | 2 | Engine, driving, collision, weapon and menu sounds |

### Work from other developers, in detail

| Commit | Author | What it added | Size | State in the game |
|---|---|---|---|---|
| `b6944e9` | Saksham | Private rooms, lobby, server simulation, prediction, results, rematch | +4,908 lines, 65 files | Connected and working |
| `4b70de6` | Saksham | Fix for the online clock running ahead after a page freeze | +92 | Connected |
| `e43e8bf` | Saksham | `Dockerfile`, `fly.toml`, `DEPLOYMENT.md` | +95 | Present. Fly.io itself is not in use |
| `b263635` | Saksham | Bellshot Bay with two driving levels, map choice, new title screen | +4,849 lines, 94 files | Connected and working |
| `7198e78` | Yashneet | Generated engines for all six bodies, skids, impacts, weapons and menu sounds | +976 lines, 17 files | Connected |

### Merge history

| PR | Content | Merged |
|---|---|---|
| #1 | Victory animations | 24 Dec |
| #2 | Trails and knockout effects | 24 Dec |
| #3, #4 | Multiplayer, clock fix, deployment files | 24 Dec |
| #5 | Animated cosmetics in game | 24 Dec |
| #6 | Bellshot Bay | 24 Dec |
| #7 | Saved looks | 24 Dec |

No merge regression was found: type checks, unit tests and the merged features were checked together on this revision.

### Not in main

| Branch | Author | Content | Status |
|---|---|---|---|
| `feature/kart-audio-v3`, **PR #8, open** | Yashneet | 85 licensed recordings (3.43 MB) replacing most generated sounds, a low-health heartbeat, surface-specific impacts, a build tool | Reported as conflicting on GitHub. A trial merge found **one conflict, in `PROGRESS.md`**. The code merges automatically, but the merged result was not built or tested here |
| `feature/realistic-audio` | Yashneet | Earlier version of the same work | Superseded by PR #8 |
| `feature/animated-cosmetics` | Mayank | One empty redeploy commit | Nothing to merge |

**Repository state during the audit.** Local `main` was 20 commits behind `origin/main`. The checked-out branch `feature/loadout-saving` had exactly the same files as `origin/main`. Neither was changed.

### Documents that disagree with the code

| Document says | Reality |
|---|---|
| Nothing has been deployed | Railway and Vercel both serve this revision |
| The repository is private (`PROGRESS.md`) | It is public on GitHub, with uncleared meme recordings in it |
| Bellshot Bay is on its own branch, "Nothing is committed" | Merged in PR #6 |
| Match length 180 s, equal KOs share the win, late joiners wait (project brief) | 300 s, ties broken by fewest deaths, late joiners enter at once |
| `PARALLEL_DEVELOPMENT.md`: no multiplayer backend | Written before multiplayer existed |

---

## 10 · Recommended roadmap

These are proposals for the owner. Nothing here has been started. Each step should end with the game playable.

### Recommended next milestone: "Friends' night"

**Goal.** Six to eight friends open one link, understand the controls without help, play three matches and ask for another.

**Why this first.** The online foundation works. What is missing is a link that works for everyone, a reason to enjoy movement, and evidence from real people. More content before that test would be guesswork.

| # | Work | Size | Done when |
|---|---|---|---|
| 1 | Make one public link the official one. Point the repository homepage at the working server, and retire Vercel or connect it to that server | Small | Two people on different networks finish a match from the public link |
| 2 | Show the controls during the online countdown | Small | A first-time guest sees them without opening a menu |
| 3 | Close the leaving loophole: keep health on return, and keep leavers in the results | Small | Tests cover both |
| 4 | Decide on the voice lines: clear, re-record or remove. Consider making streamer mode the default until then | Owner decision | A written decision in `ASSETS.md` |
| 5 | Review PR #8, resolve its one text conflict, listen to it, then merge or decline | Medium | Owner has listened and the full tests pass |
| 6 | Drift-to-boost, connected to the six finished trails | Medium | Players choose to drift. Trails appear online |
| 7 | Countdown beeps, final ten seconds, win and lose sounds | Small | Heard in a full match |
| 8 | Run type checks and unit tests on every pull request | Small | A failing change cannot be merged unnoticed |
| 9 | Hold the playtest and write down what people did | Small | Notes on confusion, laughter and rematches |

**Not in this milestone:** new modes, accounts, public matchmaking or a third map.

### After that

#### Milestone B · More jokes, better fights
1. **Water that matters** on Bellshot Bay, with credit to whoever pushed you. This gives the bat and horn a purpose.
2. **Tune the crates.** Reduce the share that cannot score, bring MKB Aag down and grenades up, then compare using the same simulation.
3. **Specials in batches.** Suggested order:

| Batch | Specials | Reason |
|---|---|---|
| 1 | Legendary Chappal, Control Uday, Airstrike | Clear to see, funny, and close to existing projectiles |
| 2 | Pass the Parcel, Maaro Mujhe Maaro, Delhi Traffic Police | Create stories between two players. Need new state shared online |
| 3 | Ruko Zara, Paisa Double, Utha Le Re Baba | Touch many projectiles at once, or add height |
| 4 | Mr. India, Teen Guna Lagaan | Need the server to hide or fake positions. Today every client receives every kart's true position |

#### Milestone C · Reasons to return
1. Match length and score limit options.
2. Simple computer drivers to fill small rooms.
3. A team mode.
4. End-of-match awards and local statistics.
5. A shareable clip or picture of the winning moment.

#### Milestone D · A wider audience
1. Controller support, then touch controls.
2. A low graphics setting, tested on an ordinary laptop.
3. Safari and Firefox checks.
4. Quick play with strangers, together with name filtering, reporting and limits per address.
5. A plan for more than one server process.

### Decisions needed from the owner

| Question | Why it matters |
|---|---|
| Should the repository stay public? | It contains uncleared recordings |
| Is 300 s with immediate late joining the intended rule? | It differs from the brief |
| Is boost approved? | Trails depend on it, and it changes the accepted driving baseline |
| Should practice's tools and debug figures stay visible to everyone? | Kept as is by an earlier decision, but they crowd a newcomer's first screen |
| Is knockout by water approved? | It changes how Bellshot Bay plays |

### How to judge progress

| Measure | Now | Suggested target |
|---|---|---|
| Real group playtests recorded | 0 found | 3 |
| Specials playable | 3 of 14 | 6 of 14 after Milestone B |
| Crates that can score | 5 of 8 | 7 of 8 |
| Players who find the controls unaided online | Not measured | All |
| Smooth play on an integrated-graphics laptop | Not tested | 60 fps at 1080p |
