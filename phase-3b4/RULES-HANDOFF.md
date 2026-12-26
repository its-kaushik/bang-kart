# Build 04 · Jump, double jump and flips · Rules and networking handoff

Branch `feature/phase-3b-04-rules`, worktree `kart-3b04-rules`, based on `117989f`. Nothing is committed, pushed or deployed. Deploy client and server together: `PROTOCOL` is now 5, so open pages are told to reload.

> **Changed in integration.** W held from driving no longer makes a front flip. See Build 04 in `PROGRESS.md`.

## Interface

State is on `kart` (metres, m/s, ticks of 1/60 s). Helpers are in `src/shared/jump.ts`.

| Needed | Where |
| --- | --- |
| Height of the wheels, upward speed | `kart.y`, `kart.vy`. **Depot 07 now has height too**, though `map.relief` is still undefined there |
| Off the ground | `kart.air`: 0 or 1 |
| Air action left | `kart.airActions`: 1 or 0. `canJump(kart)` says whether Q would do something now |
| Landing cooldown | `kart.jumpWait`: 12 to 0 ticks |
| Flip | `flipOf(kart, world.tick)`: `null`, or `{ kind, startTick, duration, progress }`. `kind` is `front`, `back`, `left` or `right`, relative to the nose. `duration` is 0.45 s, `progress` 0 to 1 for 360 degrees |
| Raw flip | `kart.flip` (0 none, 1 front, 2 back, 3 left, 4 right), `kart.flipTime` (0 to 26 ticks) |
| What is below, for a shadow | `groundBelow(world.arena, x, y, z)` in `relief.ts`: height of the floor, deck, roof, barrier or rock straight below |

`kart.yaw` never includes the flip. Weapons, camera and aim use `yaw`. The 360 degrees are for the view only.

Events, each delivered once per page:

- `{ type: 'jump', fighter, second, x, y, z }`: `second` is false off the ground, true for a double jump.
- `{ type: 'flip', fighter, flip, x, y, z }`: `flip` is the kind above. A flip does not also send `jump`.
- `{ type: 'land', fighter, speed, x, y, z }`: `speed` is how fast it met the ground, in m/s, and is never 0. On a flat floor: jump 8, jump and flip 10, double jump 12. Falling off the ship: 16, or 18 after a jump. Falls send it too.

`combatView.afterTick` already reacts to `air` going from 1 to 0 (`view.kart.hit`, `chase.land`). Use that or `land`, not both.

**Reset.** A knockout, respawn, practice reset, rematch and parking after a lost line all clear the flip. A landing cuts a flip short with `progress` below 1, so ease the rest out. On a flat floor a flip always completes. After the last tick `flipOf` is `null`: treat that as 360 degrees, not as a jump back to 0. A rival's flip can first be seen with `progress` already above 0, and a late joiner sees one midway without an event.

## Rules

| | Air time | Highest | |
| --- | --- | --- | --- |
| Jump | 0.73 s | 1.49 m | 8.1 m/s upwards |
| Jump, second jump at the top | 1.25 s | 2.98 m | 8.1 m/s again |
| Jump, flip at the top | 1.02 s | 2.06 m | 6 m/s in its direction, and at least 5 m/s upwards so the turn can finish |

- One action in the air, also after driving off a ledge. Only the floor, the deck, the ramps and low container roofs give it back.
- A flip brings a kart to 26 m/s at most. One already faster keeps its speed but gains none. After landing, extra speed eases off over up to 0.6 s.
- Diagonals: the newest direction key wins. On the same tick, A or D beats W or S, and S beats W. **W is a direction**, so a plain double jump means letting go of W.
- A press during the 0.2 s cooldown is ignored, not saved up. Q held through a knockout, a menu or a lost line has to be let go first.
- Jumping loses a drift. There is no thrust, fuel recovery or pad pickup in the air. The tank waits, a free drift boost runs on, and heat and lockout count down as usual. Emergency thrust ends for good. A held E starts the rocket again on landing.

Numbers are in `JUMP` and `FLIP` (`tuning.ts`), and `COMBAT`, `LANDMINE` and `FLAMETHROWER` (`combat/config.ts`).

## Surfaces

`roofOf(solid)` in `map.ts`. `land` is ground. `slide` holds a kart up and moves it off at 5 m/s, with no jump back. `sky` blocks at any height, and nothing is drawn above the real top.

