# Phase 3D.5 · State, events and helpers for the presentation

From the rules worktree (`kart-3d05-rules`, on `b28f6e0`). Names are final unless RULES-HANDOFF.md says otherwise.
Weapon id `utha` (power 10, cue key `lift`) is appended to `WeaponId`: number 17. `PROTOCOL` is 14. Numbers are `UTHA` in `combat/config.ts`.
Ticks are 1/60 s. Metres, radians, m/s. `until` is the world tick **on which** something ends. Time left is `(until - world.tick) / 60`.

## Controls

Fire only. The client sends nothing new. F stays unbound.

| Press | What happens |
| --- | --- |
| 1st press | The caster and every rival in reach go up. Reduced gravity for 4 s |
| Fresh press, with room below | The marker is locked. 0.35 s of hanging in the air, then the dive |
| Fresh press, without room below, or on the ground | `slamDenied`. Nothing is spent, try again |
| No press | Ordinary gravity after 4 s. No attack |
| While in somebody else's lift | An `utha` in the slot does nothing and is not spent |
| Menu, blur, lost line | Never locks. A dive already locked goes on |

## State

```ts
world.lifts: Lift[]                    // normally empty
Lift { id, owner, at, until, members: number[], slam: Slam | null }
// id: the use, the same as `shot` in its `fire` event. members: fighter ids with reduced gravity, with the owner
Slam { at, go, x, y, z, struck }
// at: tick it was locked. Hangs up to and including tick `go`, then dives. (x, y, z): the locked point, y is the surface
// struck: the kart it has come down on, or 0. That is paid for at the landing
```

- `fighter.weapon` stays `utha` with `ammo` 0 from the first press until the lift and any committed dive are over.
- A lift past `until` only exists while its dive finishes. By then nobody has reduced gravity.
- A kart is in one lift at a time. Landing does not end it, and later jumps are in reduced gravity too. Nobody is lifted twice by one use.

## Gravity: `combat/lift.ts`

| Call | Gives |
| --- | --- |
| `gravityAt(world, f, tick?)` | Downward pull on this kart in m/s² on that tick: 22, or 8.8 in a lift. Use it instead of `RELIEF.gravity` for anything about one kart. Between ticks, the next one is `world.tick + 1` |
| `liftOf(world, f)` | The lift this kart is in, or undefined |
| `ownLift(world, f)` | The lift this kart called, also while its dive outlasts it |
| `liftLeft(world, l)` | Seconds left, 0 when over |
| `slamLeft(world, l)` | Seconds of warning left once locked, 0 when diving |
| `isDiving(world, l)` | The warning is over |

For `client/air/landingSpot.ts`: pass `gravityAt(world, f, world.tick + 1)` in place of `RELIEF.gravity`. It stays an estimate, and must not be used for the slam.

## Landing: `combat/slam.ts`

```ts
slamSpot(arena, kart): SlamSpot | null
SlamSpot { x, y, z, drop, ticks, ready }
```

Where a slam pressed now would come down. **The server locks exactly this**, with the same swept collisions as the dive itself. Changes nothing.
`y` is the surface. `drop` is the clear height. `ticks` is press to impact. `ready` false means a press is refused: show the marker as unavailable. Null on the ground, or when nothing is reached.
Call it once a frame, for the local caster only, while `ownLift(...)` is there and has no `slam`. Never for rivals: the marker is private until it is locked.

`slamLanding(world, lift): { x, y, z } | null` is for a slam that is locked: where it comes down as things are now, also after a push. Draw every warning there. `slam.x, y, z` stays the locked mark.

The rings are `UTHA.slam.near` (4) and `UTHA.slam.far` (8), on the level of `slam.y`. Both are measured in 3D between wheels, so on level ground they are exact. After a shove the landing can be a little off the marker. The harm is measured from where the kart really lands.

## Events

| Event | When |
| --- | --- |
| `activate { fighter, weapon }` | Voice line. Once per pickup. Never again for further Paisa copies |
| `fire { fighter, weapon: 'utha', shot }` | The lift was called. `shot` is `lift.id` |
| `lift { use, fighter, members, until, x, y, z }` | Who goes up. `members` has the owner too. (x, y, z) is the caster's wheels |
| `slamDenied { use, fighter, x, y, z }` | "NEED CLEARANCE". For the owner's own screen |
| `slamLock { use, fighter, go, x, y, z }` | Locked. The warning starts |
| `slamImpact { use, fighter, target, x, y, z }` | A real landing. The only cue for the large effect. `target` is the kart struck directly, or 0 |
| `slamCancel { use, fighter, reason, x, y, z }` | Locked, but no impact. `ko`, `lost`, `landed` (touched down during the warning), `thrown` (off a tow cable) or `spent`. The place is the caster's |
| `liftEnd { use, fighter, reason, members, x, y, z }` | Everyone still in it has ordinary gravity again. `timeout`, `slam`, `ko` or `lost`. Once per use |

Every `slamLock` is followed by exactly one `slamImpact` or `slamCancel`. After `landed` and `thrown` the lift goes on, and the caster may lock again.
Harm comes as the usual `damage`, `blocked`, `absorb` and `ko` with weapon `utha`. There is no `explosion` event.
An ordinary `land` with speed 30 comes with a slam on ground. Do not play both at full strength.
Between Paisa copies `copyNext` comes instead of `weaponEmpty`.

## Online

- Shown at once on the player's own page: `fire`, `activate`, `slamLock`, `slamDenied`. The rest comes from the server, about a round trip later. In particular `slamImpact`, because a KO may still have cancelled the dive.
- The kart itself moves at once, and so do `world.lifts`. Draw the beam, crown, timer and rings from state, so that a late joiner sees them too. Play sounds from events.
- Someone who joins or reconnects gets `world.lifts` with the real deadlines and no old events. A kart parked after a lost line leaves its lift and is not lifted again.

## Order within a tick

1. Lifts that are due or have lost their owner end.
2. Everyone drives. A committed caster hangs or dives instead.
3. Contacts of a dive are swept, and a landing hits.
4. Fire: slams are locked. Then new lifts are called, lower fighter id first.
5. Shots fly. All damage settles together, so a landing and a fatal hit on the caster in the same tick both count.
