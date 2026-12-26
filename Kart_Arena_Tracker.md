# Kart Arena | Product tracker

**Baseline** · 24 December 2026 · `origin/main` at `822a591de315afe296ae8a773f139cc130800c8d`

The team has a playable private game. The next milestone is a group of friends joining unaided, finishing a fair match and choosing to play again. The audit used scripted Chrome clients. It did not establish how people enjoy the game, how the mix sounds or how well it runs across home networks.

**Team update after the audit** · Railway is the official deployment. Yashneet’s audio PR #8 has merged. Both items are closed for Phase 3A.

## Since the audit · 26 December 2026

The rest of this page is the audit of 24 December and has not been rewritten. These rows replace what it says about the same things. "Tested" means automated tests and scripted browsers. **No row has been approved by a playtest yet.**

| Area | State now |
|---|---|
| Phase 3A | Reconnecting keeps the same kart, health and score. Leavers stay in the results. Controls are shown online. Pull requests are checked automatically. The playtest with real people is still to do. |
| Ground movement, Builds 01–03 | Rocket boost, three-stage drift boost, boost pads, ramming, adrenaline and overboost. Built and tested. The six trails play in matches. |
| Air movement, Builds 04–05 | Jump, double jump, flips, flight, freestyle control, stunt rewards, airborne KO and perfect dodge. Built and tested. |
| Balance and collisions, Build 05.5 | Shorter flights, no endless stunt fuel, an easier dodge, landable container roofs, and landmarks as solid as they look. Built and tested. |
| Hosting | Railway, from `main`. |

**Still to build in Phase 3B**: 06 ground slam and aerial ramming · 07 head-on catastrophe, human billiards and wall splat · 08 vehicle destruction and ejection seat · 09 ring-outs · 10 destructible scenery and traps. These cover the old 3C knockback experiment. The eleven special weapons and match variety below come after.

## What the team shipped

| Area | Verified in the audit | What remains |
|---|---|---|
| Multiplayer | Private rooms for 2–8, invite links and codes, server-run combat, prediction, host transfer, late join, results and rematch | Fix reconnect health and preserve final scores for players who leave. Test across real networks. |
| Match rules | Five-minute free-for-all, most KOs wins, then fewest deaths. Exact ties share the win. Late joiners enter immediately. | Confirm these rules supersede the older three-minute brief. Keep them stable during the first playtest. |
| Driving | Keyboard driving, handbrake slide, collisions, knockback and deck drops | No boost, drift reward, jump or air control. Identical kart handling is intentional. |
| Arenas | Depot 07 and Bellshot Bay work solo and online. The deck crate rings the ship's bell. | Bay water is decorative. No hazard or shove credit exists. |
| Combat | Eight distinct weapons from regular crates. Three of 14 approved specials work. | Eleven special recordings are available only from F8. The corresponding gameplay is missing. |
| Garage | All 54 assets exist. Saved looks survive refresh and respawn. Other players can see them. | Six boost trails are preview-only. Looks are local to the browser. |
| Sound | Engine, impact, weapon, menu and three special activation lines are wired. | Check the merged mix during the playtest. The audit reports all 14 voice recordings marked uncleared. |
| Delivery | Unit and simulation 1,067/1,067, network 38/38, browser 133 passed with no failures | No automated PR checks in the audit. A single server restart ends rooms. |

**Counting rule.** An upgraded flamethrower occupies one slot in both lists. Six standard plus 14 special minus one overlap gives 19 distinct planned weapons. The eight playable ones are Rocket, Machine Gun, Grenade, Landmine, Energy Shield, MKB Aag, Gully Cricket and Jaldi Wahan Se Hato.

## Design decisions from the evidence

| Finding | Recommendation | Evidence to collect |
|---|---|---|
| Scripted duels averaged 32.1 seconds between KOs on Depot and 52.9 on Bay. With eight karts, these fell to 3.7 and 5.2 seconds. | Suggest Depot for a duel and Bay for larger parties. Keep both selectable. | Time to first encounter, longest quiet stretch and preferred map by party size. |
| Three equally likely crates give a shield, bat or horn. Together they account for 37.5% of pickups. The scripts never timed a bat return. | Track saves, returns and forced movement before changing drop weights. A shield can win a fight without doing damage. | Ask which pickup saved someone and which one they fired just to free the slot. |
| In four-kart Bay simulations the flamethrower yielded 1.32 KOs per crate and grenades 0.20. | Test the gap with people before changing damage. Compare by map and player count. | Record uses and outcomes. Can players dodge flames, bank grenades and time their swings? |
| The results screenshots show a three-way tie at seven KOs. Five deaths beat seven. | Add a short explanation when deaths break a tie if players cannot tell why they lost. | Ask tied players independently why the winner won. |
| The Bay scene reached 1.1 million triangles per frame. The 60 fps result came from an Apple M5. | Include an integrated-graphics laptop in the first session. | Record frame drops on each map with the same viewport and player count. |

