# Build 02 · Drift boost and pads · Presentation handoff

> Integrated on `feature/phase-3b-02-integration`: the patch below is already applied. `PROGRESS.md` has the results.

Branch `feature/phase-3b-02-presentation`, worktree `kart-drift-view`, based on `130c2d0`. Nothing is committed, pushed, merged or deployed.

Do not ship this branch without the rules. On its own `readDrift` and `readPads` return nothing, so no charge, gauge or pad shows, and `effects.ts` still draws slides the old way.

## Integrate

1. Bring this branch and `feature/phase-3b-02-rules` together. No file is changed by both.
2. Run `git apply phase-3b2/integration.patch`. It fills both adapters, so skip the snippets in `RULES-HANDOFF.md`, which do the same.
3. Deploy client and server together, as the rules handoff says.

| File in the patch | Change |
| --- | --- |
| `src/client/drift/view.ts`, `src/client/pads/view.ts` | Read the real drift and pad state |
| `src/client/combat/combatView.ts` | Builds, updates and clears `DriftFx`, `SpeedLines` and `BoostPads`. Shows `padTaken`. Hands the drift to the HUD, camera and sound |
| `src/client/net/online.ts` | One line: rivals are read through `predictor.shown(f)` |
| `src/client/audio/gameAudio.ts` | Sounds for `padTaken` and `padReady` |
| `src/client/effects.ts` | Slides leave its smoke and marks, because `DriftFx` now draws them for every kart. Braking and launching stay |
| `tests/driftLink.test.ts`, `e2e/driftView.spec.ts` | New tests that need both branches |

`main.ts`, input bindings, the codec, shared rules and `PROGRESS.md` are untouched.

## Fields used

- Kart: `isDrifting`, `driftTier`, `driftProgress`, `kart.burst`, `kart.boosting === 2`, `DRIFT.tiers[].boost`. The state does not hold the tier of a running free boost, so the adapter keeps the last one shown.
- Pads: `id`, `kind`, `x`, `y`, `z`, `wait` and `PADS[kind].cooldown`.
- Events: `padTaken` (`pad`, `fighter`, `fuel`) and `padReady`. `driftBoost` is not needed: the release is read from the state.

## Setup and teardown

Already in the patch. For any other view:

- Each frame, for each living kart, `DriftFx.update(...)`. Then `BoostPads.update(...)`, `FlairKit.update(...)` and `DriftFx.frame(dt)`, in that order.
- `drop(id)` when a kart leaves or respawns. `clear()` on reset, rematch or a new map. `dispose()` frees the GPU resources.

## What it does

- **Drift**: smoke, grit and fading tyre marks, then blue needles, an orange shower with flame licks, and purple arcs with spinning stars. Phantom has a wash of air and pale marks, Bunker ribbed tracks and more grit.
- **Release**: a burst and rings in the tier's colour, the equipped trail, edge speed lines and a wider view, at most 9.5 degrees. There is one trail and one thrust sound, shared with E.
- **Gauge**: three numbered blocks of rising height under the kart, only during a drift or free boost. At the top the Shift key lifts and says "Let go!".
- **Pads**: a dark ring with a gold disc. Large ones add an orb, bolt and rings 2.5 m up. A spent pad is dark, with a dial that fills over its cooldown.
- **Pad notice**: small pads show what was really added, for example "+7". Large pads always say "FULL BOOST".
- **Rivals**: thinner effects with distance, none past 62 m.
- **Reduced motion**: no speed lines or view change, and fewer, steadier particles.

One-shots come from `drift/watch.ts`, which ignores gaps under 0.25 s, so corrections do not repeat them.

## Sound: no recordings of their own yet

Nothing was downloaded. Every cue borrows a sound the game already has, at another pitch and level. All are in `src/client/audio/driftSounds.ts`, and on the F8 panel under "Drift and boost pads".

| Cue | Borrows |
| --- | --- |
| Drift starts, keeps sliding | Tyre loops, with a short extra squeal at the start |
| Blue reached | `ui_select`, changed in integration because the old cue was too close to the shield |
| Orange, purple reached | `shield_on`, higher and louder each time. Purple adds `crate_pickup` |
| Charge held | `live-wire` loop, rising with the tier |
| Release | `grenade_throw`, deeper and louder by tier, over the trail's own kick |
| Small and large pad | `crate_pickup`. Large adds `respawn` |
| Pad returns | `crate_back`, higher for small and lower for large |

Recordings wanted: three rising charge chimes, a charge crackle loop, a release whoosh, small and large pad pickups, and a pad power-up.

## Pictures

In `phase-3b2/implemented/`.

- **Real rules**, from `e2e/driftView.spec.ts` on the combined scratch build: `live-practice.jpg`, `live-online.jpg`.
- **Fixture**, labelled in each picture: `drift-tiers`, `bodies-blue`, `bodies-orange`, `bodies-purple`, `release`, `pads`, `collect`, `rivals`, `reduced-motion`, `narrow`, and the silent clip `drift-fixture.mp4`.

`tests/driftFixture.ts` is a canned path with no physics or fuel rule. A test checks that the game never imports it.

To watch it live, run `npx vite --port 5175` and open `http://localhost:5175/phase-3b2/preview.html`. To redo the pictures: `KART_URL=http://localhost:5175 node phase-3b2/render.mjs`.

## Files

- New: `src/client/drift/`, `src/client/pads/`, `src/client/audio/driftSounds.ts`, `tests/driftView.test.ts`, `phase-3b2/`
- Changed: `src/client/audio/{gameAudio,testPanel}.ts`, `src/client/boost/{feel,meter}.ts`, `boost/meter.css`, `chaseCamera.ts`, `combat/hud.ts`, `effects.ts`, `flair/{kit,shapes,trails}.ts`

## Checks

2026-12-25, on a scratch copy of this branch, the rules branch's uncommitted work and the patch:

- Type checks and the production build pass. 1,205 unit and 84 network tests pass.
- 99 browser tests pass with one worker, against a development server: `driftView`, `driftRules`, `driving`, `boost`, `boostPlay`, `boostRules`, `flair`, `gameAudio`, `audio`, `maps`, `firstMatch`, `loadout` and `combat`. Headless Chrome on macOS.
- `driftView` covers a drift with real keys, both pad sizes, and two players online. The rival heard each tier and the release once.
- Eight karts at 1920x1080 in the fixture, processor and graphics time per frame:

| | Mean | 95th percentile | Draw calls |
| --- | --- | --- | --- |
| Driving | 1.8 ms | 2.2 ms | 280 |
| All drifting | 2.0 to 2.2 ms | 3.1 ms | 303 |
| All in a purple boost | 2.3 ms | 2.9 ms | 322 |

On this branch alone: type checks, build, 1,131 unit and 72 network tests pass.

## Not checked

- These browser specs on the combined build: `bodies`, `cosmetics`, `drivers`, `friendsNight`, `garage`, `latency`, `load`, `multiplayer`, `reconnect`, `specials`. Run them after integrating.
- Frame rate in a real match with eight drifting karts. The figures above are from the fixture on one laptop.
- How the drift, the pads and the borrowed sounds feel to a person.
- Safari, Firefox and phones.
