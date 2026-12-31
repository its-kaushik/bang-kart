# Phase 3D.3 · State, events and helpers for the presentation

From the rules worktree (`kart-3d03-rules`, on `6f33f06`). Names are final unless RULES-HANDOFF.md says otherwise.
Weapon ids `tow` (power 5, cue key `tow`) and `maaro` (power 9, cue key `absorb`) are appended to `WeaponId` in that order.
Ticks are 1/60 s. Metres, radians, m/s. `PROTOCOL` is 12. Numbers are `TOW` and `MAARO` in `combat/config.ts`.
Every `until` is the world tick **on which** something ends. Time left is `(until - world.tick) / 60`. On that tick the end always wins over a key.

## Controls

Both are fire only. `CombatInput` needs nothing new from the client.

| Item | Press | What happens |
| --- | --- | --- |
| `tow` | 1st press | Hook leaves. Ignored, and not spent, while you are on a cable yourself |
| | Press while the hook flies | Nothing |
| | Press once latched | Fling |
| `maaro` | 1st press | Window opens. Letting go does nothing |
| | 2nd press, up in under 15 ticks | Burst, on key-up |
| | 2nd press, up after 15 ticks or more | Blast, on key-up |
| | Menu, blur, lost line | The second press is dropped. Nothing fires. A key still held does not count again until it was up |

The slot stays occupied (`fighter.weapon` is `tow` or `maaro`, `ammo` 0) until the item is finished, then `weaponEmpty`.

## Delhi Traffic Police

```ts
projectile.kind === 'hook'       // straight along the nose, pitch included in the air. Draw the cable from its owner to (x, y, z)
world.tows: { id, owner, target, at, until, from }[]   // one per cable. id is the hook's id
fighter.flung: { tow, by, until } | null               // thrown, and can still hurt somebody
fighter.towRest: number                                // ticks during which no hook takes hold
```

Helpers in `combat/tow.ts`. They change nothing:

| Call | Gives |
| --- | --- |
| `towOf(world, f)` | `{ tow, role: 'owner' \| 'target' } \| undefined` |
| `towLeft(world, tow)` | Seconds left |
| `tension(world, tow)` | 0 slack to 1 at full pull. For the cable and its sound |
| `launchOf(arena, ownerKart, targetKart)` | `{ vx, vy, vz, speed, swing }`. The simulation throws with exactly this. `swing` is 0 to 1 |
| `flingPath(world, tow, path)` | Fills your `{ x, y, z }[]` with evenly spaced points of the flight, wheels height. Returns `{ launch, end: 'landed' \| 'solid' \| 'spent', seconds }`. Same mover as the simulation, for a driver who does nothing |

Owner's arrow: from the target along `launchOf`, as long as `flingPath`. **Only for the owner.** The cable runs between the two karts at `COMBAT.bodyHeight`.
While latched, the tension sound follows `world.tows`. Stop it when the entry is gone: no event is needed for that.

On level ground a throw is in the air for 0.55 s (6 m/s up, raised from 3 at integration), so it lands 8.8 to 16.5 m on and is harmless from there. The 0.7 s only run out off ramps, decks and jumps.

## Maaro Mujhe Maaro

```ts
fighter.absorb: { id, until, charge, held } | null
// charge 0 to MAARO.most. held: ticks of the second press, 0 when not pressed
```

Helpers in `combat/maaro.ts`:

| Call | Gives |
| --- | --- |
| `absorbLeft(world, f)` | Seconds left, 0 when off. Warn below `MAARO.warning` |
| `chargeShare(f)` | 0 to 1 |
| `holdShare(f)` | 0 to 1 towards the threshold. At 1, letting go fires the blast |
| `aimsBlast(f)` | `holdShare` has reached 1. Rivals may see this as a tell |
| `blastPath(world, f)` | `{ x, y, z, tx, ty, tz, target, solid }`, the beam as it would go now. **Only for the owner's guide** |

## Events

| Event | When |
| --- | --- |
| `activate { fighter, weapon }` | The voice line, once per use. `tow`: hook fired. `maaro`: window opened |
| `fire { fighter, weapon, shot }` | Same moments. `shot` is the hook's id, or `absorb.id` |
| `towLatch { tow, fighter, target, until, x, y, z }` | Took hold. `fighter` is always the towing kart |
| `towMiss { shot, fighter, target, reason, x, y, z }` | `solid`, `expired`, `blocked`, `immune`, `busy` or `swatted` |
| `towFling { tow, fighter, target, x, y, z, vx, vy, vz }` | Thrown by hand. No `towEnd` follows |
| `towEnd { tow, fighter, target, reason, x, y, z }` | Safe release: `timeout`. Snap: `cut`, `stretched`, `shield`, `horn`. Quiet: `lost` |
| `towHit { tow, fighter, thrown, target, speed, x, y, z }` | A thrown kart hit a third one. At most once per throw |
| `absorb { target, attacker, weapon, amount, charge, x, z }` | Damage taken in. `charge` is the new total, 100 is full. Online, a stream from one source is joined into one |
| `maaroRelease { use, fighter, mode, auto, charge, target, solid, x, y, z, tx, ty, tz }` | `mode` is `fizzle`, `burst` or `blast`. Exactly one per use. `burst` reaches `MAARO.burst.radius` |
| `batHit` / `hornPush` with `target: 'hook'` and `shot` | The hook was knocked away. A `towMiss` with `swatted` follows |

Harm from a throw is weapon `tow`, and harm from a release is weapon `maaro`, in `damage`, `blocked` and `ko`.

## Online

- Shown at once on the player's own page: `fire`, `activate`, `towFling`, and `maaroRelease` with charge. A `fizzle`, and everything else, comes from the server. Nothing is repeated after a correction.
- The hook stays on the kart it touched until the server answers, so a latch starts one round trip later.
- Someone who joins or reconnects gets `tows`, `absorb` and `flung` with their real deadlines, and no old events.

## Order within a tick

1. Cables pull. Everyone drives.
2. Parcels pass. Thrown karts hit. Karts bump. Thrower and thrown pass through each other while `flung` lasts.
3. Cables that are due, cut or stretched go.
4. Fire: shields, horns and bats act, Maaro goes off. Then throws, for cables that are still there. So a shield raised on the tick of a throw wins.
5. Shots and hooks fly. Hooks latch by time of impact, then the lower id.
6. Damage settles: shield and protection, then Maaro's charge, then health.