## Proposed roadmap

The team has approved the asset and weapon lists. The order, test targets and new rule changes below are recommendations.

| Stage | Deliverable | Exit check |
|---|---|---|
| 3A · Friends' night | Teach controls online, fix Escape in room forms, preserve reconnect state and results, and automate PR checks. | A real group finishes on both maps, agrees on the results and can rematch. Capture the reasons they stay or leave. |
| 3B · Drift experiment | Compare the current slide against a short, earned burst on release. Connect the six selected trails and sounds to the same boost state. | Identical rules in practice, prediction and server simulation. Both clients see the same burst. No charging while parked or grinding against a wall. Beginners can still steer normally. |
| 3C · Knockback experiment | Prototype a clearly marked dangerous outer edge on Bay. Keep the central underpass and ordinary shallows safe. Credit a recent qualifying shove. | A horn shove can earn one KO. A self-inflicted fall gives no opponent free credit. A new player can point to the danger before entering it. |
| 3D · New weapons | Test one pair at a time. Keep a comparison against the eight-weapon pool. | Every added power works from ordinary crates, including scoring, counters, audio, cleanup, reconnect and rematch. |
| 3E · Match variety | Compare three and five minutes, then choose bots for quiet rooms or teams for larger groups according to playtest feedback. | A repeat group actively chooses a second match. No public queue or progression dependency. |
| Before wider release | Confirm asset permissions, room limits, removal and rejoin policy, moderation, browser coverage, service monitoring and deploy handling. | Test the supported devices and the hosting plan. Avoid a live deploy during a match while rooms are in memory. |

## Creative backlog | 11 approved specials awaiting gameplay

The IDs below preserve the original brainstorming numbers. The order is proposed. Each recording plays once per acquisition on first activation, with separate effects. No extra voice on a catch, pass, duplicated projectile or reconnect. Preserve the existing slot limit.

| Batch | ID and name | First multiplayer acceptance test |
|---|---|---|
| 1 | 2 · Legendary Chappal | Catch on return to grow it. Miss and take the consequence. A fifth catch produces the golden version. Both screens agree on the owner. |
| 1 | 3 · Pass the Parcel | Stick it to a rival. Transfer by ramming with 0.5 s left. The countdown continues from the original eight seconds. Exactly one explosion resolves. |
| 2 | 12 · Control Uday, Control | Reverse steering for four seconds. Restore input cleanly after expiry, KO and reconnect. Avoid stacking durations. |
| 2 | 7 · Airstrike | Both clients see the same marked lane and two-second warning. A driver can leave the zone. The caller can get caught. |
| 3 | 5 · Delhi Traffic Police | Tow for four seconds while the victim can fight back. Break the link on removal, KO or expiry. |
| 3 | 9 · Maaro Mujhe Maaro | Accumulate damage for four seconds, then release one bounded shockwave. Prevent recursive absorption. |
| 4 | 1 · Ruko Zara, Sabar Karo | Suspend nearby projectiles, then redirect once. Define fuse timing and credit for returned shots. |
| 4 | 4 · Paisa Double | Each eligible projectile duplicates once. Overlapping gates cannot cause unlimited copies. |
| 5 | 10 · Utha Le Re Baba | Lift and slam on both maps. Confirm correct landing on and underneath the ship. |
| 6 | 8 · Mr. India | Allow at most one takedown. Respect shields. Keep the activation voice private. Review information sent to opponents. |
| 6 | 14 · Teen Guna Lagaan | Show three decoys and permit one swap. Decoys cannot score, collect crates or duplicate a real parcel. |

**First combination test.** Give one player a Chappal and another Gully Cricket. Test a perfect return and agree who owns the next catch and who gets KO credit. Run it before adding more deflection interactions. Separate players can create combos without a second inventory slot.

## Team history and open work

- Mayank Kaushik contributed the core driving, combat, Depot, visual identity, Garage and saved looks.
- Saksham Bhatia contributed multiplayer, prediction, lobby and results, the clock fix, Bellshot Bay, the title screen and deployment files.
- Yashneet contributed engine, driving, collision, weapon and menu sounds. The team confirmed that PR #8, the 85-recording audio update, merged after the audit.
- Local `main` lagged 20 commits at audit time. The loadout branch matched the remote main files. Check the current branch state before assigning work.

## Feature inventory

