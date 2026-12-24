# Build 02 · Drift boost and pads · Rules and networking handoff

Branch `feature/phase-3b-02-rules`, worktree `kart-drift-rules`, based on `130c2d0` (`origin/main` with Build 01). Nothing is committed, pushed, merged or deployed. No file is changed by both this branch and `feature/phase-3b-02-presentation`.

On its own this branch plays by the new rules but shows nothing new: pads are invisible.

## Integrate

1. Bring both branches together.
2. Replace the two stubs in the presentation branch with the code below. It was type-checked and run against those stubs in a scratch copy.
3. Online, read rivals through `predictor.shown(f)`, not `f.kart`. It returns the server's last word on their boost and drift. The guess past a late snapshot would end a drift early. For your own kart it returns the live state.
4. Wire the three events below to effects and sound.
5. Deploy client and server together. `PROTOCOL` is now 3, so open pages are told to reload.

```ts
// src/client/drift/view.ts
import { driftProgress, driftTier, isDrifting } from '../../shared/drift';
import { DRIFT, SIM } from '../../shared/tuning';

export const readDrift: ReadDrift = (k, was) => {
  const firing = k.boosting === 2;
  const seconds = k.burst / SIM.tickRate;
  // The shortest boost that could still have this much left, unless a longer one was already showing.
  const least = DRIFT.tiers.findIndex((t) => t.boost >= seconds) + 1;
  const burst = (firing || k.burst ? Math.max(was, least) : 0) as Tier;
  return {
    sliding: isDrifting(k), tier: driftTier(k) as Tier, toNext: isDrifting(k) ? driftProgress(k) : 0,
    burst, firing, left: burst ? seconds / DRIFT.tiers[burst - 1].boost : 0,
  };
};

// src/client/pads/view.ts
import { PADS, ticks } from '../../shared/combat/config';

export const readPads: ReadPads = (w) => w.pads.map(({ id, kind, x, y, z, wait }) =>
  ({ id, size: kind, x, y, z, charge: 1 - wait / ticks(PADS[kind].cooldown) }));
```

## Interface

| Needed | Where |
| --- | --- |
| Is drifting | `isDrifting(kart)` |
| Charge progress to the next tier, 0 to 1 | `driftProgress(kart)`. Raw ticks: `kart.drift`, 0 to 120 |
| Tier, 0 to 3 | `driftTier(kart)` |
| Boost source | `boostSource(kart)`: `none`, `fuel` or `drift`. Raw: `kart.boosting` 0, 1 or 2. `boostPower` still gives 0 or 1 |
| Free boost left, in seconds | `freeBoostLeft(kart)`. Raw ticks: `kart.burst`. It is already 0 on the last tick that fires |
| Pad | `world.pads[id]`: `id`, `kind`, `x`, `y`, `z`, `wait` in ticks, 0 when ready |
| Pad size, refill, cooldown | `PADS[kind]` in `combat/config.ts` |

Events, each delivered once per page:

- `{ type: 'driftBoost', fighter, tier }`
- `{ type: 'padTaken', pad, fighter, fuel }`. `fuel` is what was really added.
- `{ type: 'padReady', pad }`

Your own `driftBoost` and `padTaken` show at once on a guess and are not repeated when the server confirms. As with crates, a guess can be wrong when two karts reach a pad together. The server's `padTaken` then names the real winner.

## Rules

**A tick of sliding counts** when Shift is held, the wheels are down, nothing is touched, speed is 8 m/s or more with 4 m/s forwards, the slide angle is 0.26 rad or more, and there is steering. The 8 m/s applies all through the slide, so tier 1 takes at least 4.8 m of travel and tier 3 at least 16 m. There is no separate distance counter.

**Tolerance.** Gaps of 0.2 s between steering taps still count. The charge waits 0.5 s once the slide ends, and 0.1 s off the ground, then goes.

**Lost without pay:** a hit or a shove of 4 m/s or more, a knockout, respawn, reset, menu, blur, silence for 0.35 s, or a dropped line.

**Free boost.** Costs no fuel, has the same thrust and 33 m/s cap as the rocket, and needs the throttle. Its clock runs on while braking, coasting or falling, so it cannot be saved. No new drift charges until it ends. A held E takes over on the next tick. It does not unlock an E held on an empty tank.

