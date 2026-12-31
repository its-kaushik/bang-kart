# Phase 3D.4 · Presentation handoff (Prompt C)

Branch `feature/phase-3d-04-presentation`, worktree `kart-3d04-view`, on `d451a94`. Nothing is committed. Not owner-approved yet.
Built against `kart-3d04-rules/phase-3d4/CONTRACT.md` and tried on that worktree's uncommitted code in a scratch copy.

## For the integrator

1. Bring in the rules branch, then these files. The two touch no file in common.
2. `git apply phase-3d4/integration.patch`. It needs the rules: it calls `looseMarks`, and its two test files use the real weapons.

| In the patch | What it does |
| --- | --- |
| `combat/combatView.ts` | Builds, feeds, prepares and clears `HustleShow`. Adds `hustleStats`. Says "You went bankrupt." for that knockout |
| `audio/gameAudio.ts` | Passes `looseMarks(world)`, so that released bombs whistle. Everything else is heard without the patch |
| `combat/practiceTools.ts` | One line of help for each of the two buttons. The buttons come from `ITEM_IDS` by themselves. Shortcuts are unchanged |
| `combat/practiceMatch.ts` | Warns of a bomb that somebody let go |
| `tests/hustleLink.test.ts`, `e2e/hustleView.spec.ts` | New. Both on the real rules |

`main.ts`, `practiceTools.css` and `PROGRESS.md` need nothing from here beyond your own notes.

## Files

| Path | Holds |
| --- | --- |
| `src/client/hustle/link.ts` | The only link to the rules: state and events in, view and news out. A test holds its numbers against the config |
| `hustle/view.ts` | What the pictures, HUD and sounds know. Each piece of news passes once |
| `hustle/rukoFx.ts`, `ice.ts` | Freeze pulse, field with its clock, queue, catches, launches, volley, bomb rings |
| `hustle/paisaFx.ts`, `signs.ts` | Golden start, stack of notes, four endings, cards over rivals |
| `hustle/hud.ts`, `hud.css` | Queue, offer, gamble, result, and the copies on the weapon card |
| `hustle/shapes.ts`, `shotShapes.ts`, `show.ts`, `practice.ts` | Models, the one place to call, practice help |
| `audio/hustleSounds.ts`, `hustleAudio.ts` | 17 made sounds and when they play |
| Changed | `combat/hud.ts`, `icons.ts`, `models.ts`, `flair/kit.ts`, `meme/words.ts`, `audio/manager.ts`, `gameAudio.ts`, `testPanel.ts` (F8: "Ruko and Paisa") |

## Choices worth knowing

- The player's own queue curls round the back of the kart. A straight tail would run through the chase camera, 6 m behind. Rivals do trail a long line.
- The queue follows the kart's place and heading and not its roll, so a flip does not whip it round. The lag is the same at any frame rate.
- Green is certain and red is a risk, on every card. The odds appear 0.2 s into a press, so that a tap does not flash them.
- While a prize is on offer, an Airstrike does not say "Hold Space to aim": holding would gamble it.
- A stacked Airstrike whose last run is not over says "wait" on the copies.
- With reduced motion there is no shaking, swaying or circling.

## Audio

Voice: `ruko` is power 1, `freeze.wav`; `paisa` is power 4, `double.wav`. Both are the existing recordings and come only from the rules' `activate` event. Nothing here plays a voice, so catches, launches, results and further copies cannot repeat one.
The first use of the prize still speaks that weapon's own line once, as the contract has it.
Effects are original and made in code. No files were added. A volley is one sound however many leave. The two loops stop on a pause, on silence and as their state ends.

## Checks

Run on 2026-12-31. "Merged" is a scratch copy of the rules worktree as it was then, with these files and the patch.

| Check | Where | Result |
| --- | --- | --- |
| Type check | this worktree, merged | clean |
| `hustleView` and the related view, link, flair and audio tests | this worktree | 424 pass |
| The same, with `hustleLink` | merged | 432 pass |
| `e2e/hustleView`, `e2e/brawlView`, 1280×720, one worker | merged | 9 pass, no console errors |
| `vite build` | merged | builds |
| Pictures: empty and full queue, taps, bend, volley in mid-air, rivals, offer, gamble, all four endings, last second, 390×844, reduced motion | fixture | looked at |
| Frame time at 1920×1080, on this machine | fixture | 1.43 to 1.55 ms with a full queue, 1.45 to 1.48 ms with a gamble, in the quietest of three runs. The other two were disturbed by other load, up to 4.6 ms |

The full test suite was not run, as asked. The rules were still being written, so run the two link tests again once they are final.

## See it

`npx vite --port 5200`, then <http://localhost:5200/phase-3d4/preview.html>. It is a fixture and says so. Pictures and a clip are in `phase-3d4/implemented/`: `node phase-3d4/render.mjs` makes them again, with `KART_URL=http://localhost:5200`.

## Not checked

- Two people online, a late join, and a real round trip before the result.
- A real Airstrike caught in play. Its bombs were tried with the rules' own functions and in the fixture.
- How it sounds. Levels, lengths and cues are tested, but nobody has listened.
- A slower laptop.