The 123 checks are groups of different sizes. “Missing” includes exploratory ideas and deliberate omissions. It does not mean 44 required tasks. The status below stays tied to the audited commit. Add a follow-up commit and verification evidence when closing an item.

| Audit status | Rows |
|---|---:|
| VERIFIED | 69 |
| MISSING | 44 |
| PARTIAL | 3 |
| BROKEN | 2 |
| DISCONNECTED | 2 |
| IMPLEMENTED | 2 |
| PREVIEW ONLY | 1 |

Expand an area for its feature list and evidence. Source paths refer to the audited repository.

<details>
<summary>Driving · 10 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Accelerate, brake, reverse, steer | VERIFIED | Real key presses, solo and online · `src/shared/kart.ts` | — |
| Handbrake slide | VERIFIED | Driving browser tests · `src/shared/kart.ts` | — |
| Wall collisions and scraping | VERIFIED | Driving browser tests · `src/shared/collision.ts` | — |
| Kart-to-kart bumps | VERIFIED | Two-browser test · `src/shared/combat/contacts.ts` | — |
| Knockback | VERIFIED | Horn moved a dummy 2.2 m in the capture run · `src/shared/combat/` | — |
| Ramps, decks and falling | VERIFIED | Two-level map test · `src/shared/relief.ts` | — |
| Chase camera with obstacle avoidance | VERIFIED | Used in every run · `src/client/chaseCamera.ts` | — |
| Drift boost or any boost | MISSING | No boost code in the shared rules | — |
| Jump and air control | MISSING | Controls ignored in the air | — |
| Different handling per kart | MISSING | All bodies share one tuning · Intentional design choice | — |

</details>

<details>
<summary>Input · 6 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Keyboard controls | VERIFIED | Real key presses · `src/client/input.ts` | — |
| Release keys on focus loss | VERIFIED | Browser tests · `src/client/input.ts` | — |
| Escape closes a menu form | BROKEN | Ignored while a text field has focus, which is how the form opens · `src/client/input.ts:45` | — |
| Game controller | MISSING | No gamepad code | — |
| Touch controls | MISSING | Tapping did not move the kart | — |
| Key rebinding | MISSING | Fixed table in input.ts | — |

</details>

<details>
<summary>Weapons · 19 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Rocket Launcher | VERIFIED | Fired in the running game, plus browser tests · `src/shared/combat/weapons/` | — |
| Machine Gun | VERIFIED | Fired in the running game, plus browser tests · `src/shared/combat/weapons/` | — |
| Grenade | VERIFIED | Fired in the running game, plus browser tests · `src/shared/combat/weapons/` | — |
| Landmine | VERIFIED | Fired in the running game, plus browser tests · `src/shared/combat/weapons/` | — |
| MKB Aag, upgraded flamethrower (special 6) | VERIFIED | Fired in the running game, plus browser tests · `src/shared/combat/weapons/` | — |
| Energy Shield | VERIFIED | Fired in the running game, plus browser tests · `src/shared/combat/weapons/` | — |
| Gully Cricket (special 16) | VERIFIED | Fired in the running game, plus browser tests · `src/shared/combat/weapons/` | — |
| Jaldi Wahan Se Hato (special 13) | VERIFIED | Fired in the running game, plus browser tests · `src/shared/combat/weapons/` | — |
| Ruko Zara, Sabar Karo (special 1) | MISSING | Voice line only, in the F8 panel | — |
| Legendary Chappal (2) | MISSING | Voice line only, in the F8 panel | — |
| Pass the Parcel (3) | MISSING | Voice line only, in the F8 panel | — |
| Paisa Double (4) | MISSING | Voice line only, in the F8 panel | — |
| Delhi Traffic Police (5) | MISSING | Voice line only, in the F8 panel | — |
| Airstrike (7) | MISSING | Voice line only, in the F8 panel | — |
| Mr. India (8) | MISSING | Voice line only, in the F8 panel | — |
| Maaro Mujhe Maaro (9) | MISSING | Voice line only, in the F8 panel | — |
| Utha Le Re Baba (10) | MISSING | Voice line only, in the F8 panel | — |
| Control Uday, Control (12) | MISSING | Voice line only, in the F8 panel | — |
| Teen Guna Lagaan (14) | MISSING | Voice line only, in the F8 panel | — |

</details>

