# Build 05 · Aerial flight, stunts and dodge · Presentation handoff

Branch `feature/phase-3b-05-presentation`, based on `62383ff`. Nothing is committed. The rules side is in `RULES-HANDOFF.md` on `feature/phase-3b-05-rules`.
No file is changed on both branches.

## To integrate

1. Combine this branch with the rules branch.
2. `patch -p1 < phase-3b5/connect.patch`. It changes only `main.ts`: it adds the auto-level setting to the sound settings that both menus share, passes it to practice and to `connection.setAutoLevel`, and makes the `kartDev.place` test hook keep it.

Everything else connects by itself. Without the rules this branch builds, and plays as Build 04 did, apart from the new lines in the controls help.

## How it connects

| Read | Where | Used for |
| --- | --- | --- |
| `pitch`, `roll`, `airThrust`, `autoLevel`, `boosting` | `air/flight.ts`, `readFlight` | Attitude, thrust direction, gauge |
| `stunt`, `dodge`, `boostReward` with `air` | `air/news.ts`, `readNews` | Notices, reward sounds, dodge effect |

These two files are the only link to the rules. Nothing here changes game state.

- **Corrections.** `air/pose.ts` eases any jump in attitude, touchdown included, so the `pitch` and `roll` in `predictor.offsets` are not used. Do not add them as well, or corrections are smoothed twice.
- **Once only.** Ignition, running dry and turns come from state in `air/flightWatch.ts`, not from events, so a correction does not repeat them.
- **Attempt or reward.** An attempt is plain text ("Barrel roll"). A plate in capitals with the fuel appears only on the event from the rules. "Tank full" means it paid 0.
- **Rivals.** Their flight, trail and sounds are shown. Their rewards are not.

## Camera

Values are in `FLIGHT_VIEW` in `chaseCamera.ts`. It never rolls, turns at most 2.3 rad/s in a flight, and trusts the nose only while that is fairly level, otherwise the path. Jumps up to 3.2 m without thrust or tilt keep the Build 04 camera exactly. Reduced motion drops the lead, the wider view and the extra tip when falling.

## Sound

All borrowed, listed in `FLIGHT_CUES` and `FLIGHT_LOOPS` in `audio/airSounds.ts`. Dedicated recordings are missing for: air rocket lighting, sustained air thrust, air roll, thrust used up, stunt landed, perfect landing, perfect dodge, airborne KO. The one-shots can be heard in the F8 panel under "Jumping and flying".

## Clips

`phase-3b5/implemented/`, filmed in the real game with the real rules: `flight`, `rolls`, `combined`, `landing` (paid roll), `dodge` (paid dodge), `ship` (up and over), `under` (underpass), `flight-reduced-motion-1024x576`.
In `rolls` and `combined` the landing pays nothing, so only attempts are shown.
Film again with a dev server on the combination: `KART_URL=http://localhost:5190 node phase-3b5/film.mjs [name ...]`

## Checks

| Check | This branch alone | With the rules and the patch |
| --- | --- | --- |
| Type checks: shared, server, client | Pass | Pass |
| 12 focused test files, 332 tests | Pass | Pass. One test needed a fix, and only its file was run again |
| `e2e/airView.spec.ts`, 4 browser tests | Pass | Pass. The help panel test needed a fix, and only it was run again |
| `e2e/flightView.spec.ts`, 4 browser tests | Skipped, needs the rules | Pass, including two players at 150 ms with jitter |

The camera is tested with rolls, loops and both together at 30 and 60 fps, and on 24 routes under, up and over the ship.
Two of those routes end where the kart meets the hull.

## Not checked

- The full regression suite, by instruction. So `npm run share` was not run and the team link does not have this.
- By ear. Tests only confirm which sounds start and stop.
- An airborne KO in the real game. Only reading its event is tested.
- Frame rate. More than two online players in flight. A real network.
- Rules tuning was still moving when this was tested.
