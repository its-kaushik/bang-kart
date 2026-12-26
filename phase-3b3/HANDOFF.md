# Build 03 · Ramming, adrenaline and overboost · Presentation handoff

Branch `feature/phase-3b-03-presentation`, worktree `kart-3b03-view`, based on `4500443` (same content as `ab305ab`). Nothing is committed, pushed or deployed. On its own this branch shows nothing new in play: the adapters return "no heat" until the patch is applied.

## Integrate

1. Combine this branch with `feature/phase-3b-03-rules`. No file is changed by both.
2. Run `git apply phase-3b3/integration.patch`. It adds the wiring and two specs:
   - `heat/view.ts`: `readHeat` and `readQuick` read `heatShare`, `boosting === 3`, `lockoutLeft`, `OVERBOOST.lockout` and `quickRecovery`.
   - `drift/view.ts`: no free boost is shown while overheated, because it gives no thrust.
   - `combat/combatView.ts`: `ram` and `boostReward` events, per-frame effects, HUD, and clean-up on knockout, leaving, reset and map change.
   - `audio/gameAudio.ts`: `ram` before the other events, then your own `boostReward`.
   - `tests/heatLink.test.ts` and `e2e/ramView.spec.ts`.
3. Run the full unit, network and browser suites. They were not run here. Then update `PROGRESS.md`.

## What it shows

| State | Look | Who |
| --- | --- | --- |
| Ordinary bump | As before | All |
| Boosted ram | Comic star, arc, sparks down both flanks, tyre smoke, chassis rock, light shake. Grows with speed. Head-on adds a gold ring, overboost a red star and ring | All. Shake fades to nothing with distance |
| Reward | `+30 KO`, `+20 PERFECT DEFLECT`, `+15 RAM`: fuel really added, `FULL` for none. At most two notices, and repeats merge | You |
| 25 HP or less | Moving chevrons in the tank, only while fuel rises | You |
| Overboost | Glowing pipes, more sparks, engine shake, drawn heat wisps. Gauge under the kart says "Release!" from 60% | Effects all, gauge you |
| Overheated | Backfire, steam, meter crossed out with a countdown. The gauge leaves after 1.6 s and returns if E is pressed | Effects all, HUD you |
| Boost back | "Boost ready!", "Let go of E" or "Cooled. No fuel" | You |

Heat distortion is drawn wisps, not refraction, which would need another full-screen pass. Reduced motion cuts particles and rocking and stops the engine shake.

## Sounds

All are existing recordings at another pitch, mapped in `audio/ramSounds.ts`. The F8 panel plays them. Dedicated recordings still wanted: boosted ram (light, heavy, head-on), fuel reward, overboost start, engine rattle loop, heat warning, backfire, steam loop, boost ready, locked click.

## Checked

- This branch: type checks for client, shared and server; 231 focused unit tests, 40 of them new.
- Rules + this branch + patch, in a scratch copy: type checks, build, 84 focused tests, and 7 browser tests (practice and two online clients, new specs and Build 02 `driftView`).
- Eight karts at 1920x1080 on this laptop, mean / p95 frame work in the preview: boosting 1.8 to 2.1 / 2.0 to 3.3 ms, all in overboost 2.6 / 4.3 ms, repeated head-on rams 1.9 / 2.1 ms.
- Pictures and a clip in `implemented/`, made from fixture values, not live play.

Not checked: how the sounds are heard by ear, a slow connection, slower laptops, and feel over a real match. Not owner-approved.

## Preview

`npx vite --port 5175`, then open `/phase-3b3/preview.html`. Pictures again: `KART_URL=http://localhost:5175 node phase-3b3/render.mjs`. The fixture is `tests/ramFixture.ts`. The game never imports it.