<details>
<summary>Combat systems · 9 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Health, knockout and respawn | VERIFIED | Practice and online runs · `src/shared/combat/damage.ts` | — |
| Spawn protection | VERIFIED | Browser test and capture · `src/shared/combat/` | — |
| Crates with random weapons | VERIFIED | Collected online in the full match · `src/shared/combat/world.ts` | — |
| Crate contention: one winner | VERIFIED | Two-browser test · `src/shared/combat/world.ts` | — |
| Burning and fire trails | VERIFIED | Browser tests · `src/shared/combat/fire.ts` | — |
| Projectile returns with the bat, including a perfect hit | VERIFIED | Browser tests · `src/shared/combat/weapons/bat.ts` | — |
| Smoke and fire at low health | VERIFIED | Seen in play · `src/client/combat/combatView.ts` | — |
| Knockout credit for shoves, assists | MISSING | Last damage only | — |
| Health pickups or repair | MISSING | Health returns only on respawn | — |

</details>

<details>
<summary>Maps · 7 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Depot 07 | VERIFIED | Driven and photographed, solo and online · `src/shared/map.ts` | — |
| Bellshot Bay | VERIFIED | Driven and photographed, two-browser test · `src/shared/arenas/bellshot/` | — |
| Interactive ship's bell | VERIFIED | Two-browser map test · `src/client/scenery.ts` | — |
| Map choice with pictures | VERIFIED | Title screen and lobby · `src/client/screens/screens.ts` | — |
| Hazards | MISSING | Water is decoration | — |
| Destructible scenery | MISSING | Not found | — |
| Map vote or rotation | MISSING | Not found | — |

</details>

<details>
<summary>Multiplayer · 17 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Private rooms with codes and invite links | VERIFIED | Three separate browsers, normal server · `src/server/game.ts` | — |
| Server decides all results | VERIFIED | Code, network tests, matching results in every browser · `src/server/room.ts` | — |
| Prediction and correction | VERIFIED | Latency browser tests · `src/client/net/predictor.ts` | — |
| Movement, weapon, pickup and score sync | VERIFIED | Full match and browser tests · `src/shared/net/codec.ts` | — |
| Looks and knockout effects sync | VERIFIED | Looks identical in every browser · `src/shared/net/looks.ts` | — |
| Eight players | VERIFIED | Browser load tests · `src/server/room.ts` | — |
| Late joining | VERIFIED | Joined one minute into a real match · `src/server/room.ts:112` | — |
| Recover from a dropped line | VERIFIED | Recovered in 0.8 s with score kept · `src/client/net/connection.ts` | — |
| Return after a page refresh | VERIFIED | Same seat and score · `src/server/room.ts:117` | — |
| Fair handling of leaving mid-match | BROKEN | Returns at full health with no death. Leavers vanish from results · `src/server/room.ts:117` | — |
| Host change | VERIFIED | Host left, next player took over · `src/server/room.ts` | — |
| Remove a player | PARTIAL | Works, but the player can rejoin at once with the same code · `src/server/game.ts` | — |
| Ping and connection warnings | VERIFIED | Seen in play · `src/client/net/matchHud.ts` | — |
| Public website with working multiplayer | PARTIAL | Railway answers. The repository's homepage link, on Vercel, had no server at audit time · `DEPLOYMENT.md` | Closed by team update. Railway is official. |
| Public matchmaking | MISSING | Not found | — |
| Computer-driven opponents | VERIFIED | Easy, Medium and Hard in rooms · `src/shared/bots/`. Practice has its own rivals · `src/shared/combat/sparring.ts` | `feature/room-bots` |
| Spectating | MISSING | Not found | — |

</details>

<details>
<summary>Modes and match flow · 12 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Solo practice with drills | VERIFIED | Played · `src/client/combat/practiceTools.ts` | — |
| Online free-for-all | VERIFIED | Full 300 s match on the normal server · `src/server/room.ts` | — |
| Countdown, clock and standings | VERIFIED | Seen in play · `src/client/net/matchHud.ts` | — |
| Tab scoreboard | VERIFIED | Seen in play · `src/client/net/matchHud.ts` | — |
| Results and ranking | VERIFIED | Identical in both browsers checked · `src/shared/net/rules.ts` | — |
| Rematch | VERIFIED | Scores and health reset · `src/server/room.ts` | — |
| Shared wins | VERIFIED | Unit tests and probe · `src/shared/net/rules.ts` | — |
| Choose match length or score limit | DISCONNECTED | Only match length has a developer command. Score-limit support is unconfirmed. · `src/server/room.ts` | — |
| Team mode | MISSING | Not found | — |
| Racing | MISSING | Not found | — |
| Custom game rules | MISSING | Not found | — |
| Overtime | MISSING | Not found | — |

</details>

