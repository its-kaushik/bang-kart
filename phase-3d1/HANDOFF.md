# Phase 3D.1 · Legendary Chappal and Pass the Parcel · Presentation handoff

Branch `feature/phase-3d-01-presentation`, worktree `kart-3d01-view`, based on `4d99730`. Nothing is committed, pushed or deployed. On its own this branch shows nothing new in play: the adapters in `meme/view.ts` return nothing until the patch is applied. Not owner-approved.

## Integrate

1. Combine this branch with `feature/phase-3d-01-rules`. No file is changed by both. (`PHASE_3D.md` is untracked and the same in both. `phase-3d1/` holds different files.)
2. Run `git apply phase-3d1/integration.patch`:
   - `meme/view.ts`: `readMeme`, `readHeld` and `readMemeNews` read the state and events in the rules' `CONTRACT.md`.
   - `combat/combatView.ts`: effects, clean-up, HUD, and the projectile loop, which took everything but a rocket for a grenade and would throw. A parcel gets its own blast in place of the usual one. The rumble is unchanged.
   - `combat/practiceMatch.ts`: warnings say "Chappal" and "Parcel" instead of "Rocket".
   - `combat/practiceTools.*`: one line of help for each item, a wider panel so that ten items fit above the help card, and warnings below the bomb timer.
   - `main.ts`: key 9 is the chappal and the minus key is the parcel, because 0 empties the slot.
   - `tests/memeLink.test.ts` and `e2e/memeView.spec.ts`.
3. Run the full unit, network and browser suites. They were not run here. Then update `PROGRESS.md`.

## What it shows

| Moment | Look | Who |
| --- | --- | --- |
| Chappal in hand | Blue flip-flop upright on a rack, empty while it flies. Five catch pips replace the ammunition | All, pips you |
| Level 0, 1, 2 | Plain stroke, wider stroke with wind, pale rim with a toe and a heel stroke | All |
| Level 3, 4 | Cyan rim and particles, purple rim with electric arcs | All |
| Gold | Rises, whirls, bursts at 0.44 s and lands as gold with wings. "GOLDEN CHAPPAL". Aura and sparkles in flight | All, notice you |
| Coming back | Stroke breaks into pink chevrons (levels 4 and 5 keep their colour). Edge arrow when out of view | All, arrow you |
| Catch | Arcs close on a ring. Ring and "SPACE CATCH" turn green while a press works | You |
| Miss, early press | BONK!, stars round the head, the slipper falls over. "Too early! Brace yourself!" | All, notices you |
| Hit | THAPP!, or CHAPAAK! from level 4. One word at a time, within 34 m | All |
| Bat or horn return | Red burst, two rings, end-over-end flight, red and white stroke | All |
| Parcel, 8 to 5 s | Normal size, yellow, a tick each second | All |
| 5 to 3 s, 3 to 1 s | Grows, orange, two ticks a second. Then red rim, wobble, faster ticks | All |
| Last second | Nearly double size, buzzer, reach of the blast on the ground | All |
| Pass | The bomb hops across in 0.26 s with a trail and bites on. "YOU'VE GOT THE BOMB! RAM SOMEONE!" or "Passed to (name)!" | All, notices those two |
| Carrier | Rivals see the time on a card over the kart, hidden by walls. The carrier has a timer under the clock | |
| Blast | Star, fireball, ground rings, mushroom cloud, shell pieces. Smaller over your own kart | All |

Size, colour, number and ticks come only from the time left. Models, timers and carrier follow the state. One-off effects follow events and play once, so a late joiner sees the right carrier and time with nothing replayed. The warning light pulses twice a second, as a sine. Reduced motion holds it steady and cuts particles and wobble.

## Interfaces

`src/client/meme/view.ts` has every field, with units. `MemeShow` (`show.ts`) is the one object `combatView` calls: `play`, `update`, `frame`, `drop`, `clear`, `prepare`.

## Sounds

Spoken lines (`chappal.wav`, `parcel.wav`) come from the existing `activate` cue, once for each pickup. Nothing here plays them. Everything else is in `audio/memeSounds.ts`, goes through the usual volume, distance and limits, and can be played from the F8 panel.

| Cue | Source |
| --- | --- |
| Throw, spin loop, slap, catch, bonk, early press, gold | New, made from maths like the ship's bell |
| Latch, tick, pass, last-second buzzer, deep blast | New, made the same way |
| Launch | `grenade_throw` and `mine_drop` at another pitch |
| Blast, second layer | `explosion_grenade`, lower |
| Parcel misses, is dropped | `mine_fizzle`, `mine_drop` |
| Gold throw, big slap, second layers | `swing`, `bump` |

Dedicated recordings still wanted: rubber slap (light and heavy), catch, bonk, spin loop, gold, latch, tick, buzzer, parcel blast. To use one, add the file to `gameSounds.ts` and change its key in `MEME_CUES`.

## Files

- New: `src/client/meme/*`, `src/client/audio/memeSounds.ts`, `src/client/audio/memeAudio.ts`, `tests/memeFixture.ts`, `tests/memeView.test.ts`, `phase-3d1/*`.
- Changed: `combat/{icons,models,hud,fighterView}.ts`, `audio/{gameAudio,manager,testPanel}.ts`, `flair/kit.ts` (pools of their own), `geometry.ts` (`Batch.join`), `tests/audio/audio.test.ts` (no longer expects exactly three voiced weapons, so it fits before and after the merge).

## Checked

- This branch: type checks for client, shared and server, and focused unit tests (`memeView`, `audio`, `flair`, `geometry`).
- Rules + this branch + patch, in a scratch copy: the patch applies cleanly, type checks, build, `memeLink`, `memeView`, `audio`, `ramView`, `airView`, and the rules' own chappal, parcel and network tests.
- Browser, same scratch copy, 5 of 5 (`e2e/memeView.spec.ts`): five catches to gold, a miss, a parcel from launch to blast in both arenas with Viper and Bunker, and two online clients that each saw one pass, one bang and one spoken line.
- Eight karts at 1920x1080 on this laptop, mean / p95 frame work in the preview: nothing in play 1.7 / 1.8 ms, eight golden chappals 2.0 / 2.2 ms, eight parcels going off every second 2.0 / 2.4 ms.
- Pictures at 1280x720, 390x844 and with reduced motion in `implemented/`.

Not checked: how the sounds are by ear, a slow connection, slower laptops, a real match with several people, and in a browser the bat return, dropped parcel and edge arrow (the first two are tested against the real rules, all three drawn from the fixture or its parts).

## Preview

`npx vite --port 5191`, then open `/phase-3d1/preview.html` and choose a moment. Pictures again: `KART_URL=http://localhost:5191 node phase-3d1/render.mjs`. All of it, including `implemented/chappal-parcel-fixture.mp4`, is drawn from `tests/memeFixture.ts` and labelled so. It is not live play, and the game never imports it.