| | Top | Kind |
| --- | --- | --- |
| Depot: single containers | 2.6 m | `land`. Needs both jumps |
| Depot: stacked containers | 5.2 m | `sky` |
| Depot: barriers, wooden crates | 0.9, 1.2, 1.5 m | `slide`, can be jumped |
| Depot: outer walls, gantry legs, shed pillars | 1, 11, 7 m | `sky` |
| Depot: hanging container, dispatch canopy | underside 6.3, 6.9 m | ceiling. Only reached from a container roof |
| Bay: deck, ramps | up to 5.88 m | `land` |
| Bay: underside of the deck | 5.04 m | ceiling. Wheels stop at 2.64 m |
| Bay: ribs at the ends of the underpass | underside 2.1, 3.3 m | ceiling for jumps only |
| Bay: rails | 1.1 m above the deck | `slide`, can be jumped |
| Bay: reefs | 2.94 m | `slide` |
| Bay: landmarks, shore wall | 7.7, 1.2 m | `sky` |
| Bay: masts on the rails | | solid from the deck up |

A kart is 2.4 m tall for ceilings, the same for every body and driver. No drawn geometry or shot cover changed. The only new shapes are the two Depot ceilings and the masts, which only karts in the air touch (`airspace`).

## Weapons

| | Now |
| --- | --- |
| Rocket, machine gun, grenade | Hit from 0.3 m below the wheels to 1.7 m above. A rocket from the ground passes under wheels above 1.05 m, about 0.4 s of a jump |
| Mine | Not set off by wheels 0.75 m or more above it. Dropped in the air, it falls to what is below |
| Burning floor | Lights wheels up to 0.75 m above it |
| Flames | 0.5 m thick each way at the nozzle, plus 5 cm per metre |
| Bat | Karts within 1.7 m of height, as before |
| Horn | Spreads up and down at 45 degrees on both maps, not only the Bay |
| Blasts, shield | Already used distance in 3D and cover. Unchanged |

Fired in the air, shots leave level from the kart's real height. On the Bay, a rocket fired less than 0.6 m up drops to ground height, by the old rule for ramps. A grenade also takes on the kart's upward speed, so one thrown on takeoff goes very high.

## Network

Q is bit 7, so **the control byte is now full**. The ground slam (F) in Build 06 needs a second byte. State is 6 bytes more per kart per snapshot. A press that reaches the server late still counts once, with its direction.

## Choices to review

- **Jumping uphill.** At exactly 8.1 m/s, a boosted kart climbing a ramp clears it by 7 cm. `JUMP.climb` 0.5 adds half the climbing speed: 0.75 m or more of clearance at 22 m/s and 0.5 m at 33 m/s, but up to 2.9 m above takeoff. Set it to 0 for the same height everywhere.
- **Jumping the ship's rails** is a new way off the deck.
- Two karts still touch up to 1.7 m of height apart, so clearing a rival takes a double jump.

## Tests

- Type check: pass.
- Focused unit tests: 330 pass, in 18 files. New: `tests/jump.test.ts`, `tests/combat/jump.test.ts`. They include 60 random drivers per map for 15 s each, and eight karts jumping and firing everything for a minute per map. Nobody left the arena or got stuck.
- Focused network tests: 87 pass, in 8 files. New: `tests/net/jump.test.ts`, with two pages at 0, 100 and 200 ms.
- Without Q, 238,761 random driving ticks on the ground matched `117989f` exactly. This ran before the last change, to uphill jumps and landing speed, which only affects karts that jump or land.
- `tests/net/ramLines.test.ts` failed once on Depot 07 ("overheated on both screens") and passed 4 reruns. The same test failed 1 of 4 runs on `117989f`, so it was unreliable before.
- Changed tests: `input.test.ts` (Q is a control), `specials.test.ts` (Q flag after a respawn).
- **Not run:** the full suites, the production build and any browser test. No person has played it.

## Files

- New: `src/shared/jump.ts` and the three test files
- Physics: `kart.ts`, `relief.ts`, `map.ts`, `tuning.ts`, `arenas/bellshot/layout.ts`
- Combat: `combat/{config,contacts,damage,fire,projectiles,sweep,types,world}.ts`, `combat/weapons/{bat,flamethrower,horn,landmine,machineGun}.ts`
- Network and input: `net/{codec,config,rules}.ts`, `server/room.ts`, `client/net/predictor.ts`, `client/input.ts`

## Left for integration

1. `chaseCamera.ts` follows height only where `map.relief` exists, so on Depot 07 the camera needs to follow jumps and container roofs. This belongs to presentation.
2. Wire `jump`, `flip` and `land` to effects and sound, and add Q to the controls help and README.
3. Run the build and the affected browser tests, then update `PROGRESS.md`.
