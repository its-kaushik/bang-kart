# Progress

Read this with `Kart_Arena_Claude_Code.md` before continuing.

## Status

- **Milestone 1, driving: built and tested. Waiting for the user's playtest and approval.**
- **Milestone 1.5, art direction: complete. The user chose cel shading as the only look on 2026-12-24, so the original look and its F1/F2 switch are gone.**
- **Milestone 2A, weapons and combat practice: complete, as reported by the user on 2026-12-24.**
- **Phase 2B, Batch 2B.1 (Gully Cricket, Jaldi Wahan Se Hato, MKB Aag): complete, as reported by the user.** Batches 2B.2 to 2B.4 are not started.
- **Phases 2C.1 (audio and garage) and 2C.2 (twelve drivers) are complete, as reported by the user.**
- **Phase 2C.3** is complete, as reported by the user on 2026-12-24.
- **Phase 2C.4, headgear, wheels and paint**: Tasks A and B are built and tested. Owner playtest pending.
- **Phase 2C.5, trails, knockout effects and victory animations**: Tasks A1, A2 and B are built and tested. Trails now play in matches too, with the Phase 3B boost. Owner review of the look and sound pending.
- **Phase 2C.6, saved looks and online looks**: built and tested. Owner playtest pending. This is the last milestone of the Garage.
- **Milestone 3 / Phase 3A, private rooms and online deathmatches**: built, tested and merged to `main`. Owner playtest pending. Details are in `MULTIPLAYER_PROGRESS.md`.
- **Bellshot Bay, the second map**: in the game for practice and online rooms, built and tested on `feature/bellshot-bay`. The main menu was redesigned at the same time. Owner playtest pending. Details are in `bellshot-bay/HANDOFF.md`. Deploy client and server together.
- **Phase 3A, friends' night** (the sprint in `PHASE_3A.md`): the reconnect, results and online help fixes are merged and live. **The playtest with real people is still to do, and closes the phase.**
- **Phase 3B, Build 01, manual rocket boost**: integrated, tested and merged to `main` in PR #11. Its Railway deploy failed, and the fix is in Build 02's integration. Owner playtest pending.
- **Phase 3B, Build 02, drift boost and pads**: integrated on `feature/phase-3b-02-integration` and tested as listed in the Build 02 section below. Owner playtest pending. Since merged to `main` in PR #12.
- **Phase 3B, Build 03, boost ramming, adrenaline and overboost**: integrated on `feature/phase-3b-03-integration`, and released with Build 05.5. Tested as listed in the Build 03 section below. Owner playtest pending. This is the last build of 3B.1.
- **Phase 3B, Build 04, jump, double jump and flips**: integrated on `feature/phase-3b-04-integration`, and released with Build 05.5. Tested as listed in the Build 04 section below. Owner playtest pending. The full regression run was done for Build 05.5.
- **Phase 3B, Build 05, flight, freestyle, stunt rewards and perfect dodge**: integrated on `feature/phase-3b-05-integration`, and released with Build 05.5. Tested as listed in the Build 05 section below. Owner playtest pending. Build 06 is not started.
- **Phase 3B, Build 05.5, movement balance and collision geometry**: integrated on `feature/phase-3b-055-integration` and prepared for release to `main` and Railway with Builds 03 to 05. Tested as listed in the Build 05.5 section below. Owner playtest pending. Build 06 is not started.
- **Practice match against the dummies**: merged to `main` in PR #14 and combined with Build 05.5. Owner playtest pending. See the section below.
- **Bots in online rooms**: merged to `main` in PR #16. Owner playtest pending. See the section below.
- **Respawning on Space, and longer spawn protection**: built on `feature/press-to-respawn`. Owner playtest pending. Deploy client and server together. See the section below.
- **Phase 3D.1, Legendary Chappal and Pass the Parcel**: integrated on `feature/phase-3d-01-integration`. Tested as listed in its section below. Owner playtest pending. Deploy client and server together. Merged to `main` in PR #19. Build 06 is not started.
- **Phase 3D.2, Control Uday and Airstrike**: integrated on `feature/phase-3d-02-integration`. Tested as listed in its section below. Owner playtest pending. Deploy client and server together. 3D.3 is not started.
- **Phase 3D.3, Delhi Traffic Police and Maaro Mujhe Maaro**: integrated on `feature/phase-3d-03-integration`, and accepted by the owner on 2026-12-31 as the baseline for 3D.4, with every tuning value as it is. Tested as listed in its section below. Playtest with friends pending. Deploy client and server together.
- **Phase 3D.4, Ruko Zara Sabar Karo and 25 Din Mein Paisa Double**: integrated on `feature/phase-3d-04-integration`, and released with 3D.3 from `release/phase-3d-01-to-04`. Tested as listed in its section below. Merged to `main` in PR #21 and deployed. Owner playtest pending. Deploy client and server together.
- **Phase 3D.5, Utha Le Re Baba**: integrated on `feature/phase-3d-05-integration`, and accepted by the owner on 2026-12-31 as the baseline for 3D.6. Tested as listed in its section below. Playtest with friends pending. Deploy client and server together.
- **Phase 3D.6, Mr. India and Teen Guna Lagaan**: integrated on `feature/phase-3d-06-integration`, and released with 3D.5 from `release/phase-3d-05-to-06`. Tested as listed in its section below. Owner playtest pending. Deploy client and server together. 3D.7 is not started.
- The game is hosted on [Railway](https://bang-kart-production-9c1ea696.up.railway.app/), which redeploys on every merge to `main`. A deploy ends all running rooms, so do not merge during a playtest.

## Next action

Playtest Phase 3D.6 with two friends. Judge whether a victim of Mr. India feels fairly warned, whether the caster can choose the double they mean while driving, whether the grey "Something solid is in between" comes up too often, and whether a fooled player laughs without doubting the scoreboard. Listen to the new sounds (F8). Do not start 3D.7 before the owner asks.

Playtest Phase 3D.5 with a friend. Judge whether the caster can land a direct hit on purpose, whether rivals can spot and punish the dive in 0.35 seconds, and whether the lift leaves enough view to keep fighting. Listen to the new sounds (F8). Do not start 3D.6 before the owner asks.

Playtest Phase 3D.4 with a friend. Judge whether the queue is readable while being chased, whether it is obvious that doing nothing keeps ×2 safe, and whether four airstrikes in a row leave rivals enough chances to hit back. Listen to the new sounds (F8). Write the answers down before changing any balance.

Playtest Phase 3D.3 with a friend. Judge whether a first-time driver can hit a third kart on purpose after two or three swings, and whether players choose the aimed blast under pressure or burst by accident. Listen to the new sounds (F8).

Playtest Phase 3D.2 with a friend. Judge whether a first-time player can aim and cancel without help, whether anyone falls for a fake crate, whether the caller and the rivals can get out of the lane in two seconds, and whether the horn should have longer to push a bomb. Listen to the new sounds (F8). Do not start 3D.3 before the owner asks.

Playtest Phase 3D.1 with a friend. Judge whether people discover the catch, whether they can tell who has the bomb, whether a last-second pass feels earned on both screens, and whether a Golden Chappal can be batted at all over a slow line. Listen to the new sounds. Do not start 3D.2 before the owner asks.

Playtest Build 05.5 with a friend. Judge whether 1.5 seconds of thrust is enough, whether a fourth repeat paying nothing reads as a rule or a bug, whether people hide in the palm fort, and whether landing on the double containers feels right. Do not start Build 06 before the owner asks.

Playtest Build 05 with a friend: tap **Q**, hold **E**, lift the nose with **S**, and roll with **Shift + A/D**. Judge whether flying everywhere beats driving, whether everyone hops for fuel, the 0.08 second dodge, and the invisible walls above double containers. Do not start Build 06 before the owner asks.

Playtest Build 04 with a friend: **Q**, then **Q** again with W held, then a tap of **W** just before the second **Q**. Judge the 0.2 second window for the front flip, the high jumps off the ship's ramps, and the lower camera at the ends of the underpass.

Playtest Build 03 with a friend: ram someone from behind, from the side and head-on while boosting, then hold **W + E** past an empty tank and let go before full heat. Judge the 5 second lockout and whether pads give too much fuel.

Playtest the Build 02 drift: hold **Shift** in a turn, let go for the boost, and drive over the pads, in practice and online. Judge whether the boost is worth the speed a drift costs.

Playtest the Build 01 boost with a friend: hold **W + E**, in practice and online. Listen to the trails, and judge the 5 degrees of extra view and the steering at 33 m/s.

Run the friends' night playtest: six to eight people on at least two home networks, 20 to 25 minutes on Railway, with the playtest card in `PHASE_3A.md`.

Playtest online: `npm run dev`, create a room, open the invite link in a second window and play a match. Then try it from a second computer on the same Wi-Fi.

Playtest the Style tab in `npm run dev`. Press Escape, open Garage and pick Frog, Checkout, Duck Pilot, Donut Drift and Galaxy. Switch only the body to Phantom, then Bunker, then back. Press Original, try the rest in practice, then hit a wall. Stop at 2C.4 Task B.

Review the animated cosmetics: open Garage and try the Trail, KO and Victory tabs with sound on. Equip a KO effect and use the practice drills to get knocked out, then win a short online match with a victory animation equipped. Stop at 2C.5 Task B.

Try saving: equip a full look in the Garage, refresh, then close and reopen the browser. Join a friend's match halfway through and check that you see each other's karts. Then press **Reset to default**. Stop at 2C.6.

Use F8 in practice to audition individual sounds and combat mixes. Do not start 2B.2 before the user asks.

## Phase 3D.6, Mr. India and Teen Guna Lagaan (2027-01-01)

Nineteen items. `stealth` and `decoys` come last, and all earlier ids are as before. `PROTOCOL` is 15. In ordinary crates Mr. India is 1 in 37 and every other item 2 in 37. From Paisa Double, which leaves itself out, Mr. India is 1 in 35 and the others 2 in 35. Rules are in `phase-3d6/CONTRACT.md`, decisions in `RULES-HANDOFF.md`, looks and sounds in `HANDOFF.md`. Numbers are in `combat/config.ts`, as the rules branch had them, plus `DECOYS.over`, below.

Changed at integration:

- `phase-3d6/integration.patch` was applied once. Added by hand: `swap` in `connection.ts`, its way through `online.ts`, and `heardBy` in `main.ts`, so practice keeps the same secrets as a room.
- **A swap could go straight through a stack of containers.** Only walls, decks and ramps stopped it. Now anything solid taller than 2 m (`DECOYS.over`) does, and the card says "Something solid is in between". Crates, barriers and rails can still be crossed. Nothing is spent on a refusal. With random driving the marked double was refused for this 20% of the time on Depot 07 and at most 27% on Bellshot Bay.
- **Practice gave fake shots away.** The danger warning only counted real rockets and grenades. It now counts fake ones too (`client/combat/danger.ts`).
- `spar` in the practice tools also clears doubles and fake shots.
- **Name tags covered the cards at the top**, such as the slam of Utha and the swap while towed. Names now have a layer of their own under the combat HUD, in rooms and in practice, so no card can be covered at any window size.
- **A blocked double is plain to see before pressing**: red, struck through, and the card reads "No. 2 blocked" with the reason. It was pale grey, which got lost in front of containers.
- **Slides on sand show better**, for every kart alike: wider and darker marks, and a little more smoke that hangs a little longer. A hidden kart that stands still or drives straight leaves as little as before.
- `online.state()` reports veils, what each kart wears and the tyre marks, for tests.
- **The jump limit in `combat/jump`.** The rules branch had raised it from 5.7 to 7.1 m on Depot. That is justified: ordinary jumps, a double jump off a container included, peak at 5.58 m, but an Utha lift reaches about 6.9 m, with the 3D.5 items too. A rocket in the air alone reaches 5.89 m, so Utha is not the only reason. 7.1 m stays as the limit for everyone, and 5.7 m is back for karts that are neither lifted nor on a rocket. Ordinary jump heights have tests of their own.

Checked: type checks and build. 984 unit and network tests in 48 files around the change, then 190 of them again on the last code. `e2e/illusionMatch.spec.ts` with three players on Depot 07 at 0 ms and Bellshot Bay at 150 ms:

- Mr. India: seen, named, heard and announced only for its driver. Heart by distance, tyre marks and smoke while sliding, flicker at the end. One dash on a full-health kart is one KO and one reward. A miss cuts the engine (15.9 to 13.0 m/s, and 17.3 again 0.4 s later). Shield, Maaro, a live parcel, Utha with the end time kept.
- Teen Guna: three doubles, a swap at 22 m/s on Depot and 12 m/s on Bellshot, fake KO and then SCAM HO GAYA after about 0.5 s without reward, a dash wasted on a double, parcels, tow, Ruko, and each refused swap.
- Both: two copies from Paisa, joining late, reconnecting, KO, respawn, the match ending during both, and a rematch.
- In practice: privacy, and the panel with all 19 at 1280×720. The real 3D.5 page is told to refresh on Create and on Join.

Players and positions in these tests are scripted, and the server, pages and controls are real. At a swap no body moved more than 0.34 m in a frame.

Performance, a real match with one page and seven bots on an Apple M5, headless Chrome at 1280×720. Frame cost is without the frame limit, two rounds each:

| | 8 karts | 8 karts and 24 doubles |
| --- | --- | --- |
| Frame, mean | 1.5 to 1.8 ms | 3.0 to 3.4 ms |
| Slowest 5% | 2.4 to 2.5 ms | 4.6 to 5.0 ms |
| Frames per second, no limit | 550 to 660 | 300 to 330 |
| Draw calls | 202 to 250 | 605 to 754 |
| Server tick, median | 0.16 to 0.21 ms | 0.27 to 0.28 ms |
| Server tick, p99 | 0.6 to 1.1 ms | 1.2 ms |
| Snapshot | 960 B | 1957 to 2030 B |
| Per player | 28 kB/s | 57 to 60 kB/s |

After six more rounds of doubles the counts of geometries, textures, shaders and views were the same. The JavaScript heap read 116, then 132 MB in one run and 151, then 152 in the other, without a forced collection. The scripted scene in `HANDOFF.md` (1.7 to 3.6 ms, 367 to 976 draw calls) is a different measurement.

Film: `phase-3d6/gameplay/india-guna-live.mp4`, both screens side by side, scripted players in a real match, no sound, not to be committed.

Known:

- Hiding is only visual. The position of a hidden kart is still sent to every page, so a changed client could show it. Accepted by the owner.
- Doubles do not collide, so driving into one tells it apart.
- Watching the score in the half second after a hit gives the fake KO away.
- A hidden kart leaves marks and smoke only when it slides.
- Doubles about double the traffic and triple the draw calls while all 24 are out.

Not checked: the full suites, the sounds by ear, feel and balance, people on real networks, slower laptops, other browsers.

### Release check of 3D.5 and 3D.6 (2027-01-01)

On `release/phase-3d-05-to-06`. `main` had nothing new since PR #21. A clean build from the files that Railway gets, all 2109 unit tests, all 235 network tests, and the full browser suite, one worker: 310 tests in 43 files, and every one of them has passed. The first run of 306 passed 287. Eleven of the other 19 were the causes below. The last eight ran into the Mac going to sleep on an empty battery, and passed afterwards.

What the browser run found, both fixed here:

- **Warnings were partly covered with a card open**, since 3D.5. The groups of cards for Utha, Mr. India and Teen Guna are empty most of the time, and each still left a gap of 9 px in the stack. That pushed the Ruko queue down over AIRSTRIKE!, and BANKRUPT over the wait to come back. The groups take no room of their own any more.
- **The practice panel covered the top of the help card** in windows of 786 to 821 and 921 to 942 px, since nineteen items are ten rows. The closer rows now start at 830 px and the smaller help card at 950 px. The test covers 23 window sizes instead of 19.
- Tests put right, without loosening one: the list of voice files has all fourteen lines, and two tests of what covers what now measure what is inside the layer of marks over doubles, which is as large as the screen, instead of the layer.
- **Bots knock each other out about 8% less than before**: 18.5 times in two minutes on Depot 07 instead of 20.2, and 16.8 instead of 18.3 on Bellshot Bay, over 40 matches each. Some hits go to doubles now. `bots` wanted more than 12 in each of three matches, which even the last release misses now and then, and it got 11 on GitHub. It now takes twelve matches a map, and wants more than 13.5 on average.
- Not the game: on a Mac whose sound output is asleep the audio tests need `KART_NO_SPEAKERS=1`. Soon after `npm run dev` starts, Vite's page can lose its line and reload itself in the middle of a test. The built game does not do that (12 of 12).

Not checked: the sounds by ear, feel and balance, people on real networks, slower laptops, other browsers.

## Phase 3D.5, Utha Le Re Baba (2026-12-31)

Seventeen items, each 1 in 17 of ordinary crates. Picked by name in the practice panel, and the number keys are as before. `PROTOCOL` is 14. Rules and events are in `phase-3d5/CONTRACT.md`, decisions in `RULES-HANDOFF.md`, looks and sounds in `HANDOFF.md`. All numbers are `UTHA` in `combat/config.ts`, as the rules branch had them. No other weapon changed.

- **Utha Le Re Baba** (power 10, `lift.wav`). Space lifts the caster and every rival within 12 m that is in the open, about 3 m, with 40% gravity for 4 s, also after landing. A fresh Space in the air, with 0.6 m of room, locks a slam: 0.35 s of warning, then the dive. 100 to a kart it comes down on, 60 out to 4 m, 30 out to 8 m, and a shove. Knock out the caster and everybody drops at once, without an impact.
- A shield stops the harm, not the lift or the shove. Maaro banks it. Copies from Paisa Double are used one after the other. There is no ordinary ground slam, and F is unbound.

Changed at integration:

- `phase-3d5/integration.patch` was applied once. It holds the wiring, closer rows in the practice panel, and the held model that goes away once the lift is called.
- **The spoken line covered the keys for the air** at 1280×720, since Utha puts everyone up there just as it is spoken. Lines now sit above those keys while they show.
- **The warning now follows a caster who is pushed**, as the owner asked. Both rings, the card and its arrow go by `slamLanding`, which takes the steps that are left of the warning and the dive, with the same code as the server. Every page works it out from the kart it already has, so nothing more is sent. The ring slides there in about a tenth of a second, ignores changes under 8 cm, and goes to another level at once. Physics, damage and timing are as before.
- A shorter help line in practice, which ran over the panel.
- `online.state()` reports what is on screen of Utha, for tests.
- **Tests the rules branch had loosened are firm again.** Gambling bots: "more than 0" only shows that it happens in play, so there are now fixed cases for a willing bot, an unwilling one, a rival near and a rival closing in, and 1000 offers that must come to about 35%. Drift: Utha has cases of its own, for a drift that ends unpaid and a free boost that keeps its clock. Boost: fuel must match exactly what the rocket burnt, in the air too. The change to `copWeapons` was right: `collects` is not sent, so the copy took a crate that the original could not. `strikeLive` now refuses protocol 13 too.

Checked: type checks and build. 270 unit and network tests in 15 files around the change, and `bots`. `e2e/uthaMatch.spec.ts` with three players on Depot 07 at 0 ms and Bellshot Bay at 150 ms: both damage rings and a direct hit with its credit, a rocket at the caster in the warning, a second jump in low gravity, a horn at three moments, from the start of the warning to the dive, shield, Maaro, a live parcel, overlapping lifts, two copies from a crate, the deck from both sides, the lowest rib, container roofs, joining late, lost lines, coming back during the lift, and a rematch. Eight karts with Utha all the time held 60 FPS with one page open, with and without reduced motion, and left nothing on screen or playing. `uthaView` in practice at 1280×720, `audio`, and the released 3D.4 page told to refresh.

The ring against the real impact, on all three pages, last frame before it. "Mark" is how far off it was before the correction:

| Horn | Mark | Ring at 0 ms | Ring at 150 ms |
| --- | --- | --- | --- |
| None | 0.00 m | 0.00 m | 0.00 m |
| Tick 1 of 21 | 2.84 m | 0.00 m | 0.00 m |
| Tick 12 | 0.55 m | 0.00 m | 0.31 m at most |
| Tick 22, as it dives | 0.97 m | 0.54 to 0.97 m | 0.97 m |

It never moved without a push, and never trembled. Film, from before this correction: `phase-3d5/gameplay/utha-live.mp4`, scripted players in a real match, not to be committed.

Known:

- A shove just as the dive begins leaves about 0.1 s until the impact. News of it takes a snapshot or more to arrive, so most pages hear of it too late to move the ring much, or at all (0.54 to 0.97 m off in the match test at 0 ms, 0.97 m at 150 ms). Whoever blew the horn sees it at once. Harm always follows the real landing.
- Bots clear out of the place that was locked, and do not take a later push into account.

Not checked: the full suites, the sounds by ear, feel and balance, people on real networks, other browsers.

## Phase 3D.4, Ruko Zara Sabar Karo and 25 Din Mein Paisa Double (2026-12-31)

Sixteen items, each 1 in 16 of ordinary crates. Both are picked by name in the practice panel, and the number keys are as before. `PROTOCOL` is 13. Rules and events are in `phase-3d4/CONTRACT.md`, decisions in `RULES-HANDOFF.md`, looks and sounds in `HANDOFF.md`. All numbers are `RUKO` and `PAISA` in `combat/config.ts`, as the rules branch had them.

- **Ruko Zara, Sabar Karo** (power 1, `freeze.wav`). Space opens a 6 m field for 5 s that catches up to eight rockets, airborne grenades, confusion shots and airstrike bombs. A tap sends the oldest, holding for 0.25 s sends all, and so does the end of the time. Whoever lets a shot go gets the credit.
- **25 Din Mein Paisa Double** (power 4, `double.wav`). Space arms the next real crate, which then gives two complete uses, and never Paisa itself. A tap keeps them. Holding for 5 s risks them: 40% four uses, 30% two, 20% none, 10% none and a knockout of oneself.

Decided by the owner: a grenade caught with its fuse nearly out can hurt whoever lets it go, bots gamble as they do, and the player's own queue curls round the kart while those of others trail behind.

Changed at integration:

- **Two quick presses could pass for one long one** when the server heard of the release in between late. Two taps of Ruko became a volley, and a gun won with Paisa stayed silent while fire was held. A late release is now always seen for one tick, and later copies of a prize count late keys too. This also covers the tow and Maaro.
- **A caught bomb went on whistling.** Its whistle now ends with the catch. Rockets and confusion shots already went quiet.
- **The BANKRUPT card overlapped the wait to come back.** That now moves down while the card is up.
- **The queue of Ruko covered half of the airstrike warning.** The warning and its arrow now go under the queue, or under the Paisa cards.
- `online.state()` reports what is on screen of both weapons, for tests.
- Two tests that the rules branch had narrowed are firmer: `chappal` now also counts that chappals were thrown and timed, and `world` has a case for Paisa, which keeps spawn protection when armed and loses it when the prize is used.

Checked: type checks and build. 456 unit and network tests around the change, with `hustleLink` and `brawlLink` on the final code. In a browser, `e2e/hustleMatch.spec.ts` with three players on Depot 07 at 0 ms and Bellshot Bay at 150 ms: two Rukos and one rocket, that rocket back at its shooter, bombs of a real airstrike that outlive it, a mixed queue, eight rockets in one volley, joining during a collection, a fake crate, two whole grenade pickups, a line lost during a gamble, all four outcomes, and four airstrikes in a row. Three pages and the server agreed on health, score, ammo and copies after each. `hustleView` in practice at 1280×720, `brawlMatch` on Bellshot Bay at 150 ms for the tow and Maaro, and a real 3D.3 page told to refresh.

Outcomes in tests and in the film are arranged by `e2e/rigged.ts`, which runs the server inside the test and seeds its dice. The game has no such control. Film: `phase-3d4/gameplay/ruko-paisa-live.mp4`, scripted players in a real match, not to be committed.

Known:

- Standing still in the lane of an airstrike catches two of its eight bombs. More takes driving along it.

### Release check of 3D.3 and 3D.4 (2026-12-31)

On `release/phase-3d-01-to-04`, with `main` merged in: a clean build from the files that Railway gets, all 1930 unit tests, all 213 network tests, and 35 of the 39 browser files, one worker. Before the merge the owner chose to leave out the four that this release does not touch: `flightView`, `garage`, `loadout` and `ramView`. Those four passed after PR #21 was merged, as reported by the owner, so all 39 have passed.

- **The practice panel covered the top of the help card** on laptop screens, since sixteen items take two more rows. Its rows are closer, the smaller help cards start sooner, and the panel also closes itself when the window is made small later. The test covers 19 window sizes instead of 15.
- Tests put right: the list of voice files is now all eleven, the garage trips get the time that spawn protection takes, and the bots of `trickMatch` find no crates in the test of two strikes at once, where one of them now and then fired a confusion or called a strike of its own.
- `ramLines` failed once on GitHub: its kart drove in circles until it overheated, and in 1 of 16 tries here it crossed energy pads instead. It now drives at a wall, which took 6.00 s in 16 of 16.
- `memeMatch` and `trickMatch` have tests that load source files, so those need `npm run dev`, not the built game. Keep a Mac awake during browser runs (`caffeinate -dimsu`): pages stop when it sleeps, and tests time out.

Not checked: frame times, the sounds by ear, feel, people on real networks, other browsers.

## Phase 3D.3, Delhi Traffic Police and Maaro Mujhe Maaro (2026-12-31)

Fourteen items, each 1 in 14 of crates. Both are picked by name in the practice panel, and the number keys are as before. `PROTOCOL` is 12. Rules and events are in `phase-3d3/CONTRACT.md`, decisions in `RULES-HANDOFF.md`, looks and sounds in `HANDOFF.md`. All numbers are `TOW` and `MAARO` in `combat/config.ts`.

- **Delhi Traffic Police** (power 5, `tow.wav`). Space hooks a rival up to 20 m away, for up to 4 s. Swing them, then Space again flings them. The first third kart they hit within 0.7 s, and before they land, takes 40, and the thrown kart 15.
- **Maaro Mujhe Maaro** (power 9, `absorb.wav`). Space banks up to 100 damage for 4 s. A tap lets it out all round, holding for 0.25 s aims it along the nose.

Changed at integration:

- **Longer throws: `TOW.fling.up` is 6, not 3.** Same start, level ground: standing 4.5 to 8.8 m, half swing 6.5 to 12.6 m, full swing 8.5 to 16.4 m, and 0.28 to 0.55 s in the air. The 0.7 s are unchanged. In 3,450 random throws on both maps at each value, none passed the ceiling, a wall or the ship's deck. The kart rises 0.8 m, so from the ground it still meets the side of a container, and lands on top only when it was thrown in the air or from height.
- **A rocket taken in by Maaro hid the screen in smoke for 0.8 s**, just when it is time to aim. A direct hit used to be a knockout, so nobody saw it. For the driver who takes it in, the explosion now keeps its flash, ring and sparks only.
- `online.state()` reports what is on screen of both weapons, for tests.

Checked: type checks and build. 515 unit and network tests around the change, and six new ones in `tests/combat/brawlTogether.test.ts`. In a browser, `e2e/brawlMatch.spec.ts` with three players on Depot 07 at 0 ms and Bellshot Bay at 150 ms: a swing into a third player, a parcel that moves on in the crash, a captive who turns Maaro on the towing kart, an airstrike taken in, two Maaros, joining during a tow and a lost line while charging. Also a cable cut by containers, the deck stopping a burst and a blast, seven bots with only these items, and a real 3D.2 page told to refresh. `brawlView` with real keys on both maps, F8, streamer mode, putting away the airstrike, and a chappal caught with steering reversed. Film: `phase-3d3/gameplay/tow-maaro-live.mp4`, scripted players in a real match.

Measured online, over 51 throws: the arrow and the real throw differ by about 3 degrees, 6 at the 90th percentile, the same at 0, 80 and 150 ms.

Known:

- A direct rocket fills Maaro, and the blast it gives knocks out a kart at full health. This follows the brief.
- A captive who jumps or boosts after being thrown goes further than the arrow says, up to 21 m.
- A line lost before the server has heard the first press of Maaro starts nothing. The item is still there.

Not checked: the full regression run, frame times, the sounds by ear, feel, people on real networks, other browsers.

## Phase 3D.2, Control Uday and Airstrike (2026-12-31)

Twelve items, each 1 in 12 of crates. Both are picked by name in the practice panel, and the number keys are as before. `PROTOCOL` is 11. Rules and events are in `phase-3d2/CONTRACT.md`, decisions in `RULES-HANDOFF.md`, looks and sounds in `HANDOFF.md`. All numbers are `CONTROL` and `AIRSTRIKE` in `combat/config.ts`, aiming by hand is `RETICLE` in `client/tricks/aim.ts`.

- **Control Uday** (power 12, `control.wav`). 35 m/s for 1.5 s, no damage. Left and right are swapped for exactly 4 s, then 2 s of immunity. Up to two fake crates, 8 to 20 m away, for the victim only.
- **Airstrike** (power 7, `strike.wav`). Hold Space 0.2 s for the view from above, up to 5 s. Mouse or arrows aim, WASD drives, letting go calls it, Escape cancels. Letting go within 0.15 s of the view opening cancels too. Lane 35 x 8 m, 2 s of warning, eight bombs over 1.5 s, 100 direct, up to 70 splash within 4 m. The caller can be hit.

Changed at integration:

- **The jet could never be seen from behind the kart.** It was removed with its strike, half a second after the last bomb, just as it came into view. It now flies its own way out, is 1.5 times the size, trails saffron and green, and climbs slowly enough to stay in the picture. Its shadow runs over the ground all the way, not only inside the lane. Its sound moves from side to side. The chase camera does not follow it.
- Smoke of a bomb falling within 5 m of the camera filled the screen, and is left out.
- "got you with a airstrike" says "an".
- Where bombs land is worked out once per strike. Each bot did it again on every tick, which made a full bot match on Bellshot Bay cost the server 4.5 times as much as before.

Checked: type checks and build. Unit and network tests for combat, bots, both weapons, audio, input, drift, flight, jump, recovery, looks, rooms, reconnection and 3D.1. In a browser (`e2e/trickView`, `trickMatch`, `trickPlay`): a victim driving into a fake and then a real crate on both maps, at 0 and 150 ms; a lost line, a knockout and a respawn while confused; every way out of aiming, online too, with a rematch; two strikes and two confusions at once among bots, with one player joining and one reconnecting in the middle; a bomb batted back at its caller for the knockout; horn, shield, a pilot in the air, the underpass, a parcel going off while aiming, and a chappal caught while confused. `memeMatch` and most of `memeView` still pass. A real 3D.1 page is told to refresh. Film: `phase-3d2/gameplay/uday-airstrike-live.mp4`.

Measured: eight blasts and the jet peak at -5 dB before the limiter, which starts at -3.

Not checked: the full regression run, the sounds by ear, feel, people on real networks, slower laptops, other browsers.

Known limits, not rebalanced:

- **Bots cannot cope with swapped steering.** A hard bot hit nothing in 40 tries, against 33 normally.
- **The horn has 33 to 100 ms to push a bomb away**, the bat about 270 to 300 ms. The horn is close to luck.
- On Bellshot Bay the jet flies above 26 m, so it only shows at the top of the picture as it leaves. The shadow does most of the work there.
- A key let go and pressed again within one tick (17 ms) counts as held. True of every weapon, and faster than a finger.

## Phase 3D.1, Legendary Chappal and Pass the Parcel (2026-12-31)

Ten items, each 10% of crates. Practice keys: 1 to 8 as before, 9 chappal, minus parcel, 0 empties the slot. `PROTOCOL` is 10. Rules and events are in `phase-3d1/CONTRACT.md`, decisions in `RULES-HANDOFF.md`, looks and sounds in `HANDOFF.md`. All numbers are `CHAPPAL` and `PARCEL` in `combat/config.ts`.

- **Chappal** (power 2, `chappal.wav`). 28 m/s on top of the kart's speed, out 14 m and back. One press in the last 0.25 s catches it, an earlier one on the way back spoils it. 30 damage, +10 a catch up to 70, 8% larger and faster each time up to 1.4x. The fifth catch makes gold: one throw, 100 damage, through everyone, harmless on return. A miss costs 20 health and the item. A blocked one is gone after 2.5 s.
- **Bat or horn** turns it once, for the new owner's credit. It never comes back, and frees the thrower's slot. Gold stays gold, so it goes on through others until a wall or 2.5 s.
- **Parcel** (power 3, `parcel.wav`). 42 m/s, sticks to the first rival, 8 s that never restart. Passed by a new contact at 2 m/s or more, not for 0.35 s after it moved, nor straight back before the two were 3 m apart. 100 to the carrier, grenade falloff to 6 m for the rest. The last to pass it gets the credit.
- **Carrier drops out.** Up to 3 s changes nothing. Then the kart is taken off as usual and the parcel lies there with its fuse and credit. The rules branch had kept the kart on the track instead.

Fixed at integration: that, the return arrow being hidden behind the practice panel, and the practice panel touching the help card at 1024x700 and 1280x756.

Checked: type checks and build. Unit and network tests for the chappal, parcel, combat, weapons, bots, audio, rooms and reconnection. In a browser (`e2e/memeView.spec.ts`, `memeMatch.spec.ts`), on Depot 07 and on Bellshot Bay with 150 ms: five catches, gold batted back for a knockout, a miss, a parcel passed back with 20 and 11 ticks left, a third player joining mid-fuse, a drop and a return, seven bots, an outdated page, catching while boosting, drifting and flying, and the return arrow. `tests/net/memeDuel.test.ts` runs the two duels on both maps at 0 and 150 ms. Film of both screens: `phase-3d1/gameplay/chappal-parcel-live.mp4`.

Not checked: the full regression run, feel, the sounds by ear, people on real networks, slower laptops.

Known limits: over 150 ms a gold thrown from about 11 m shows on the other screen only as it arrives, so batting it takes a guess (rockets are the same). Action sounds are synthetic or reuse existing effects.

## Respawning on Space (2026-12-31)

- A knockout costs 3 s (`COMBAT.respawnDelay`, was 2). Then the card says **Press Space to respawn** and waits for as long as it takes. Presses before the end do not count, and a held key has to be let go first.
- Protection is 2.5 s (`COMBAT.protection`, was 1.5). Only firing a weapon ends it early, the bat and horn included. Boosting, ramming, raising a shield and collecting a crate all keep it. Blasts, bats and horns can still shove a protected kart.
- `Fighter.manualRespawn` is on for the practice player and for people in rooms. Bots and dummies come back by themselves after the same 3 s.
- Online the server decides. Someone who drops while knocked out returns to the prompt. Someone who was never on the track in this match goes straight in.
- `PROTOCOL` is 9, so pages from before are told to reload.
- **R** in free practice still puts the kart back at once.

## Bots in rooms (2026-12-26)

The host can add Easy, Medium and Hard bots to any room, so two friends can play with six bots. `PROTOCOL` is now 8, so deploy client and server together.

- `src/shared/bots/`: `nav.ts` where karts can drive, on both storeys; `bot.ts` one driver; `squad.ts` those of one match; `skills.ts` what each level is good at; `people.ts` names and looks. `src/server/room.ts` gives them seats.
- **Same rules.** A bot answers with a player's control byte, so health, speed, weapons and cooldowns are the same. It sees others late by its reaction time, and only in view or within 16 m. One it only hears, behind cover, it drives to but does not shoot at. Out of sight it only gets a rough guess, "near that crate". Bots fight everyone, each other included, and spread out over targets.
- **Rooms.** Host only, and only between matches. Bots never host and never keep a room open. The one with the fewest KOs gives up its seat to a person, even mid-match, and leaves no row in the results.
- They jump over rockets and mines. They do not drift for boost, fly, flip or ram on purpose yet.
- The practice rivals in `src/shared/combat/sparring.ts` are separate: they are one team against one player. Neither uses the other's code.

Simulated with Medium bots, four 5 minute matches per row, so rough: seconds between KOs with 2, 4 and 8 of them were 29, 10 and 4 on Depot 07 and 25, 10 and 5 on Bellshot Bay. 3 to 9% of KOs were their own doing. Nobody stood still for over 2 s. Eight bots cost 0.04 to 0.13 ms of a 16.7 ms tick on an Apple M5. Hard beat Medium 23 to 5, and Medium beat Easy 26 to 2, of 30 each. 1 to 1.5% of machine gun rounds still go into cover: the target ducked a moment ago, or the bot is emptying a gun it has held for 14 s.

Checked: type check, build, 1,561 unit and 148 network tests, and the browser tests in `bots` and `friendsNight`. `firstMatch`, `multiplayer` and `reconnect` passed before the fixes from the PR #16 review, which only touch `src/shared/bots/bot.ts`. The overheat test in `ramLines.test.ts`, which has no bots in it, failed in 2 of 11 runs here and 0 of 6 on `main`, and is recorded further down as failing now and then. The other browser tests were not rerun on this base. Not verified: how bots feel to play against, real home networks, Railway's speed, Safari and Firefox.

## Practice match (2026-12-26)

The owner asked for practice to feel like a real match, with every dummy after the player. **Practice** in the menu now starts one: a countdown, three minutes or first to 10 KOs, you against five rivals. **B** goes round Easy, Hard and Off and is remembered. **O** or any drill ends it. `/?practice` stays quiet until a level has been chosen.

- `src/shared/combat/sparring.ts` holds the drivers, the route finder and the `SPARRING` numbers. All five hunt the player. They circle to different sides between attacks and take turns opening fire, at least `pace` seconds apart.
- `Fighter.team` is new and used only here: karts on one side cannot hurt or burn each other or trip each other's mines. Online play never sets it.
- `src/client/combat/practiceMatch.ts` holds the match rules, score, streaks, warnings of incoming shots and the result. It shares `MatchHud` with online play.
- R does nothing during a match, because it would be a free repair. The item keys and buttons, T, G, N, C and V are refused.
- Simulated against an unarmed player driving a fixed route, four runs of 90 seconds: 2.7 (Depot) and 1.2 (Bay) knockouts a minute on Easy, 3.3 and 3.2 on Hard.
- Rivals do not drift, and do not steer around the player's mines.
- **Combined with Build 05.5.** Played by a script in a browser on both maps: countdown, rivals hunting, result, rematch and the way back to free practice all work, with no console problems. The knockout messages were first released on top of the speed readout, and now start below it. Checked with five messages at once at 17 window sizes. Rivals drive up the ship's ramp, but do not jump or fly. A mine now needs both rules: it reaches by height, and never goes off for an ally. No automated tests cover the match: the owner asked for them to be removed. Not judged by a person.
- **The Match button sits in the free cell at the end of the practice panel.** A row of its own pushed the panel into the help card at four laptop sizes.
- Not settled: `e2e/maps.spec.ts:44` failed twice on this branch, and the horn tests at `e2e/specials.spec.ts:68` and `:81` failed once on an overloaded machine and were not rerun. None was compared with `main`.

## Phase 3B · Build 05.5 · Balance and collision geometry (2026-12-26)

Both agents' uncommitted work, combined on `aff12c8`. The practice match from PR #14 was merged in afterwards. `relief.ts`, `combat/world.ts` and `tests/flight.test.ts` were changed by both, in different places, and merged without conflicts. Details are in the [balance](phase-3b55/BALANCE-HANDOFF.md) and [geometry](phase-3b55/GEOMETRY-HANDOFF.md) handoffs. `PROTOCOL` is now 7 and both maps are at revision 3, so deploy client and server together.

### Values in force

All in `src/shared/balance.ts`. `KART_BALANCE=build05` plays the old ones, on a dev server only.

| | Build 05 | Build 05.5 |
| --- | --- | --- |
| Fuel for thrust in the air | 37.5 a second | 45 a second |
| Full thrust allowance | 2 s | 1.5 s |
| Allowance comes back | All at once on landing | Evenly over 1.5 s on the ground |
| Same trick in a row | Always 100% | 100, 50, 25, then 0% |
| Stunt fuel | No limit | 25 within any 5 s |
| Perfect dodge: rocket was due to hit within | 0.25 s | 0.34 s, still +15 |

Front flips and backflips are different tricks. Left and right rolls are the same one.

### Changed in integration

- **The stunt card gives the real reason for no fuel**: "Tank full", "Repeated trick" or "Stunt reward limit reached", from the server's event. The trick is celebrated either way. `capped` in that event is now true only when the limit, and not a full tank, held the fuel back. What is paid did not change.
- **The AIR gauge stays after a landing** while the allowance comes back, says "Recharging", and leaves when it is full. On the ground it shows only that bar, because E is the ordinary boost there and the tank has its own meter.
- **Browser tests could not load `balance.ts`**, because `import.meta.env` does not exist outside Vite. Fixed.
- **`tests/net/ramLines.test.ts`** drove a circle that brushed the lighthouse rocks. Their edge moved by about 0.3 m, so the kart now passes over an energy pad while its player is away. The test takes that pad into account, and still fails if coming back itself gives fuel.

### Tests

| Check | State |
| --- | --- |
| Type check, production build, and a build from only the committed files Docker receives | Pass |
| 1,537 unit and 138 network tests | Pass on GitHub |
| Browser suite, 207 tests, before the practice match was merged in, headless Chrome, one worker, production build | All pass, but not in one run. The first run of 195 had 26 failures and the laptop slept through part of it. The 16 files with a failure, or that ran near the sleep, were then run again: 145 of 145 |
| What those failures were | One real bug, the HUD overlap below. Five tests that had not kept up with Builds 04 to 05.5, one that mistook grenades for drift releases, two stopped by the port chosen for the test server, and the rest timeouts from the sleep |
| After merging the practice match | Unit and network tests on GitHub, and the browser tests it could affect. Results are in PR #13. The other browser tests were not rerun |
| A real Build 05 page against this server | Refused, and told to refresh |
| Eight karts boosting at once, on this Mac | 60 FPS. Server tick 0.08 ms median, 0.25 ms p99 |

- **Help card and practice panel overlapped** on laptop screens, by up to 78 px at 1440 by 789, since the card grew in Builds 04 and 05. Its smaller versions now start sooner. Checked at 17 window sizes, and the test covers 15 instead of 3.
- **Drift releases heard are releases made.** One run heard 13 where 11 were paid. Kart by kart, over seven runs on Builds 05 and 05.5, every release matched the server's events. The other two were grenades from a crate, which share the sound. Nothing was played twice, and no prediction or replay was involved: rivals' drifts are read only from snapshots. The test now tells the two apart and wants the exact number for each rival.

### Known

- Sloping roofs and rocks are flat steps, up to about 0.8 m off. The reefs are about 1.5 m too tall at the rim. Gaps narrower than a kart between props are filled.
- A double jump from a stacked roof meets the flight ceiling 1.9 m up and is cut short.
- The camera can pass through the bell, its beam and the gantry brace.
- Rewards of 7.5 or 3.75 are rounded on the card, so 15 + 8 + 3 can show for 25.
- A nonstop flyer is still in the air for about 80% of the time, and few weapons reach it.
- The outer walls look 1 m tall and hold at every height, with nothing to show it.
- Dedicated recordings are still missing for most jump, flight and stunt sounds. Existing ones stand in.
- Build 06 needs a second control byte for F, and so another `PROTOCOL`.

## Phase 3B · Build 05 · Flight, stunts and perfect dodge (2026-12-25)

Both agents' uncommitted work, combined on `62383ff`. No file was changed by both. The wiring patch, `connect.patch`, applied cleanly and **is already in**. It, the filming script `film.mjs` and the recordings are not committed, and exist only in the `kart-3b05-integration` checkout. Details are in the [rules](phase-3b5/RULES-HANDOFF.md) and [presentation](phase-3b5/HANDOFF.md) handoffs. `PROTOCOL` is now 6, so deploy client and server together. No game code or tuning value was changed in integration.

Added in integration: `e2e/flightMatch.spec.ts`, a `demo` scene in `phase-3b5/film.mjs`, recordings in `phase-3b5/integrated/`, and the flight controls in the README.

### Tests

| Check | State |
| --- | --- |
| Type check and production build | Pass |
| Focused unit tests, 18 files, 371 tests | Pass |
| Focused network tests, 5 files, 67 tests, up to 200 ms | Pass |
| Browser: `airView`, `flightView`, `jumpOnline`, 13 tests, up to 150 ms with jitter | Pass |
| Browser: airborne KO on both maps, at 0 and 150 ms | Pass: paid 30 once, only the scorer is told |
| Browser: four flying at once, one shooting, one losing the line in the air, a fifth joining | Pass: same state on every page, no landing paid twice |
| A real Build 04 page against this server | Refused, and told to refresh |
| Six bodies with six trails, in flight, rolling and landed | Looked at: nothing detached, exhaust against the thrust |
| Flight sounds after landing, reset, knockout, respawn and pause | Silent |
| Frame rate | 60 FPS in practice with each body, and about 60 on each of four pages flying at once, on this laptop |

Not run: the full suites, by instruction. Not judged by a person: feel and sound. Not tested on a real network.

### Balance, measured but not changed (since addressed in Build 05.5)

Simulated with simple scripted pilots on open ground, so these show direction rather than exact numbers.

- **Stunt farming pays.** Hopping with a barrel roll nonstop earns about 12 fuel a second at full driving speed. Ordinary recovery is 5. If this spoils play, lower `ADRENALINE.stunt` or pay less for repeats.
- **Flying beats driving.** Fly, roll, land and repeat averaged 32 m/s, against 24 for boosting on the ground, and was in the air 79% of the time. The roll rewards pay most of the fuel.
- **Few weapons reach a flying kart.** From the ground, rocket, machine gun and flamethrower hit karts up to about 1 m, and the grenade up to about 2.5 m. That script was above 1.7 m for about half the time.
- **Perfect dodge is narrow at every range.** It pays for about 5 ticks (0.08 s), 10 to 14 ticks before impact, from 15 to 60 m. Closer than 15 m it is all but impossible. Delay does not shrink it, because the page runs ahead of the server, but it shortens the warning: a rocket from 30 m is seen about 34 ticks ahead at 0 ms, 27 at 100 ms and 21 at 200 ms. Expect it to be mostly luck. `DODGE.window` makes it wider.

### Invisible walls (since fixed in Build 05.5, apart from the outer walls)

- **Depot 07**: the eight double containers stop a kart up to the 7.1 m ceiling, 1.9 m above their visible top. This is the one players will notice. Suggested: make their roofs `land`.
- **Bellshot Bay**: the lighthouse, palm fort, fish market and dry dock do the same for 2.7 m above their 7.7 m collision height. Their models may be taller in places.
- The outer walls hold at every height on both maps. That has to stay, and may deserve a visible effect.

### Known

- Dedicated recordings are missing for: air rocket lighting, sustained air thrust, air roll, thrust used up, stunt landed, perfect landing, perfect dodge and airborne KO. Existing sounds stand in.
- Build 06 needs a second control byte for F, and so another `PROTOCOL`.

## Phase 3B · Build 04 · Jump, double jump and flips (2026-12-25)

Both agents' uncommitted work, combined on `117989f`. No file was changed by both. The wiring patch, `connect.patch`, applied cleanly and **is already in**. It, the preview page and the pictures are not committed. Details are in the [rules](phase-3b4/RULES-HANDOFF.md) and [presentation](phase-3b4/HANDOFF.md) handoffs. `PROTOCOL` is now 5, so deploy client and server together. The approved jump, flip and surface values are unchanged.

### Changed in integration

- **W no longer turns a double jump into a front flip.** W aims a flip only for 0.2 s (`FLIP.forwardWindow`) after a fresh press made in the air, held or tapped. A, S and D count while held, and win over a W that has been down longer. This replaces "W is a direction" in the rules handoff. It is counted in ticks in `KartState.lean`, one more byte per kart in each snapshot. A press of W that reaches the server late still counts.
- **The camera ducks under the low ribs** at both ends of the ship's underpass. Before, it sat inside a rib for up to all of a pass and jumped by up to 6.6 m. Only those ribs trigger it.
- **Help.** One row covers flips. The practice card and the online card reached the panels above them in short windows, so both are more compact up to 770 px of height.
- **`jump`, `flip` and `land` events are not wired to effects or sound on purpose.** Those come from kart state, so using the events too would play them twice.
- New: `e2e/jumpOnline.spec.ts`, camera and W tests. The random driver test now starts some karts above roofs and the deck, because its old seed only reached them by luck.

### Tests

| Check | State |
| --- | --- |
| Type check and production build | Pass |
| Focused unit tests: rules, combat, camera, air view | Pass |
| Focused network tests, 9 files, 106 tests, up to 200 ms | Pass |
| Browser, two clients, both maps, and Depot 07 at 150 ms with jitter | Pass: each move seen once, at its height, the right way round. Knockout in the air, line lost in the air and a late guest also pass |
| Browser, practice: every move with real keys, sounds once, help and HUD overlap | Pass |
| A real Build 03 page against this server | Refused, and told to refresh |
| Six bodies with six drivers, hats and wheel sets | Looked at in all four flips and on landing: nothing detached |

Not run: the full unit, network and browser suites, `tests/net/ramLines.test.ts` (known to fail now and then on `117989f` too), and performance. Weapons at different heights were checked by simulation tests, not by hand in a browser. Not judged by a person: feel and sound.

### Known

- **Q took the last free bit of the control byte.** The ground slam (F) in Build 06 needs a second byte, and so another `PROTOCOL`. Not started.
- **No dedicated recordings yet**: take-off, double jump, front flip, backflip, barrel roll, light and heavy landing, hover landing, belt landing, and wind in the air. Existing sounds stand in. The keys are in `client/audio/airSounds.ts`.
- With the kart's back against the end wall under the ribs, the camera is right behind the driver's head.
- If W arrives more than a few ticks late, right at the edge of the 0.2 s, the server can choose the other move. The page then follows the server.

## Phase 3B · Build 03 · Ramming, adrenaline and overboost (2026-12-25)

Both agents' uncommitted work, combined on `ab305ab`. No file was changed by both, and the wiring patch applied cleanly. Details are in the [rules](phase-3b3/RULES-HANDOFF.md) and [presentation](phase-3b3/HANDOFF.md) handoffs. `PROTOCOL` is now 4, so deploy client and server together. Ramming does no damage. No tuning value was changed in integration.

- **Added in integration.** `tests/combat/boostTogether.test.ts` (the boosts in combination), `tests/net/ramLines.test.ts` (head-on rams at 50, 100 and 200 ms, late join and return while overheated, both maps). The Build 01 dry tank spec in `e2e/boost.spec.ts` now expects overboost and lockout before "Let go of E".

### Tests

| Check | State |
| --- | --- |
| Type check, production build, and a build from only the files Docker receives | Pass |
| 1,296 unit and 104 network tests | Pass |
| Browser suite, 178 tests, headless Chrome, one worker, production build | All pass on the final specs, but not in one run. 4 new ram and heat tests, then 166 of 167, then the timing specs alone. The failure was the outdated dry tank spec, updated and then passed 3 of 3 |
| Latency | 50 to 200 ms: no corrections or resyncs. 100 ms with jitter and 2% resends: 2 corrections, no resyncs |

### Performance

One browser and seven simulated players on Depot 07, uncapped, on this Mac. Two runs per build in mirrored order, shown as a range.

| | Build 01 | Build 02 | Build 03 |
| --- | --- | --- | --- |
| Eight boosting: FPS / p95 frame, ms | 497-509 / 3.0-3.1 | 516-533 / 2.9-3.1 | 511-520 / 2.9-3.1 |
| Repeated head-on crashes: FPS / p95 frame, ms | 425-430 / 3.7-3.8 | 411-421 / 3.6 | 390-406 / 3.8-4.0 |
| Median draw calls, boosting / crashes | 161-183 / 346-349 | 180-188 / 365-368 | 197-230 / 360-365 |
| Page memory after crashes, MB | 23-27 | 19-28 | 29-39 |
| Server tick, median / p99, ms | 0.07-0.09 / 0.27-0.41 | 0.08-0.09 / 0.26-0.32 | 0.08-0.10 / 0.36-0.41 |
| Download per player, KB/s | 21.7-22.0 | 22.8-22.9 | 24.8-25.8 |

Memory is one reading without a forced clean-up, so it is noisy. Audio cost was not measured apart from the rest.

### Housekeeping after integration

- The controls cards (practice, lobby, countdown) and the README now explain overboost and ramming. The practice card is tighter in windows up to 770 px high, so it stays clear of the practice panel. The HUD overlap test now covers that panel too.
- Overboost, backfire and steam were checked on all six bodies in live practice on Depot 07, from the chase camera and close up. Each comes from that body's own pipes, with no console problems. Pictures: `phase-3b3/implemented/live-bodies-*.jpg`.
- Only the affected browser tests and the production build were run again, not the full suite. No tuning value was changed.

### Boost economy, simulated

Scripted drivers, not people. Six 3-minute matches per map with mixed styles, and six with eight "skilled" drivers, who hunt pads, drift and let go before full heat.

| | Depot 07 | Bellshot Bay |
| --- | --- | --- |
| Time boosting: casual / always holding E / skilled | 13 / 38 / 39% | 17 / 31 / 52% |
| Average fuel: casual / always holding E / skilled | 77 / 39 / 33 | 64 / 52 / 29 |
| Overboosts and overheats a minute, always holding E | 5.1 and 1.5 | 3.9 and 1.4 |
| Longest unbroken boost: always holding E / skilled | 12.6 / 4.8 s | 16.3 / 7.9 s |
| Fuel a minute, eight skilled: pads / rewards / recovery | 239 / 42 / 28 | 318 / 33 / 21 |
| Reward fuel a minute: top two / bottom two | 69 / 19 | 56 / 15 |
| Time boosting: top two / bottom two | 37.7 / 36.5% | 45.1 / 42.7% |

- Nobody boosted almost all the time. Pads, not rewards, are most of the fuel. A pad taken in overboost puts off overheating, which made the longest boosts.
- Leaders earn 3 to 4 times the reward fuel, but boost only 1 to 2 points more of the time.
- Drifting, over grids of turns entered at 22 m/s with an empty tank, with the best of a few timings for each way: faster in only 2 to 9% of 60 and 90 degree turns, and typically 0.03 to 0.05 s slower. At 180 degrees it was faster in 80 to 96%, by a median of 0.27 s. At 135 degrees the maps differ. It also fits many tight turns that plain steering does not. Speed carried past the finish line was not counted.

Not verified: feel and sound to a person, real home networks, integrated graphics, Safari, Firefox and phones. The ram and heat sounds are existing recordings at another pitch.

## Phase 3B · Build 02 · Drift boost and pads (2026-12-25)

Both agents' uncommitted work, combined on `130c2d0`. No file was changed by both. Details are in the [rules](phase-3b2/RULES-HANDOFF.md) and [presentation](phase-3b2/HANDOFF.md) handoffs. `PROTOCOL` is now 3, so deploy client and server together.

- **Added in integration.** Control help for drifting in practice, the lobby and the match card. Blue charge now plays `ui_select`, because its old sound was too close to the shield. New `e2e/driftOnline.spec.ts`.
- **Railway.** The Build 01 deploy of `main` failed, because `tests/boostView.test.ts` imported a file from `phase-3b1/`, which Docker never receives. That fix is included, and the Build 02 fixture moved to `tests/driftFixture.ts` for the same reason. A build from only the files Docker receives passes. Nothing is deployed.
- **`driftBoost` is not wired to effects or sound on purpose.** The release is read from the kart's state, so using the event too would play it twice.
- **Drift chaining, simulated.** A planning bot on the real rules, one run of 3 minutes per map and style, alone on the map. Drifts alone boosted 35 to 41% of the time but averaged 17 to 19 m/s, against 22 m/s with no boost at all. The most boost seen was 61%, with drifts, E and pad hunting on Bellshot Bay. No balance values were changed.

### Tests

Strategy, by owner decision: test Build 02 and what it touches now, reuse results that still apply, and leave comprehensive regression testing until Build 03 is complete.

| Check | State |
| --- | --- |
| Type check and production build | Pass |
| 1,205 unit and 84 network tests | Pass on the final code |
| Browser suite, 165 tests, one pass | **164 passed, 1 failed**, 19.1 minutes. Headless Chrome on macOS, one worker, production build. The failure is the next row |
| Latency, from that pass | 50, 100, 150 and 200 ms: no corrections or resyncs. 100 ms with jitter and 2% resends: 2 corrections, no resyncs |
| Eight players, from that pass | 60 fps with one browser and seven simulated players, and with eight browsers. Weaving and firing, not drifting |
| `flair.spec.ts`, repeated trips between Garage and practice | Failed in that pass, now passes. **Not a leak**: a shared surface for paint strokes is built when first needed, and the test counted it if that came late. It appears once and the count then holds to 36 trips. Build 01 does the same over 18. The test now allows a few late shapes but still fails on one per trip |
| `driftOnline.spec.ts`, 9 new tests | All pass. The first run had 5 failures, all mistakes in the new tests, which were fixed and rerun. The four that passed were not rerun |
| Rival drifts and contested pads, both maps at 0, 100 and 200 ms | Each tier and release seen and heard once by driver and rival. One winner per pad, with the same tanks and return time on both screens |
| Late join, dropped line and refresh mid-drift, on Bellshot Bay | Pads and fuel right, no charge kept, nothing old heard |
| Eight karts drifting and fighting, one browser and seven simulated, both maps | Releases heard match releases paid: 10 of 10 and 21 of 21. No resyncs |
| A real Build 01 page against this server | Create and Join both say to refresh the page |

### Deferred to Build 03 (since done, see the Build 03 section)

- Performance comparison of Build 01 and Build 02: FPS, frame times, particle cost, memory, draw calls, network traffic and server time. **None of these has been compared.** The figures in the presentation handoff come from its fixture, not a match.
- A second full run of the browser suite, and repeats of the load tests. The single pass started before the Railway fix, which changed only tests and `phase-3b1/` files.
- Comprehensive regression testing of features Build 02 does not touch.

Known: in a close race for a pad, the loser can see and hear a pickup for a moment before the server names the winner. Their fuel is then put right.

Pictures: [driver](phase-3b2/implemented/integration/bay-driver.jpg) · [rival](phase-3b2/implemented/integration/bay-rival.jpg) · [spent pad](phase-3b2/implemented/integration/depot-pad-spent.jpg) · [eight karts](phase-3b2/implemented/integration/bay-eight.jpg) · [practice help](phase-3b2/implemented/integration/help-practice.jpg) · [lobby help](phase-3b2/implemented/integration/help-lobby.jpg)

Not verified, and not covered by the deferred tests: how drifting and the borrowed sounds feel to a person, real home networks, integrated graphics, Safari, Firefox and phones.

Recordings still wanted: three rising charge chimes, a charge crackle loop, a release whoosh, small and large pad pickups, and a pad power-up.

## Phase 3B · Build 01 · Manual rocket boost (2026-12-25)

Both agents' work, combined on `main` at `a02be72`. The presentation notes and tuning are in the [handoff](phase-3b1/HANDOFF.md).

- **Rules.** `stepBoost` in `src/shared/boost.ts`, tuned by `BOOST` in `tuning.ts`: 100 fuel, 25 a second, 33 m/s, 90% steering. Fuel returns at 5 a second after 2 s without boosting, while moving on the ground. An empty tank, a knockout or a reset needs a fresh press. No boost in reverse, in the air, in the countdown or while knocked out.
- **Online.** Boost is bit 6 of the control byte, so one bit is left. `PROTOCOL` is now 2, and older pages are asked to refresh or told the server is not answering. Deploy client and server together.
- **Fixed in integration.** One late packet could chop a rival's trail and sound into two or three bursts, because the guess past 0.4 s lets go of their keys. `Predictor.firing` now shows the server's last word for rivals. Movement prediction is unchanged.
- **Added in integration.** `tests/combat/boost.test.ts` (all eight weapons mid-boost, head-on crashes), a late snapshot test in `tests/net/boost.test.ts`, and `e2e/boostPlay.spec.ts` (six bodies, six trails and where they sound from, crashes online on both maps, eight karts boosting).

Verified on the combined code: type check, build, 1,174 unit and network tests, and all 158 browser tests in headless Chrome. Without E, 240,000 random driving ticks matched `main` exactly on both maps. With eight karts boosting it held 60 fps. Uncapped, the 95th percentile frame went from about 2.6 to 2.9 ms on this Mac.

Not verified: how it sounds and feels to a person, real home networks, integrated graphics, Safari, Firefox and phones. The start of a boost and an empty tank have no sound of their own.

Pictures: [six trails, seen by a friend](phase-3b1/implemented/integration/six-trails.jpg) · [driver](phase-3b1/implemented/integration/online-driver.jpg) · [rival](phase-3b1/implemented/integration/online-rival.jpg)

## Phase 3A · Friends' night (2026-12-25)

Merged in PR #9. The older "Phase 3A: online multiplayer" notes below describe the first online build.

- **Reconnecting** gives back the same kart: place, health, weapon, ammo, score and look. Before, anyone away for more than 3 seconds came back with full health and protection. Shield, cooldown and protection timers run on with the match. A burn waits, so leaving cannot put it out.
- **Final standings** keep one row for everyone who played, with "Left" beside those who are gone. Rows can outnumber the eight seats, and two can share a slot, so tell them apart by `id`.
- Someone who never drove after the countdown is not listed. A score is frozen when its player leaves, so a later hit earns nothing. Leaving and joining again by the invite makes a new player.
- **Controls** show in the lobby, in the countdown and to late arrivals. The match menu brings them back. Escape closes the Create and Join forms while typing.
- **Pull request checks** in `.github/workflows/checks.yml` run the type check, build, and unit and network tests. The browser suite is still run by hand.

Verified on the combined code: type check, build, 1,111 unit and network tests, and 142 browser tests in Chrome with one worker. Not verified: real home networks, Safari and Firefox.

Known issue: if a player who left ties for first with whoever took their seat, the winners' scene can draw only one of the two karts. The table is right.

## Phase 2C.6 · Saved looks (2026-12-24)

Equipped looks are saved in the browser and restored everywhere. Details, pictures, recordings and limits are in the [handoff](phase-2c6/HANDOFF.md).

- `src/client/loadout.ts` stores versioned IDs. Unknown ones reset only their own slot.
- The Garage has **Equip**, Preview and Equipped marks, "Look saved" and **Reset to default**. **Try in practice** still equips, and now saves too.
- Online looks were already shared by the room. Fixed: a look equipped while disconnected was lost, an unknown ID could break the lobby, and a late joiner's victory track was not fetched early.
- **Still pending: victory in practice** (no win).
- Notes below that say choices are lost on reload are out of date.

## Phase 2C.5 · Animated cosmetics · Task B (2026-12-24)

Six trails, six knockout effects and six victory animations can be chosen in the Garage. Details, pictures and limits are in the [Task B handoff](phase-2c5/TASK-B-HANDOFF.md). The assets are described in the [A1](phase-2c5/TASK-A1-HANDOFF.md) and [A2](phase-2c5/TASK-A2-HANDOFF.md) handoffs.

- Knockout effects play in practice and online. Victory animations play once per online match, on the results screen.
- **Pending: victory in practice**, which has no win.
- Choices are part of the existing look, so the online code did not change. They last until the page is reloaded.

Verified in headless Chrome: type checks, the production build, all Vitest tests, and the Playwright suite, whose last two failures were timing mistakes in tests and pass after fixing. 60 fps held with six karts boosting and knocked out together. Not verified: how the sounds sound to a person, photosensitivity, phones, Safari and Firefox.

## Phase 3A: online multiplayer (2026-12-24)

- The game opens on a menu. Practice, unchanged, is one click away or at `/?practice`. The browser tests use that address.
- `npm run dev` runs the game and the multiplayer server together. `npm start` is now the real server instead of Vite's preview.
- `stepWorld` is shared by practice, the server and the browser's prediction. Practice results are unchanged.
- Decision: test commands (give a weapon, play alone) work online only on a development server, or with `KART_DEV_TOOLS=1`. Practice keeps all its tools in every build.

## Game audio (2026-12-24)

The owner playtested the new sounds and approved pushing `feature/kart-audio-v3` for review. The game pack contains 85 licensed recordings and designed effects (3.43 MB). See `ASSETS.md` for sources, substitutes, licence and rebuild instructions. Voice lines and victory clips are unchanged. No music was added.

- **Engines.** Apex uses a Porsche 911 ST, Viper a McLaren 570S, Ruckus an Arctic Cat SVX 450, Phantom a Kia Niro electric drive, Checkout a Piaggio Ape with cart rattle and Bunker an M5 tracked tractor. `engines.ts` blends adjacent takes with speed and throttle. Gear changes affect only sound.
- **Driving and combat.** Drift moves from tyre scrub to directional squeal. Crashes and bullet strikes distinguish masonry, steel and wood. Gunfire cycles through four takes. The bat swing follows the strike, the horn fades with its wave and the flamethrower plays its ignition once per press.
- **Feedback.** Pickups are quieter. The grenade uses a grenade launcher impact. A latch release and one of two metal landings follow the mine drop. A single heartbeat plays on entering low health at 30 HP or below. Pausing and reconnecting do not repeat it.
- **Playback.** Practice and multiplayer share `gameAudio.ts`. Set gains in `gameSounds.ts` and edit cuts in `tools/audio/sources.json`. The builder writes the MP3s and `recordings.json`. The F8 panel can preview individual cues and mixes.

The merge with `main` at `15d9772` keeps Bellshot Bay's bell, the cosmetic effects and victory playback. Bullet and kart impacts distinguish the wooden deck and rails from cover below.

On Node 22 the type check, production build and 1,080 unit and network tests passed. Chrome ran with one worker against the production build with `KART_DEV_TOOLS=1`. The 12 audio, 11 multiplayer and four targeted cosmetics and map checks passed, including two reruns of the reconnect test after it was changed to wait for respawn. Safari, Firefox and phones remain unverified.

## Phase 2C.4 · Headgear, wheels and paint · Task B (2026-12-24)

All 18 cosmetics can be chosen in the Garage's **Style** tab and worn in solo practice. Details and limits are in the [Task B handoff](phase-2c4/TASK-B-HANDOFF.md).

- `KartView.dress({ headgear, wheels, paint, primary, secondary })` holds the look. Slots are independent, survive driver and body swaps, and an unknown ID clears only its own slot. The simulation knows nothing about them.
- Two additions beyond the brief, requested by the user: **primary and secondary colours** for every paint including Original, and **moving paint**. Both live in `cosmetics/coat.ts`. Picking a finish starts it in its own colours, and Original clears colours too.
- Hats rattle and paint flares after a knock. Paint moves faster with speed. All of it holds still with reduced motion.
- Knockout debris keeps the styled wheels, pads and finish.
- Tile pictures are cached renders of the current driver or kart, taken by a second, hidden kart. The Garage camera now leaves room for hats. Reload still restores the defaults and Save look stays disabled.

[Six reference builds](phase-2c4/implemented/task-b/builds.png) · [Style tab](phase-2c4/implemented/task-b/style-headgear.png) · [Colours](phase-2c4/implemented/task-b/style-colours.png) · [Narrow screen](phase-2c4/implemented/task-b/style-paint-narrow.png) · [Weapons, shield, drift, knockout](phase-2c4/implemented/task-b/effects.png)

Verified on `main` in headless Chrome on Apple M5: both type checks, the production build, 402 Vitest tests and 78 Playwright tests. All 90 rows of `QA.csv` were applied by a test and reviewed as pictures, front and rear. Six dressed builds matched plain Apex tick for tick over 150 ticks. Uncapped at 1080p, dressing a kart added about 0.1 to 0.25 ms to a mean frame of about 2 ms. Geometry, texture, shader and heap totals stayed flat over 4,200 rounds of switching. Not verified: owner review, real phones, integrated graphics, assistive technology, Safari and Firefox.

Browser tests can run as separate groups at once, but only at normal frame pacing. Several uncapped runs together overload the GPU and time out.

## Phase 2C.3 · Kart bodies · Task B (2026-12-24)

- The Kart tab uses the body catalogue in order. The Garage renders each empty kart and each driver once with the game's renderer. All six bodies and twelve drivers share one camera fit. Selecting either part preserves the other choice, orbit and panel scroll.
- In `src/client/garage/`, `picked` and `equipped` now each hold a driver and body. **Try in practice** on either tab applies the pair to the player's existing `KartView` through `main.ts` and `combat/combatView.ts`. Back and Escape discard preview changes. Reset and respawn keep the pair. Reload restores Rookie in Apex. Save look stays disabled.
- `combat/fighterView.ts` makes room for Checkout's rear rail by shortening overlapping mounted models from the back. Muzzle positions and weapon rules stay fixed. `combat/wreck.ts` reuses body-specific running gear and matching panel colours for knockouts, with separate cyan pads for Phantom. Debris panels are simplified. No changes to driving, hitboxes, targeting, camera, pickups, audio or dummy selections.
- Future cosmetics still have the same body shell, base, wheel pivots, factory colours and head mounts described in the [2C.4 handoff](phase-2c4/TASK-A-HANDOFF.md). The Garage fit covers stock drivers and bodies. Taller headgear will need its own fit check during that integration.

Reviewed all 72 combinations in the live [Garage](phase-2c3/implemented/task-b/garage-pairs.png) and [practice chase view](phase-2c3/implemented/task-b/practice-pairs.png). Hands stayed at the steering wheel and helmets cleared the bodies in these poses. The Apex hoop and Ruckus cage obscure part of the driver's head from behind. The existing mine and shield models still sit close to wide heads such as Frog and Astronaut.

[Kart tab](phase-2c3/implemented/task-b/garage-checkout.png) · [Driver tab](phase-2c3/implemented/task-b/garage-driver.png) · [Narrow screen](phase-2c3/implemented/task-b/garage-narrow.png) · [Bunker in practice](phase-2c3/implemented/task-b/practice-bunker.png) · [Drift and fire](phase-2c3/implemented/task-b/practice-drift.png) · [Phantom shield](phase-2c3/implemented/task-b/practice-shield.png)

[Weapons, shields and damage on all six bodies](phase-2c3/implemented/task-b/effects.png) · [Phantom knockout](phase-2c3/implemented/task-b/practice-ko.png) · [Default Garage](phase-2c3/implemented/task-b/garage-apex.png) · [Default practice](phase-2c3/implemented/task-b/practice-apex.png)

Verification on `main` in headless Chrome

- Both TypeScript projects, the Vite production build and all 390 Vitest tests passed. All 66 Playwright tests passed against the build with `KART_URL=http://127.0.0.1:4198 KART_UNCAPPED=1 npm run test:e2e -- --workers=1`. Earlier overlapping runs hit timeouts and audio failures. The clean runs used the original timeouts. No lint script is defined.
- The new browser tests apply every pair through the Garage and exercise reset, crate pickup and firing on each body. A 180-tick replay including a wall strike, handbrake slide and reverse matched Apex at every sample for kart state, contact, ammo and health. The lap and weave took 884 and 857 ticks. The playtest went from Capybara in Checkout to Goldfish in Bunker and back to Apex. Dummies stayed in Apex.
- All 72 pairs cleared the panel at 24 angles on both 1440 × 810 and 390 × 844. A separate rapid-switch run started before any portraits were ready. Visits 2, 7 and 12 ended with the same Phantom and Capybara, one canvas, 18 portraits, 164 JS event listeners, 160 renderer geometries and 26 textures. No browser console errors appeared. Sustained frame rate remains unmeasured.
- Owner review, real mobile hardware, assistive technology, Firefox and Safari remain unverified.

## Phase 2C.3 · Kart bodies · Task A (2026-12-24)

`src/client/bodies/` contains the original Apex and five new cosmetic models. `KartView.setBody(id)` swaps the shell and running gear while preserving the driver and weapon mount. The simulation, controls and camera are unchanged.

All 72 combinations passed isolated pose, flash and release tests and were rendered and reviewed from the front and rear. [Front sheet](phase-2c3/implemented/all-front.png) · [Chase sheet](phase-2c3/implemented/all-rear.png). Both TypeScript checks and the production build passed, along with 218 Vitest tests and 63 existing Playwright tests run serially in Chrome.

## Phase 2C.2: drivers (2026-12-24)

Models are described in `phase-2c2/TASK-A-HANDOFF.md`. Screenshots of the running game are in `phase-2c2/implemented/task-b/`.

- `KartView.setDriver(id)` swaps the seated driver on any kart. The damage flash, knockout, spawn blink and garage portraits all follow it. Only the player's kart uses it so far. The simulation knows nothing about drivers.
- The garage keeps two choices in memory: `picked` (on the preview) and `equipped` (in practice). **Try in practice** copies one to the other and resumes the same run. Leaving any other way drops the pick. Nothing is stored, so a reload brings back Rookie.
- Tile pictures are taken from the real models, one per frame on the first visit, and kept as images. The preview camera allows for the tallest driver, so it never moves between picks. This makes the kart slightly smaller than in 2C.1.
- `drivers/gestures.ts` holds the idle moves, garage only and off with reduced motion. Each model may have one loose piece (`Model.part`) such as an ear, tail or eyes. In play drivers use the still pose.
- Changes to Task A's shapes: Shark's jaw is blue from behind and Skull Rider's lower crest is wider, both to match the rear reference.

Known: the landmine and shield models on the kart touch the widest heads (Frog, Astronaut), as the landmine already did with Rookie. From straight behind, the beacon covers the middle of every head.

## Phase 2C.1: garage (2026-12-24)

Press **Escape**, then **Garage**. Shows the real kart and driver (Apex and Rookie) in Depot 07, with six tabs. Only the current look exists: other bodies and options say Soon, and Save look is disabled.

- `src/client/garage/`: `stage.ts` preview kart, ring, camera and tile pictures (all framing numbers are in `VIEW`); `garage.ts` entering, leaving, input and tabs; `markup.ts`; `garage.css`; `bodies/` icons.
- Uses the game's renderer, scene and frame loop. The pause menu stays open underneath, so practice stays paused. `body.in-garage` only covers the game's panels, so their state survives.
- While open, the garage takes every key before the game sees it.
- The preview hides karts, crates, effects, the low barriers and the large centre crossing (`ArenaView.centre`), and paints a smaller ring at the same spot. The map is unchanged.
- The camera fits the kart's widest outline into `.g-frame`, so CSS alone decides where it sits.

Verified in headless Chrome on Apple M5: 98 simulation tests and 53 browser tests, 12 of them for the garage. Uncapped at 1440 x 810: 1.5 ms mean frame in the garage on visits 1 and 10, with the same geometry and texture counts. Not verified: a real phone, Safari, Firefox, a screen reader.

## Phase 2C.1: audio (2026-12-24)

**Escape** has volume and mute for master, meme voices and weapon effects, plus a streamer mode that drops explicit lines and their captions. **F8** opens the audio test panel: all 14 recordings, the five effects, per-file levels, mixed and simultaneous tests, sound direction and Stop all. Choices are saved in the browser.

- `src/client/audio/`: `catalog.ts` reads `Kart_Meme_VO/audio/cues.json` and holds per-file gains; `mix.ts` distance, direction and who may speak; `manager.ts` playback; `combatAudio.ts` joins it to the game; `settings.ts`, `settingsPanel.ts`, `testPanel.ts`. `combat/cues.ts` turns combat events into cues. The simulation only gained `Fighter.uses`, a pickup counter.
- **New item:** give its weapon the `power` number from `cues.json`, and its line loads and plays on first use. Add its effect files to `cues.json` and `public/audio/`, then send their keys from `cues.ts`.
- One line at a time. Yours cuts in over anyone's. Other karts' lines are dropped, never queued, while someone speaks. They fade out by 25 m, effects by 45 m.
- Flames drop 4 dB under a line and return over 120 ms. One-shot effects are not lowered. Recordings play unedited, at their own speed.
- Only files for items in the game load at start. F8 loads the rest.
- Levels started from the brief: voice 0.85, swing 0.5, hit 0.9, horn 0.32, flame 0.35, ignite 0.5. Master starts at 80%.

Verified in headless Chrome on Apple M5: 98 simulation and audio tests, 41 browser tests. The browser tests decode the real files and measure output level. They cover one line per pickup, flame stopping on release, empty tank, knockout, reset, menu, blur and hidden tab, saved settings, a missing file, and no leftover sounds after 18 uses. A pile-up of four karts stayed below clipping.

Not verified: how it sounds to a person, real tab switching (tests send the browser events), Safari and Firefox, and other players' voices in a real match. Dummies never use special items, so test those with F8.

## Batch 2B.1: special weapons (2026-12-24)

Keys: **7** Gully Cricket, **8** Jaldi Wahan Se Hato, **5** MKB Aag. **P** folds the practice panel. The shared link has all of it, and all three are in crates.

| Try | Keys | Expect |
| --- | --- | --- |
| Return a rocket | 7, L, T, then Space | Swing when the rocket is about 8 m away for SIXER!. V repeats the rocket. |
| Return a grenade | 7, L, G, then Space | Goes back the way the kart points, same fuse |
| Horn against shots | 8, L, T or G, then Space | Shot turns round and is credited to you |
| Horn and cover | 8, J, Space | Open dummy and mine move, the one behind the barrier does not |
| Fire trail | 5, K, tap Space as the first kart passes | The second kart catches fire from the trail |
| Shields | 5, K, C, then Space | No damage and no burn while shielded |
| Usual practice | O | Dummies return to their normal places |

Code:

- `src/shared/combat/`: `weapons/bat.ts`, `weapons/horn.ts`, `weapons/flamethrower.ts`; `fire.ts` (ignition, burning floor, lingering damage); `deflect.ts` (ownership change); `practice.ts` (ordered dummy shots and drills). Numbers are in `config.ts` under `BAT`, `HORN` and `FLAMETHROWER`.
- `src/client/combat/`: `sector.ts` (swing arc, reach marking, pressure ring), `blaze.ts`, `cues.ts` (sound triggers), `practiceTools.ts`.
- The bat and horn have the same crate odds as every other weapon. This replaces the hold-back in `PHASE_2B.md`, by the user's decision.
- Dummies shoot through the same controls and launch code as a player.

Choices worth reviewing:

- Bat reach is 3 m over about 137 degrees. The perfect window counts from the press to when the shot reaches the bat, so late swings still return it at normal speed. The HUD says whether a swing was early or late.
- A grenade lying still has no speed to return, so the bat sends it off at 12 m/s or more, with a slight loft.
- A deflected rocket starts its 3 s flight again and gets the usual 0.06 s of launch safety. Your own returned shot can still splash you off a nearby wall.
- The horn also turns your own shots, and pushes up to 13 m/s per mine. A pushed mine stays live while it slides.
- MKB Aag widens from 17 to 30 degrees either side over 1.5 s. Recoil is at most 3 m/s², so it slows acceleration but never moves a parked kart.
- Fire trails cannot light the kart that left them or the flamethrower's user. Raising a shield does not put out a burn, but no damage lands while it is up.
- During a drill, R and respawning return you to the drill's start.

Sound was added in Phase 2C.1, above.

Verified on Apple M5, macOS, headless Chrome: 89 simulation tests and 32 browser tests pass with no console errors. Mixed fights end identically at 30, 60 and 144 FPS. Scripted lap and weave still take 884 and 857 ticks. At 1080p, 15 s of continuous use held 60 FPS (99th percentile and worst frame both 16.8 ms).

Not verified: feel, timing and balance by a person, other browsers, integrated graphics.

## Milestone 2A: combat (2026-12-24)

- `src/shared/combat/`: pure simulation. `config.ts` holds every balance number; `world.ts` is the tick (`stepWorld(world, inputs)`), crates and respawns; `weapons/` has one file per weapon plus the registry; `projectiles.ts`, `sweep.ts`, `damage.ts`, `contacts.ts` (kart bumping) and `practice.ts` (dummies).
- `src/client/combat/`: `combatView.ts` turns world events into visuals; `fx.ts` pooled effects; `fighterView.ts`, `wreck.ts`, `crates.ts`, `models.ts`, `shake.ts`, `hud.ts`, `icons.ts`. `main.ts` only wires them.
- To add a weapon: numbers in `config.ts`, a file in `weapons/`, a line in `weapons/index.ts`, a model and an icon.
- For Milestone 3: inputs are controls only, crate rolls are seeded, damage settles together at the end of a tick, and all state except `arena` is plain data. Tests resume a fight identically from a JSON copy. There is no networking yet.
- Unchanged: `kart.ts`, `tuning.ts`, `chaseCamera.ts`, solids and layout. `map.ts` gained 8 crate points and 7 more spawns. Scripted lap and weave tests take the same tick counts as before.

Choices worth reviewing:

- An armed kart leaves crates alone (from the brief). An active shield still fills the slot.
- Karts now bump each other. Shields and spawn protection stop damage, not shoves.
- Brief numbers used for rocket and grenade: 60 splash over 4 m, 100 within 2 m falling to zero at 6 m. Grenades drop beside a kart they hit and bounce off everything else.
- Your own rocket, grenade and mines can hurt you and score nothing. A mine ignores you until you drive clear.
- Spawn protection is 1.5 s and ends when you fire. Shots cannot leave over the perimeter wall.
- Camera shake only rotates the view, by about one degree at most, and is off with reduced motion.

Verified on Apple M5, macOS, headless Chrome, 1080p:

- 57 simulation tests and 23 browser tests pass, with no console errors. Fights are identical at 30, 60 and 144 FPS.
- Steady 60 FPS, 99th percentile 16.8 ms, during constant fighting. Uncapped: 660 FPS before combat, 598 driving with dummies, 592 fighting (99th percentile 3.0, 3.2 and 5.0 ms).
- JavaScript 184 kB gzipped, was 164 kB.

Not verified: weapon feel and balance by a person, other browsers, integrated graphics. The dummies never shoot, so being hit by an opponent was tested through development hooks and simulation only.

## Milestone 1.5 verification (2026-12-24)

Written while the original look still existed. The before and after screenshots are in Git history (commit 3c36a72, `graphics-comparison/`).

- No handling, camera, collision or map changes. The same scene, animated kart, effects and chase camera remain live across switches. `src/client/cel.ts` caches toon materials and outline hulls. Production uses the cel look only.
- Type check, build, 17 simulation tests, production driving smoke test and comparison viewer passed. Verified three paired 1920 × 1080 screenshots with the game paused and camera state unchanged.
- Apple M5, macOS, headless Chrome via Metal, one kart, 1080p at pixel ratio 1. Default Chrome limited both looks and a blank page to about 30 FPS. Eight of nine browser tests passed under that limit. The high-rate assertion failed.
- With Chrome's limiter and GPU vsync disabled, all nine browser tests passed. The capped and uncapped drives ended identically at tick 360. Repeated switching kept warmed geometry and texture counts stable.
- Separate six-second uncapped drives averaged 580 FPS original and 642 FPS cel-shaded, with 99th percentile frame intervals of 4.6 and 3.5 ms respectively. At spawn the renderer reported 46 vs 63 calls. These are local throughput measurements. Sustained 60 Hz presentation on other laptops remains unverified.
- JavaScript bundle about 163.5 kB gzipped, plus fonts. No external art assets added.

## Playtest fixes (2026-12-24)

- Kart stalled after reversing into a container: cancelling backward speed used the whole tick, so steering could hold it at zero for seconds. The rest of the tick now accelerates (`kart.ts`, `drive`).
- Camera entered containers: its closest spot is now inside the kart's own footprint, and smoothing can no longer carry it into a solid (`chaseCamera.ts`). Tuning: `minDistance` 1.3 to 0.65, `closeHeight` 5 to 4.6, `restoreRate` 2.6 to 3.5, new `hardClearance` and `closeLook`.
- `tests/recovery.test.ts` covers both across 306 reversing scenarios.

## Architecture

- `src/shared/`: simulation with no DOM or Three.js (enforced by `tsconfig.shared.json`). The Milestone 3 server should import it unchanged.
  - `tuning.ts` all handling and camera numbers; `kart.ts` movement and wall response; `collision.ts` circle/box and 3D sight-line tests; `map.ts` Depot 07; `fixedLoop.ts` 60 Hz stepping.
- `src/client/`: reads simulation state and never changes it.
  - `main.ts` wiring and frame loop; `chaseCamera.ts`; `input.ts`; `arenaView.ts` arena visuals from `map.ts`; `kartView.ts`; `effects.ts` smoke, sparks, skid marks; `ui.ts` hint, menu, debug readout.
- `tests/` Vitest simulation tests; `e2e/` Playwright tests in installed Chrome.

Conventions: forward is `(sin yaw, cos yaw)` in `(x, z)`; steer +1 is right, which lowers yaw; yaw is never wrapped, so interpolation is safe. Solids are point-symmetric about the centre. Box `height` already feeds the camera sight-line test and can serve bombs and cover in Milestone 2.

Test and practice tools, in every build: `window.kartDev` (state, place, script, info, combat, equip, hurt, pose), number keys 0 to 8, the practice panel, `?dummies=0` and `?fps=30`.

## Decisions

- The team link gets everything the local game has: practice panel, number keys, debug readout and every new item, including in crates. Never hold features back as development only (user, 2026-12-24). Online play in Milestone 3 will still need its own rule for these cheats.

- No server or WebSocket proxy yet: Milestone 1 does not need one. `npm run dev` should start both processes from Milestone 3.
- Space uses the equipped weapon. A quick tap between ticks still counts once.
- Escape pauses solo practice. Online play must keep running (Milestone 3).
- After blur or a menu, a held key must be pressed again. This prevents stuck keys.
- `npm start` is Vite's preview server until the real server exists.
- Remote playtests use a temporary Cloudflare tunnel to the production build (see README). This is not the Milestone 5 hosting.
- Git: `main` on the private GitHub repo `its-kaushik/bang-kart`. The lockfile is committed.

## Tuning against the brief

Kept: top speed 22, reverse 8, about 1.8 s to top speed, about 0.7 s to brake, camera 6 m back and 3.5 m up. Added: camera pulls back 0.9 m and widens 8 degrees at top speed; slide angle is limited so the kart cannot spin; glancing wall hits turn the nose along the wall.

## Milestone 1 baseline verified on 2026-12-24 (Apple M5, macOS, headless Chrome)

- 17 simulation tests and 8 browser tests pass; type check and production build pass.
- Scripted inputs end in an identical state at 30 and 60 rendered FPS.
- 1080p, pixel ratio 1: steady 60 FPS, 99th percentile 16.8 ms. About 580 FPS uncapped.
- JavaScript download about 161 kB gzipped, plus fonts.

## Not verified

- Feel. Automated checks cannot judge it.
- Real operating-system tab switching (tests send the browser events instead).
- Safari, Firefox, Windows, integrated graphics and high-density displays.

## Known issues

- Backed right up against a container, the camera looks steeply down until there is room again. It no longer enters the container.
- No sound. The brief does not ask for any in Milestone 1.