**Pads.** The first to cross the edge within the tick wins, then the closer to the middle, then the lower fighter id. Swept, so speed cannot skip one. Not for full tanks, karts in the air or practice dummies.

**Forced release.** Controls taken away are sent as left and right together (`DROPPED`), which no page ever sent. The input byte still has its spare bit for jumping in Build 04.

**Network cost.** 3 bytes per kart, 1 per snapshot and 3 per spent pad: about 750 bytes a second for each player in a full room with every pad ready.

## Tuning

All in `DRIFT` (`tuning.ts`) and `PADS` (`combat/config.ts`).

| | Tier 1 | Tier 2 | Tier 3 | | Small pad | Large pad |
| --- | --- | --- | --- | --- | --- | --- |
| Slide | 0.6 s | 1.2 s | 2.0 s | Fuel | 20 | 100 |
| Free boost | 0.5 s | 1.0 s | 1.8 s | Cooldown | 4 s | 10 s |
| | | | | Radius | 1.8 m | 2.4 m |

**No change to handling, grip or drag.** The existing handbrake already holds a two second slide. From 22 m/s:

| Steering | Speed after 2 s | Turned |
| --- | --- | --- |
| Held | 11.3 m/s | 222° |
| Tapped half the time | 14.9 m/s | 173° |

`tests/driftRoutes.test.ts` starts a slide at 20 m/s from a grid of clear spots facing eight ways, using only key presses. Share of starts where a tier fits without touching anything:

| | Tier 1 | Tier 2 | Tier 3 |
| --- | --- | --- | --- |
| Depot 07 | 60% | 53% | 42% |
| Bellshot Bay | 69% | 62% | 55% |

Tier 3 needs a turn of about 170° or an S-bend. A plain right-angle corner usually gives tier 1 or 2.

## Pads

Metres. Every pad has a twin at (-x, -z).

| Depot 07 (8 small, 2 large) | | Bellshot Bay (12 small, 4 large) | |
| --- | --- | --- | --- |
| Large | (-16, 1.5) open middle band | Large | (-13, -4.5) on the deck, y 5.88 |
| Small | (-39, -31) corner exit | Large | (0, -46) widest sand |
| Small | (-43, 24) corner exit | Small | (-5, -4) under the ship |
| Small | (-18.7, -24) cut between the stacks | Small | (-17, -15.5) and (17, -15.5) along the hull |
| Small | (-13, 28.5) back of the yards | Small | (-50, -38) and (50, -38) beach bends |
| | | Small | (-52, -17) between reef and landmark |

Tests check that each is clear of starts (10 m, or 15 m for large), crates, solids and other pads. Map revisions went up by one on both maps.

## Files

- New: `src/shared/drift.ts`, `src/shared/combat/pads.ts`, `tests/drift.test.ts`, `tests/driftRoutes.test.ts`, `tests/combat/pads.test.ts`, `tests/net/drift.test.ts`, `e2e/driftRules.spec.ts`
- Shared rules: `kart.ts`, `boost.ts`, `relief.ts`, `tuning.ts`, `map.ts`, `arenas/bellshot/layout.ts`, `combat/{config,types,world,contacts,damage}.ts`, `net/{codec,config,rules}.ts`
- Server: `room.ts`. Client adapters: `input.ts`, `net/predictor.ts`
- Tests: `tests/input.test.ts`, `tests/combat/helpers.ts`

## Checks

2026-12-25, Node, and headless Chrome on macOS with one worker against the production build:

- Type checks and the production build pass.
- 1,173 unit and 84 network tests pass. The network tests include two players racing for one pad and drifting at 0, 100 and 200 ms round trip.
- All 162 browser tests pass, four of them new: a drift with real keys, a drift lost to the menu and to a lost focus, and a pad.
- The adapters above pass for all three tiers and a small pad in a scratch copy with the presentation stubs.

Run it: `npm run build`, then `PORT=5176 KART_DEV_TOOLS=1 node dist-server/main.js` and open `http://localhost:5176/?practice`.

## Not checked

- How drifting feels to a person, and whether the tiers are worth their loss of speed.
- Whether good players can chain drifts too well. In open space a tier 3 loop boosts for up to 1.8 s of every 3.8 s.
- Both branches together in one build, Safari, Firefox and phones.
