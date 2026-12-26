# Build 05 · Flight, stunts and perfect dodge · Rules and networking handoff

Branch `feature/phase-3b-05-rules`, worktree `kart-3b05-rules`, based on `62383ff` (Build 04). Nothing is committed, pushed or deployed. Not played by a person, not owner-approved. `PROTOCOL` is now 6, so deploy client and server together.

## Interface

State on `kart` (radians, ticks of 1/60 s). Helpers in `src/shared/flight.ts`.

| Needed | Where |
| --- | --- |
| Attitude | `kart.pitch` (nose up +), `kart.roll` (right side down +), both -PI to PI. Pitch first, then roll about the pitched nose. `kart.yaw` is still the heading |
| Where thrust pushes | `noseOf(kart)`: `[x, y, z]` in the world. Neither roll nor a scripted flip changes it |
| Thrust now | `kart.boosting === 4` (`AIR_THRUST`), or `boostSource(kart) === 'air'` |
| Thrust left in this flight | `kart.airThrust`: 1 to 0. Not the fuel |
| Levels itself | `kart.autoLevel`: 1 (default) or 0 |
| Correction offsets | `predictor.offsets` now also has `pitch` and `roll`. Add them to the attitude, like `yaw` |

Pitch and roll go to 0 on the tick the wheels touch down, so ease them out on screen.

Events, once each, only from the server or practice:

- `{ type: 'stunt', fighter, trick, clean, fuel, x, y, z }`: `trick` is `front`, `back`, `roll` or `double`. One per landing, `fuel` is all of it.
- `{ type: 'dodge', fighter, rocket, fuel, x, y, z }`
- `boostReward` with `reason: 'ko'` now has `air: true` for a knockout scored in the air. Still one event, still 30.

`fuel` is what was really added, so 0 on a full tank.

Setting: practice `player.kart.autoLevel = 0 | 1`, online `connection.setAutoLevel(on)`. Set both. It survives respawns, reconnects and rematches, but nothing saves it between visits yet.

## Rules

**Thrust.** E in the air, without W. 37.5 fuel a second, 2 s per flight, 32 m/s² along the nose. Limits: 33 m/s across, 9 up, 20 down; a faster kart keeps its speed. Only the floor, the deck, ramps and low container roofs give the 2 s back. No emergency thrust, and overheating locks it too.

**Ceiling.** Wheels stop 4.5 m above the highest ground: 7.1 m on Depot 07, 10.4 m on Bellshot Bay. The Depot figure must stay below 7.4 m, the top of the dispatch canopy, or a kart could come down inside it.

**Turning.** S nose up, W nose down (fresh press in the air only), A and D turn, Shift with A or D rolls. Levels gently when let go. Speed never turns with the kart, only thrust does. Weapons still fire level along `yaw`.

**Flips.** Unchanged from Build 04. The keys do nothing else until the flip ends, and the W that aimed a front flip does not dive afterwards.

**Stunts.** Need 0.5 s in the air, 6 m from takeoff to landing, and no more than 46 degrees of tilt on landing. Clean is within 17 degrees. Whole turns by hand or with Q count the same. Swinging to and fro does not add up. A bumped ceiling, knockout, reset or being taken off the track pays nothing.

**Airborne elimination.** The scorer is off the ground when the knockout lands, wherever the shot was fired from.

**Perfect dodge.** On the jump or flip, a copy of the kart without it is run for 0.25 s against the rocket. Only if that copy is hit does the dodge count. It pays once the rocket is past and at least 4 m away, or has burst without hurting the kart. Server only, never predicted.

Numbers are in `FLIGHT` and `STUNT` (`tuning.ts`), and `ADRENALINE` and `DODGE` (`combat/config.ts`).

## Network

No new input bits: every control is an existing key with a new meaning in the air. One byte more per kart per snapshot, and 42 more while it is in the air. Levelling is a message (`autoLevel`), not a control. Build 06 still needs a second control byte for F.

## To judge in a playtest

- **Dodge timing.** A standing kart shot from 30 m behind has 5 ticks, about 0.08 s, in which a jump pays. Earlier jumps still avoid the rocket but pay nothing, because it was more than 0.25 s away. Later ones are hit, because the wheels need 0.17 s to clear it. A longer `DODGE.window` makes it easier.
- **Flips are now profitable.** A jump and a clean flip cost nothing and pay 10 to 15 fuel about every 1.2 s of driving, against 5 a second from ordinary recovery. This follows the values asked for, but may make everyone hop. `ADRENALINE.stunt` is the number to lower.
- **Boosted jumps now burn fuel.** E held from the ground carries on through the air at 37.5 a second.
- **Invisible walls.** Stacked containers, landmarks and outer walls still stop a kart at any height, as in Build 04. A kart can now fly high enough to notice.
- **Flying into a rival is an ordinary bump**, even with thrust. Aerial ramming is Build 06.

## Tests

- Type check: pass, client included.
- Focused unit and combat tests: 439 pass. New: `tests/flight.test.ts`, `tests/combat/flight.test.ts`. They include 80 random pilots per map for 15 s each with a full tank: none left the arena, passed the ceiling or failed to come down.
- Focused network tests: 91 pass in 7 files. New: `tests/net/flight.test.ts`, with two pages at 0, 100 and 200 ms.
- Changed tests: 4 in `boost.test.ts` and `jump.test.ts` that expected E to do nothing in the air. They now let go of E.
- **Not run:** the full suites, `tests/net/ramLines.test.ts`, the production build and any browser test.

## Files

- New: `src/shared/flight.ts`, `src/shared/combat/dodge.ts`, three test files
- Physics: `kart.ts`, `jump.ts`, `boost.ts`, `relief.ts`, `tuning.ts`
- Combat: `combat/{config,damage,projectiles,ram,rewards,types,world}.ts`
- Network: `net/{codec,config,protocol}.ts`, `server/{room,game}.ts`, `client/net/{predictor,connection}.ts`

## Left for integration

1. Show the `stunt` and `dodge` events. Nothing on screen or in sound reacts to them on this branch.
2. Add a switch for manual control, wire both setters above, and save the choice.
3. Add the flight controls to the help and README.
4. Run the build and the affected browser tests, then update `PROGRESS.md`.
