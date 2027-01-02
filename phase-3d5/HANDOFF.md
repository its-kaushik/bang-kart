# Phase 3D.5 · Utha Le Re Baba · Presentation handoff

Branch `feature/phase-3d-05-presentation`, on `b28f6e0`. Nothing is committed, pushed or deployed. Written against
`kart-3d05-rules/phase-3d5/CONTRACT.md` and the uncommitted rules source of 2026-12-31. `RULES-HANDOFF.md` arrived at the end and changes no names, but its Checks section was still a placeholder (`RESULTS`).

**Implemented and tested. Not approved by the owner.** Nobody has judged the look, or listened to the sounds.

## To integrate

1. Merge the rules, then this branch. The two worktrees change no source file in common.
2. `git apply phase-3d5/integration.patch`. It needs both sides, because it imports `slamSpot` and `gravityAt`.
3. Update `PROGRESS.md`. The patch leaves it alone. `main.ts` needs no change.

| In the patch | Why |
| --- | --- |
| `combat/combatView.ts` | Shows the effects. The ordinary landing ring uses `gravityAt`, and gives way to the slam mark for the caster. No second camera shake for a slam |
| `audio/gameAudio.ts` | Hands `slamSpot` to the sounds. The rest of the wiring is already on the branch |
| `combat/practiceTools.ts` | Help text for the item |
| `combat/practiceTools.css` | With 17 items the practice panel ran 4 px into the help card at 1280×720. Rows are 1 px closer |
| `combat/fighterView.ts` | The held model goes away once the lift is called |
| `tests/uthaLink.test.ts`, `e2e/uthaView.spec.ts` | Tests on the real rules |

## What is there

- `src/client/utha/`: `view.ts` types, `link.ts` the only reader of the rules, `show.ts` the one entry point, `uthaFx.ts`, `light.ts`
  (beam, beacon, auras, dive trail, shockwave), `marks.ts` (cast ring, mark, danger zone, cracks), `ground.ts`, `shapes.ts`, `hud.ts`, `hud.css`, `practice.ts`.
- `src/client/audio/uthaSounds.ts` and `uthaAudio.ts`: eleven original sounds, made in code.
- Changed: `icons.ts`, `models.ts`, `combat/hud.ts`, `flair/kit.ts`, `meme/words.ts`, `audio/manager.ts`, `gameAudio.ts`, `testPanel.ts`,
  `air/landingSpot.ts` (gravity is a parameter, unchanged by default), `e2e/audio.spec.ts` (expects `lift`).

| Moment | Seen |
| --- | --- |
| Lift | Gold ring to 12 m, beam, streaks, dust, stones. The beam is gone in 0.85 s, and is much thinner for the caster, who is inside it |
| Low gravity | Gold rim on everyone lifted, kept through landings. The caster has a crown, and for rivals a thread of light |
| Aiming | Caster only. Gold turning corners when a slam is ready, grey with a cross when not. Card with `SPACE · SLAM` or `NEED CLEARANCE`, and the time left |
| Locked | For everyone: solid 4 m ring, dashed 8 m ring, and one that closes in. Rivals inside get a card with the way out |
| Landing | Two-stage shockwave, cracks for 3.2 s, dust, stones, shake through the game's own limited shake |
| Caster lost | The beam turns violet and falls in, rings drop past each kart, `CASTER DOWN!`. No crater |

Marks follow the ground, so they stay on their own deck level. Beams end at whatever is overhead.

**Voice.** `lift.wav` comes only from the existing `activate` event. None of the new code plays it. The browser test counts one per use.

**Dive.** The rules have no event for its start, so `DiveWatch` takes it from `slam.go`. Someone who joins during a dive sees it without the opening burst.

## Checks run

In a scratch merge of both worktrees with the patch applied, unless it says otherwise:

- Against the newest rules, with the patch: all three type checks clean, and 74 tests passed (Utha link, view and the rules' own `tests/combat/utha.test.ts`).
- A few minutes earlier, 152 unit tests in 7 files passed: Utha link and view, Ruko and Paisa link and view, flight view, `tests/audio`.
- `e2e/uthaView.spec.ts`: 4 of 4, on both maps, without console errors. `e2e/audio.spec.ts`: 9 of 9, before the last small edits to `fighterView.ts` and `practiceTools.css`.
- Client production build: passed.
- Pictures looked at (fixture): eight lifted karts from the chase camera, above and below; under the Bellshot deck and the Depot gantry; both maps;
  every card at 1280×720; slam cancelled by a knockout in the warning; reduced motion; 390×844.
- Frame time in the fixture at 1920×1080 on this laptop, mean / 95th percentile: 1.8 / 1.9 ms without effects, 1.9 / 2.1 ms with eight lifted,
  2.1 / 2.5 ms with eight casts at once. One run in between gave 4.5 / 9.3 ms for the last, which two others did not repeat.

`e2e/audio.spec.ts` fails on this branch alone, since `lift.wav` is only loaded once the rules register power 10.

## Not checked

- Online play with two browsers, lag, and joining in the middle of a lift. Joining is covered by a unit test of the effects only.
- A knockout during the warning in a live browser. It is covered by unit tests on the real rules and by the fixture.
- Sound by ear. Levels were set from the numbers.
- The full regression suite, as asked.

## Preview

`phase-3d5/preview.html` is drawn from `tests/uthaFixture.ts`. The game imports neither, and every picture says that it is a fixture.
Its karts follow a script and pass through solids, so in one picture the camera is inside the Bellshot bell.

```
npx vite --port 5203
open http://localhost:5203/phase-3d5/preview.html
KART_URL=http://localhost:5203 node phase-3d5/render.mjs slam ceilings hud
```

Pictures are in `phase-3d5/implemented/`.
