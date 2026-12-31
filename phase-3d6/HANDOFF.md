# Phase 3D.6 · Presentation handoff (role C)

Worktree `kart-3d06-view`, branch `feature/phase-3d-06-presentation`, base `4651b37`. Nothing is committed.
Implemented, and tested with scripted fixtures and against the real rules in a scratch copy. Not played by people, not heard by ear, not owner-approved.

## Wiring for D

1. Merge the rules, then these files. They do not touch the same ones.
2. `patch -p1 -i phase-3d6/integration.patch` from the root. It changes `combatView.ts`, `main.ts`, `net/online.ts`, `combat/practiceMatch.ts` and `combat/practiceTools.ts`, and applies cleanly to `4651b37`.
3. Switch the two helpers on:
   - `src/client/stealth/rules.ts`: `import { dashPath, heartbeat, isHidden } from '../../shared/combat/stealth'`, and `OWN = { isHidden, dashPath, heartbeat }`.
   - `src/client/decoys/rules.ts`: `import { swapTarget } from '../../shared/combat/doubles'`, and `OWN = { swapTarget }`.
4. Lines that need the rules, so they are not in the patch. I ran all of them in the scratch copy:

| File | Line |
| --- | --- |
| `main.ts`, right after `stepWorld(world, inputs)` | `world.events = world.events.filter((e) => heardBy(e, player.id));` **Without it practice gives every secret away.** |
| `net/online.ts`, next to `onShift` | `this.predictor.onShiftDouble = (d, dx, dy, dz, dyaw) => this.combat.shift({ id: -d.id }, dx, dy, dz, dyaw);` |
| `net/online.ts`, `predictor.tick(...)` | add `, input.swap` as the last argument |
| `net/online.ts`, before `predictor.collect()` | `const swap = predictor.collectSwap(); if (swap) p.connection.send('swap', this.match, ...swap);` |
| `net/connection.ts`, `send` | add `'swap'` to the names |
| `practiceTools.ts`, `spar` | also `world.splits.length = world.fakes.length = 0` |

5. `e2e/audio.spec.ts:167` expects 18 spoken lines. Check it once both items exist. I did not run or change that spec.

## Who sees and hears what

| | Driver | Attacker or target | Bystander |
| --- | --- | --- | --- |
| Hidden kart | faint outline, clock, aim lane, lock brackets | nothing | nothing |
| Its name, health, shadow, driver, hat, held item, damage smoke, arrows | own HUD only | hidden | hidden |
| Tyre marks, dust, spray, boost exhaust, live parcel, tow cable | shown | shown | shown |
| Engine | normal | silent | silent |
| Drift, exhaust and landing sounds | normal | faint | faint |
| "Mereko jaana padega!", vanish sound | yes, once | no | no |
| Heartbeat, heart and rim | no | within 10 m, no direction | within 10 m, no direction |
| Dash warning, streak, outcome | yes | yes | yes |
| Last second | clock pulses | three short silhouettes, without a name | the same |
| "Yeh sab doglapan hai!", split burst on all four | yes | yes | yes |
| Marks on doubles, best match, swap card, camera glide | yes | no | no |
| Double destroyed | "One down" card | mock knockout, then SCAM HO GAYA after 0.5 s | confetti at once |

- Vanishing itself shows a short shimmer to anyone looking at the kart. It has no name, word or message.
- **Stealth is visual only.** Snapshots still carry where hidden karts are and which of four is real. A modified page can read that.
- A mock knockout is not in the online feed or the scores, by design. Somebody who watches the score can tell within the half second.
- Doubles can be driven through (a rule), so touching one tells it apart.

## How the swap stays secret

Doubles are drawn and heard as karts under negative numbers. On a swap everything kept per kart (view, trail, skid marks, smoothing, engine sound, health bar, fake weapon) changes owner between the two bodies, so each visible body drives on. Online a swap can arrive between two ticks, so `shift` trades first.

## Files

- New: `src/client/stealth/`, `src/client/decoys/`, `src/client/trade.ts`, `audio/{stealth,decoy}{Sounds,Audio}.ts`, `tests/illusionFixture.ts`, `tests/stealthView.test.ts`, `tests/decoyView.test.ts`, `e2e/illusions.spec.ts`, `phase-3d6/`.
- Changed: `kartView`, `combat/{fighterView,models,icons,crates,hud}`, `combat/practiceTools.css`, `net/matchHud`, `audio/{gameAudio,manager,testPanel}`, `flair/kit`, `meme/{words,parcelFx}`, `drift/{driftFx,view}`, `air/{airFx,flightFx,view}`, `ram/ramFx`, `heat/heatFx`.
- `practiceTools.css`: nineteen items covered the top of the help card at 1280×720. Below 780 px of height, items without a key no longer show an empty key box.

## Audio

18 new sounds, all made in code: 12 `stealth_*`, 6 `decoy_*`. No files and nothing third-party. The two voice lines are the existing recordings, played only by the existing `activate` cue.

## Checks

| Check | Result |
| --- | --- |
| `tsc -p tsconfig.json` here, with the patch, and with patch and rules | clean |
| Focused unit tests here: this phase, audio, and the views I touched | last wide run 18 files, 470 tests, passing. After the last edits: 5 files, 108 tests, passing |
| This phase's unit tests and `tests/audio` with the real rules | 90 passed on the final code |
| `e2e/illusions.spec.ts` with rules, patch and wiring: practice on both maps, panel, two online players | 6 passed on the final code |
| `e2e/uthaView.spec.ts`, same copy | 5 passed, before the last edits |
| `vite build`, same copy | builds on the final code. The usual chunk size notice |
| Pictures of driver, attacker and bystander, 1280×720, reduced motion, 390×844 | looked at, no console errors |

Largest jump of any body during an online swap, beyond its speed: 0.07 to 0.28 m over four runs, on a local line.

**Load.** 1280×720, headless Chrome on this laptop, time to update and finish drawing one frame, nothing else running:

| | Frame, mean | p95 | Draw calls | Triangles |
| --- | --- | --- | --- | --- |
| 8 karts | 1.7 ms | 2.0 | 367 | 0.69 M |
| 8 karts, 24 doubles | 3.6 ms | 4.2 | 976 | 1.82 M |
| 8 karts, all hidden, your own as an outline | 1.4 ms | 1.6 | 105 | 0.25 M |

An earlier reading, soon after starting the server, gave 9.0 ms (p95 10.5) for the full crowd. Both are under the 16.7 ms of a frame. A weaker laptop was not tried. Doubles are full models and share geometry. Kart views are kept and used again.

## Not checked

- How anything sounds. Only which sounds play, how loud, and for whom.
- A slow or lossy line, more than two online players, reconnecting or joining late in a browser.
- A mock knockout, heartbeat, parcel or hook between two live players. These were seen with fixtures only.
- Paisa copies of both items, and a KO, rematch or map change while either is active.
- The full suite, `e2e/audio.spec.ts`, `e2e/gameAudio.spec.ts`.

## Look at it

    node phase-3d6/play.mjs 5206        # temporary copy with the patch. Open /phase-3d6/preview.html
    node phase-3d6/render.mjs           # with that running: picture sheets, and `measure`

After the merge: `KART_URL=http://localhost:<port> npx playwright test e2e/illusions.spec.ts --workers=1`
