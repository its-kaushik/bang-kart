# Phase 2C.5 · Task B handoff

All 18 animated cosmetics can be chosen in the Garage. Knockout effects play in practice and online, and victory animations play at the end of online matches. **Boost trails are not connected to driving, because the game has no boost.** They play in the Garage only. The owner has not yet reviewed the look or the sound.

Built on `feature/animated-cosmetics-integration`, from `origin/main` at `02f815a`.

## What works where

| | Garage preview | Solo practice | Online |
| --- | --- | --- | --- |
| Trails | Yes | **Pending: no boost in the game** | **Pending: no boost in the game** |
| Knockout effects | Yes | Yes | Yes, everyone sees the victim's choice |
| Victory animations | Yes | **Pending: practice has no win** | Yes, on the results screen |

## Garage

- **Trail**, **KO** and **Victory** each hold six tiles and a way back to None or Standard. Tile pictures are renders of the real effects on the chosen driver and kart.
- A check mark shows the choice being looked at. **Equipped** shows what the kart wears in play. **Try in practice**, or **Use this look** in a lobby, equips it.
- Picking a tile plays it at once. Opening one of these tabs plays the current choice. **Replay** starts again, and the speaker button silences previews only. Volume and mute settings always apply. With effects muted, the speaker button is disabled and says why.
- Trails: the kart stays in place while its wheels or tracks turn and road lines run past. The view swings between rear and side until the player turns the kart.
- Knockouts: the full sequence in the chosen look, then the kart returns with a respawn ring. The ordinary explosion behind RIP and Soul Departure is smaller here than in play, so that it does not fill the close view.
- Victories: the camera starts wide and moves in, then goes back to the normal Garage view.
- Changing the choice, tab or look, or leaving, ends the preview and its sound, and restores the kart.
- With reduced motion, the camera does not travel, trails hold the rear view and victories show their still pose.
- Choices last until the page is reloaded. Permanent saving was not part of this task.

## In play

- Equipped choices are three more fields of the existing look: `trail`, `elimination`, `victory`. The server checks them like the others, so no message or network code was added.
- A knockout effect replaces the ordinary wreck and blast, except for RIP and Soul Departure, which add to them. A kart has one effect at a time. A respawn, a reset or someone leaving ends it.
- Another player's effect shrinks to nothing within 5 m of your camera, so it cannot block your view. Your own keeps its size.
- Each effect uses its own sound in place of the ordinary knockout sound. Several of one kind at the same moment sound once, plus your own.
- At the end of an online match, each first-placed player's animation plays once. Tied winners take turns. A rematch, the lobby, the Garage or leaving ends it.

## Pending: connecting a boost

`CombatView.boost` in `src/client/combat/combatView.ts` answers how hard a kart is boosting, from 0 to 1. It returns 0 today. Set it for the practice view in `main.ts` and the online view in `net/online.ts` once karts can boost. The trail, its sound and its clean-up already follow it, and a test drives it with `kartDev.boost(1)`. Then remove the note on the Trail tab in `garage/markup.ts`.

If practice ever gains a win, `Lineup.show(entries, party)` plays the animation. `party` is any text that is new for each win.

## Files

| Path | Role |
| --- | --- |
| `src/client/garage/showcase.ts` | Previews: treadmill, sequences, preview sounds, clean-up |
| `src/client/garage/stage.ts` | Camera set-ups, turning, tile pictures |
| `src/client/garage/garage.ts`, `markup.ts`, `garage.css` | Tabs, Equipped mark, Replay, sound button |
| `src/client/audio/flairSounds.ts` | The 12 made sounds, the six tracks, one victory track at a time |
| `src/client/audio/manager.ts`, `gameAudio.ts`, `menuSounds.ts` | One-shots that can be stopped, knockout and trail sounds |
| `src/client/combat/combatView.ts`, `fighterView.ts`, `fx.ts` | Effects per kart, the boost hook, one shared shape for impact cards |
| `src/client/screens/lineup.ts` | Winners celebrate on the results screen |
| `src/client/flair/kit.ts`, `pool.ts` | Nearby effects shrink, and particles can move with their parent |
| `src/shared/net/looks.ts`, `src/client/kartView.ts` | The three new choices |
| `src/client/main.ts`, `src/client/net/online.ts` | Wiring and test commands |
| `e2e/flair.spec.ts`, `phase-2c5/shoot.mjs` | New browser tests, pictures and measurements |

## Checks

Run on this branch in headless Chrome on the development Mac.

- Type checks and the production build pass. Vitest: 1,051 tests pass.
- Playwright, 108 tests on one worker: 106 passed in the full run. The two failures were in the tests themselves. After the fixes, those two and the rest of their groups passed. One was new here and too strict about shapes that load late. The other, a multiplayer reconnect test, also failed 3 of 6 times on untouched `02f815a`, because it read a player's state before the update reached them.
- The new `e2e/flair.spec.ts` covers all 18 previews and replay, each of the 18 with all 12 drivers and all six karts in changing hats, wheels and paint, rapid tab changes, preview sound and mute, everyone knocked out at once, respawn times, repeated Garage and practice trips, and an online match with a winner and a rematch.
- Driving 90 ticks gave exactly the same position and speed with each trail on and off. Respawn time was the same with the two knockout effects tried.
- Nothing leaks: 60-step rushes through the three tabs leave shape and texture counts unchanged, and repeated knockouts level off at a fixed count.
- Frame rate, nine seconds each at 1280 x 720, capped at 60: plain driving 60 fps with 99% of frames under 19.2 ms; all six karts boosting (through the test hook) and knocked out together, 60 fps and 19.6 ms. Draw calls peaked at 282 against 256, with up to 445 particles.
- The Mac's sound output stalled after it slept, so the final browser runs used Chrome's silent audio output (`KART_NO_SPEAKERS=1`).

## Pictures

Take them again with `npm run dev`, then `node phase-2c5/shoot.mjs`.

- Garage: [Trail](implemented/task-b/garage-trail.jpg) · [KO](implemented/task-b/garage-ko.jpg) · [Victory](implemented/task-b/garage-victory.jpg) · narrow [Trail](implemented/task-b/narrow-trail.jpg) · [KO](implemented/task-b/narrow-ko.jpg) · [Victory](implemented/task-b/narrow-victory.jpg)
- Previews over time: [trails, rear and side](implemented/task-b/trails.jpg) · [knockouts](implemented/task-b/eliminations.jpg) · [victories](implemented/task-b/victories.jpg)
- In play: [knockouts in practice](implemented/task-b/gameplay-kos.jpg) · [winners in real online matches](implemented/task-b/results.jpg)

## Not verified, and limits

- **Nobody has listened to the 18 new sounds.** Levels and timing were checked by code only.
- Afterburner, Live Wire and Black Hole are bright and quick. They have not been assessed for photosensitivity.
- Not tried on phones, integrated graphics, Safari or Firefox, or with a screen reader.
- The open branch `feature/realistic-audio` rewrites `audio/manager.ts` and `gameAudio.ts`. Merging it with this work will conflict there. `stopEffect`, `tag` and `from` in the manager, and `flairSounds.ts`, need to be carried over.
- `PROGRESS.md` also has uncommitted edits on `docs/progress-2c5`, in another checkout. They describe 2C.5 before this task, so keep the newer text when merging.
