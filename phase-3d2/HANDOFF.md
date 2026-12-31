# Phase 3D.2 · Presentation handoff

Worktree `kart-3d02-view`, branch `feature/phase-3d-02-presentation`, on `576146e` (same files as `d97b415`). Nothing is committed.
Implemented and tested, also with the real rules in a scratch copy. Not owner-approved.

## To connect it

Put both worktrees' files together (none is changed by both), then `git apply phase-3d2/integration.patch`. It applied cleanly to both trees as they were on 2026-12-31, after the rules handoff. It holds:

| File | What |
| --- | --- |
| `client/tricks/view.ts` | The only link to the rules: `readTricks`, `readTrickNews`, `readAim`, `aimRules`. Until then they return nothing, so the weapons are silent and invisible |
| `client/combat/combatView.ts` | Effects, camera and aiming. `steer(keyboard)` once, `putAway()` when play stops. No second explosion for the airstrike, and less shake |
| `client/main.ts` | `combat.steer(keyboard)`, `putAway()` on a change of mode, and `keyboard.read(world, player)` in both places |
| `client/net/online.ts` | `steer` and `putAway()` when the line drops |
| `client/combat/practiceTools.ts`, `practiceMatch.ts` | Help lines, no false key caps, names for danger. Keys 1 to 9, minus and 0 are as before |
| `client/combat/hud.ts` | One cast fewer |
| `tests/trickLink.test.ts`, `e2e/trickView.spec.ts` | Checks on the real rules |

`PROGRESS.md` is for the integrator.

## What is in

- `client/tricks/`: models, shot, question mark, fake crates, laughing face, lane, marks, bombs, jet, blasts, HUD, overhead camera and aiming.
- `client/audio/trickSounds.ts`, `trickAudio.ts`: 14 original synthesised sounds, listed on the F8 panel. No speech: the two spoken lines come with `activate`, as always.
- Small changes: five particle pools of their own (`flair/kit.ts`), `Crates.hide`, icons, mounted models, the "Hold Space to aim" line, and practice panel spacing.

Choices worth knowing:

- **A slow tap cancels.** Space let go within 0.15 s of the view opening does not fire, because nobody can have seen the target yet. `RETICLE.settle` in `aim.ts`.
- The chase camera is borrowed after it has moved and handed back before it moves again, so its own behaviour is untouched. Haze is lifted from above and put back.
- From above, rings mark only karts under the open sky. Nobody is revealed under a roof.
- The escape arrow points to the nearer side, or the other one when that is off the map or blocked by something tall.
- The victim gets a banner instead of a question mark, which would cover the road.
- Warning lights pulse at 2 Hz at most. With reduced motion the camera cuts, arrows and lights hold still, and there are fewer particles.

## Checks

| Check | Result |
| --- | --- |
| Type check: this worktree's client, and all three projects on both trees with the patch | pass |
| `tests/trickView.test.ts`: aiming, camera and haze given back, map clear of the HUD at three sizes, lane heights, jet timing, sounds once, no loop left running | 23 pass |
| `tests/trickLink.test.ts` on the real rules: fakes for the victim only and popped once, blasts where and when the marks said on the depot floor, the deck and the sand | 4 pass |
| `memeView`, `flair` and `audio` tests | pass |
| `e2e/trickView.spec.ts`, Chrome, 1280×720, real keys and mouse, no console errors: every way out of aiming, one strike on each map, two players online | 5 pass |
| `e2e/memeView.spec.ts` with the patch | 5 pass |
| Frame time in the preview at 1920×1080 on this laptop, mean: without a strike 1.54 ms, with one 1.58 ms | measured |

`phase-3d2/implemented/live/` holds pictures from real play. Everything else in `implemented/`, the clip included, is drawn from `tests/trickFixture.ts` and says so.

Preview: `npx vite --port 5194 --strictPort`, then `/phase-3d2/preview.html`. Pictures: `KART_URL=http://localhost:5194 node phase-3d2/render.mjs`.

## Not verified

- Nobody has listened to the sounds. Levels are first guesses, F8 plays each one.
- Driving into a fake crate, and a batted or pushed bomb, have been seen in the preview only. The rules behind the first are covered by the link test.
- Losing the line or respawning while aiming online, a late joiner's view, and eight players at once.
- From behind the kart the jet is mostly overhead and out of view until it leaves. Its shadow on the lane, the siren and the marks carry the warning.
- The full suite and other browsers. The production build on both trees with the patch passes.
