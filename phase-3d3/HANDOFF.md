# Phase 3D.3 · Presentation handoff

Worktree `kart-3d03-view`, branch `feature/phase-3d-03-presentation`, on `6f33f06`. Nothing is committed.
Implemented and tested, also with the real rules in a scratch copy. Not owner-approved.

## To connect it

Put both worktrees' files together (only the brief `PHASE_3D_3.md` is in both), then `git apply phase-3d3/integration.patch`. It applied cleanly to both trees as they were on 2026-12-31, 16:06, after the rules handoff.

| File | What |
| --- | --- |
| `client/brawl/view.ts` | The only link to the rules: `readBrawl`, `readBrawlNews`. Until then they return nothing, so both weapons are silent and invisible. The arrow is `flingPath`, the guide is `blastPath` |
| `client/combat/combatView.ts` | Makes, plays, updates and clears `BrawlShow` |
| `client/combat/practiceTools.ts`, `.css` | Two help lines, and seven rows of items above the help card. The buttons come from `ITEM_IDS`. No key changes |
| `client/combat/practiceMatch.ts` | Calls the hook a "Tow hook" and not a "Rocket" in warnings |
| `tests/brawlLink.test.ts`, `e2e/brawlView.spec.ts` | Checks on the real rules |

`main.ts`, README and `PROGRESS.md` are not touched, and `main.ts` needs nothing from here.

## Files

New: `src/client/brawl/`, `src/client/audio/brawlSounds.ts`, `src/client/audio/brawlAudio.ts`, `tests/brawlFixture.ts`, `tests/brawlView.test.ts`, `phase-3d3/`.

Changed: `audio/gameAudio.ts`, `audio/manager.ts`, `audio/testPanel.ts`, `combat/hud.ts`, `combat/icons.ts`, `combat/models.ts`, `flair/kit.ts` (six particle pools), `kartView.ts` (`puff`), `meme/words.ts` (four words, and a list of which to draw).

## Choices worth knowing

- **A captive behind you sits where the chase camera is.** The cable is 7 m and the camera is at least 6 m back. Their kart is hidden while it is within 2.7 m of the lens, and the clamp, cable, arrow and hoops thin out near it. The camera itself is not touched. The FLING card has an arrow of its own, because the one on the ground is often out of view.
- The cable shows the square root of `tension`, because a steady load reads only 0.2 to 0.4.
- That arrow turns grey when `flingPath` ends at something solid.
- Your own shockwave leaves out the side that would roll over the camera. The floor disc still shows the full 8 m.
- The inflated kart scales only the body panels and wheels. Driver, weapon, camera and collision stay. Rivals see a face on the shell, you do not.
- Rivals see the glow at the nose while someone aims. Only the owner gets the guide.
- A cable that ends as `lost` makes no sound and no note, since the knockout has its own.
- The weapon card says "In use" while the spent item is still in the slot.
- Nothing flashes in the last half second: the shell turns white once. Reduced motion stops the wobble, buzz and coils, and cuts particles.

## Sounds

All 19 effects are original, synthesised in `brawlSounds.ts`, with no download. Treat every one as a stand-in until somebody has listened. F8 plays the one-shots and loops.
The spoken lines are the existing recordings, played by `activate` as always: `tow` is power 5, `tow.wav`. `maaro` is power 9, key `absorb`, `absorb.wav`.

## Checks

| Check | Result |
| --- | --- |
| Type check: this worktree's client, and all three projects on both trees with the patch | pass |
| `tests/brawlView.test.ts`: nothing left on screen after any ending, each ending distinct, cues once, loops stopped, late join, kart shape given back, voice mapping | 16 pass |
| `tests/brawlLink.test.ts` on the real rules: throw goes where the arrow pointed, miss and refusal, aim threshold, blast ends where the guide did, burst, timeout, fizzle, one voice line per use | 6 pass |
| `trickView`, `memeView`, `flair`, `bodies`, `audio` tests here; `trickLink`, `memeLink`, `audio` on both trees | pass |
| `e2e/brawlView.spec.ts`, Chrome, 1280×720, practice on both maps with real keys, no console errors | 5 pass |
| Client build on both trees with the patch | pass, no fixture text in it |
| Frame time in the preview at 1920×1080 on this laptop, mean: without a swing 3.89 ms, with one 5.02 ms (p95 6.7 and 6.5) | measured once |

`phase-3d3/implemented/live/` is real practice play. Everything else in `implemented/`, the clip included, is drawn from `tests/brawlFixture.ts` and says so.

Preview: `npx vite --port 5197 --strictPort`, then `/phase-3d3/preview.html`. Pictures: `KART_URL=http://localhost:5197 node phase-3d3/render.mjs`.

## Not verified

- Nobody has listened to the sounds. Levels are first guesses.
- Online: two players, delay, a join or reconnect in the middle, eight players at once.
- Being towed, a crash into a third kart, a cut cable and a rival's Maaro have been seen in the preview only. The crash is not in the link test either.
- In practice a dummy has no driver, so real swings were gentle. How strong a swing players can build is a question for the rules.
- Under the lowest roofs, only the inflated body's height was tested, not the shell's spikes.
- The full suite and other browsers.
