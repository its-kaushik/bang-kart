# Build 01 · Manual rocket boost · Presentation handoff

Branch `feature/phase-3b1-presentation`, worktree `kart-boost-view`, based on `cb59fc3`. Nothing is committed, pushed, merged or deployed.

On its own this branch shows no boost: `readBoost` returns null, so the meter stays hidden. The control help already lists **E**, so do not ship it without the rules.

## Integrate

1. Bring this branch and the rules branch (`feature/phase-3b-01-rules`) together. No file is changed by both.
2. Run `git apply phase-3b1/integration.patch`. It changes only files left to the integrator, plus the adapter:

| File | Change |
| --- | --- |
| `src/client/boost/view.ts` | `readBoost` reads `fuelShare`, `boostPower` and `boostLock` from `fighter.kart` |
| `src/client/combat/combatView.ts` | `boost` follows `readBoost`. Karts without a trail get stock jets, built ahead with the other shaders. `chase.boost` is set for your own kart each frame |
| `src/client/main.ts` | Names and comments of the `kartDev.boost` test hook only |
| `src/client/garage/markup.ts`, `README.md` | "Karts cannot boost yet" is replaced |
| `e2e/boost.spec.ts` | New browser tests in practice and online |

Nothing else needs calling. Practice and online share `CombatView`, `GameAudio` and `CombatHud`, so one adapter covers your kart, the predicted kart and rivals. Reset, respawn, leaving and rematch use the clean-up that trails already had.

## What it does

- **Meter** (`src/client/boost/meter.ts`): under the health bar, with the E key, four slanted blocks of one second each, and a flame. States are ready, burning, low, empty and "Let go of E".
- **Trails**: the six Garage trails, unchanged apart from a short neutral puff at the start and a longer Afterburner flame on the kick. A kart with no trail gets plain jets from its own exhausts.
- **Sound** (`gameAudio.ts`): one stream per kart. It starts louder and higher, then settles into the trail's supplied loop. A kart with no trail uses the Afterburner loop, lower and quieter.
- **Camera** (`feel.ts`): up to 5 degrees wider, plus a soft 2 degree swell at the start. No boost shake, roll, movement or blur. The existing speed pull-back grows by up to 0.45 m because a boosted kart is faster.
- **Reduced motion**: no added view change, no meter animation, fewer and steadier trail pieces.
- **Start detection** (`ignition.ts`): thrust must be off for 0.25 s before a new start counts, so taps and prediction corrections do not repeat it.

## Missing sound cues, left silent

- A separate ignition sound. The start is shaped from the supplied loop instead.
- Tank empty, and tank ready again. The meter shows both.

## Pictures

In `phase-3b1/implemented/`.

- **Real rules**, from the browser tests on a combined build: `live-practice.jpg`, `live-online.jpg` (Ravi's screen above, Mia's below).
- **Fixture**, labelled in the picture: `trails-play`, `meter-states`, `rivals`, `rivals-close`, `stock-bodies`, `reduced-motion`, `narrow`, and the silent clip `boost-fixture.mp4`.

`tests/boostFixture.ts` is a fixed list of display values with no physics or fuel rule. A test checks that the game never imports it. To redo the pictures: `npx vite --port 5175`, then `KART_URL=http://localhost:5175 node phase-3b1/render.mjs`.

## Checks

On a scratch copy of this branch, the integration patch and the rules branch's uncommitted work, 2026-12-25, headless Chrome on macOS:

- Type checks and production build pass. 1,091 unit and 71 network tests pass.
- Every browser spec ran with one worker against the production build. All pass except two old assertions, `e2e/garage.spec.ts:190` and `e2e/drivers.spec.ts:255`. They compare `kartDev.input()` with an exact object, which now also has `boost: false`. The rules branch has since added `boost: false` to both, so nothing is left to do. With that change in the scratch copy, both pass.
- `e2e/flair.spec.ts:276` (repeated trips) may fail. The rules session reports 3 failures in 3 runs on a clean `cb59fc3` build (154 built geometries against 155), so it predates this build. It passed in the one combined run here.
- With E unused, the scripted lap and weave still take 884 and 857 ticks.
- The existing load tests held 60 fps with eight karts. They do not boost.
- Eight boosting karts add 28 draw calls (308 to 336) in the fixture. Frame times were too noisy to compare, because other browser tests were running on the machine.

On this branch alone: type checks, build, and all 1,068 unit and 60 network tests pass.

## Not checked

- How the start and the loops sound to a person, and whether 5 degrees of view feels right. Both need a playtest.
- The meter and trails across a reconnect or a rematch while boosting, and boosting on Bellshot Bay in the browser.
- Boosting at 50 to 200 ms in a browser. The rules branch covers it with network tests.
- A frame-time comparison on a quiet machine, integrated graphics, Safari, Firefox and phones.

## Tuning

View: `FEEL` in `boost/feel.ts`. Sound: `KICK` and `STOCK_THRUST` in `gameAudio.ts`. Start detection: `REST` in `boost/ignition.ts`.