<details>
<summary>Audio · 9 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Mixer with volumes and mutes | VERIFIED | Browser tests. Not listened to · `src/client/audio/manager.ts` | — |
| Engine sounds for six bodies | VERIFIED | Browser tests. Not listened to · `src/client/audio/engines.ts` | — |
| Driving, weapon and menu sounds | VERIFIED | Browser tests. Not listened to · `src/client/audio/gameSounds.ts` | — |
| Three connected voice lines | VERIFIED | Captions seen, browser tests · `Kart_Meme_VO/audio/cues.json` | — |
| Eleven other voice lines | DISCONNECTED | Play only in the F8 panel · `public/audio/vo_original/` | — |
| Voice captions | VERIFIED | Seen in practice, element is live online · `src/client/combat/practiceTools.ts` | — |
| Streamer mode | VERIFIED | Browser test · `src/client/audio/settings.ts` | — |
| Music | MISSING | Not found | — |
| Countdown and end-of-match sounds | MISSING | Only victory tracks exist | — |

</details>

<details>
<summary>Garage and cosmetics · 11 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| 12 drivers | VERIFIED | Every one selected and shown · `src/client/drivers/` | — |
| 6 kart bodies | VERIFIED | Every one selected and shown · `src/client/bodies/` | — |
| 6 headgear | VERIFIED | Every one selected and shown · `src/client/cosmetics/` | — |
| 6 wheel sets | VERIFIED | Every one selected and shown · `src/client/cosmetics/` | — |
| 6 paint finishes | VERIFIED | Every one selected and shown · `src/client/cosmetics/` | — |
| Primary and secondary colours | VERIFIED | Browser tests · `src/client/cosmetics/coat.ts` | — |
| 6 boost trails | PREVIEW ONLY | Garage only, because nothing boosts · `src/client/combat/combatView.ts:102` | — |
| 6 knockout effects | VERIFIED | Previewed, and seen in play · `src/client/flair/` | — |
| 6 victory animations | VERIFIED | Previewed, and played on online results · `src/client/victory/` | — |
| Saved looks | VERIFIED | Kept after a refresh, knockout and respawn · `src/client/loadout.ts` | — |
| Unlocks or earning cosmetics | MISSING | Everything is free | — |

</details>

<details>
<summary>Screens and access · 8 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Title, create, join, settings, lobby, results, menus | VERIFIED | All photographed · `src/client/screens/` | — |
| Clear error messages | VERIFIED | Missing name, unknown room, removal by host and unreachable server seen · `src/client/screens/screens.ts` | — |
| In-game HUD | VERIFIED | Photographed at five sizes · `src/client/combat/hud.ts` | — |
| Controls help in practice | VERIFIED | Seen · `index.html` | — |
| Controls help online | MISSING | The card is hidden online · `src/client/screens/screens.css:144` | — |
| Reduced-motion support | IMPLEMENTED | In code and covered by tests, not reviewed by eye · several | — |
| Phone layout of menus | PARTIAL | Menus adapt, but the game cannot be driven · `src/client/screens/screens.css` | — |
| Graphics settings | MISSING | Not found | — |

</details>

<details>
<summary>Extra tools · 5 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| F8 sound test panel | VERIFIED | Opened · `src/client/audio/testPanel.ts` | — |
| F9 network figures | IMPLEMENTED | Needs ?netstats on normal builds. Not opened · `src/client/net/netStats.ts` | — |
| Practice debug readout | VERIFIED | Always visible in practice · `src/client/ui.ts` | — |
| kartDev browser hooks | VERIFIED | Used by this audit. Present in public builds · `src/client/main.ts` | — |
| Server health page | VERIFIED | Read locally and on Railway · `src/server/main.ts` | — |

</details>

<details>
<summary>Wider systems · 10 checks</summary>

| Feature | At audit | Evidence | Follow-up commit / check |
|---|---|---|
| Accounts and profiles | MISSING | No code found | — |
| Friends and parties | MISSING | No code found | — |
| Text chat | MISSING | No code found | — |
| Emotes | MISSING | No code found | — |
| Experience and currency | MISSING | No code found | — |
| Achievements | MISSING | No code found | — |
| Statistics and match history | MISSING | No code found | — |
| Analytics | MISSING | No code found | — |
| Replays and clips | MISSING | No code found | — |
| Admin and moderation tools | MISSING | No code found | — |

</details>

## Sources and scope

The supplied GAME_AUDIT.zip contains the evidence for this snapshot. Reports 01–02 cover scope and feature status, 03–06 cover gameplay, multiplayer, maps, audio and cosmetics, 07–09 cover architecture, tests and team history. Report 10 informed the proposed roadmap. See multiplayer screenshots 05, 12 and 13 for the countdown and tied scores. No live sites or source repository were retested for this tracker.
