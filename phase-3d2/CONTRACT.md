# Phase 3D.2 · State, events and targeting API for the presentation

From the rules worktree (`kart-3d02-rules`, based on `d97b415`). Names are final unless RULES-HANDOFF.md says otherwise.
Weapon ids `controlUday` (power 12, cue key `control`) and `airstrike` (power 7, cue key `strike`) are appended to `WeaponId` in that order.
Ticks are 1/60 s. Metres, radians. `PROTOCOL` is 11. Numbers are `CONTROL` and `AIRSTRIKE` in `combat/config.ts`.

## Control Uday

```ts
// Projectile.kind gains 'controlUday'. It flies straight: draw the spiral around (x, y, z).
fighter.control: {                 // null for almost everyone
  id: number;                      // same as the shot that hit. Seeds the fake crates
  attacker: number;
  until: number;                   // last world.tick with steering reversed
  x: number; y: number; z: number; yaw: number;   // where the victim was hit
  popped: number;                  // one bit per fake crate already driven through
} | null
```

It stays on the fighter for the two seconds of immunity after `until`, so do not test it for null. Helpers in `combat/control.ts`:

- `reversedLeft(world, f)`: seconds of reversed steering left, 0 when normal. Banner, countdown and question mark follow this.
- `decoysOf(world.arena, f.control)`: `{ index, x, y, z }[]`, 0 to 2 fake crates, the same every call. y is the ground.
- `decoysLeft(world, f)`: the same without popped ones, and empty once steering is normal. **Only draw these for the local player.**

Do not invert anything in the client. `CombatInput.steer` stays raw everywhere, `predictor.inputs` included.

## Airstrike: aiming

Aiming is part of the simulation, driven by the fire bit. There are no aim events: follow the state.

```ts
fighter.aim: { held: number; yaw: number } | null   // ticks since the fresh press. yaw only counts once aiming
fighter.aims: number                                // the token of the current or last aim
```

- `isAiming(f)`: the overhead view is open (Space held for 0.2 s). Turns false by itself on confirm, release, five seconds, KO, respawn, lost connection or an emptied slot. Show the chase camera whenever it is false.
- `aimLeft(f)`: seconds left to aim.
- `f.aim.yaw`: the fixed run direction, taken as aiming opened.

**Confirm** by setting `strike` on the `CombatInput` of the tick on which Space is let go, with `fire: false`:

```ts
input.strike = strikeOrder(world, me, x, z);   // { token, x, z, yaw } or null when it is not legal or nobody is aiming
```

`Keyboard` does this. It has what `AimKeys` in `client/tricks/aim.ts` asks for: `arrows`, `dropFire()` and `order(x, z)`. After `order`, `keyboard.read(world, me)` carries the `strike` until `ticked()`, and focus loss or a menu takes it back. Both arguments are needed. Online passes them and sends the order. Practice in `main.ts` still has to pass them.

**Cancel** by sending `fire: false` without a `strike`. That covers Escape, blur, a menu and an illegal target. After an Escape with Space still down, keep `fire` false until a fresh press. A release alone never fires, so a blur cannot either.

Arrow keys: set `keyboard.arrows = false` while `isAiming`, and `true` afterwards. A held one has to be pressed again after either change.

Surface queries in `combat/airstrike.ts`. All take `world.arena`, change nothing and give the simulation's own answer:

| Call | Gives |
| --- | --- |
| `aimStart(arena, kart, yaw)` | Where the reticle starts: 12 m ahead, on a legal point |
| `isLegal(arena, x, z)` | Inside the perimeter, and finite |
| `toLegal(arena, x, z)` | The point itself, or the nearest legal one towards the middle of the map |
| `strikeMarks(arena, { x, z, yaw })` | `{ index, x, y, z }[]`, legal impacts only, in order. y is the surface: a roof, the deck or the floor |

Lane: `AIRSTRIKE.length` x `AIRSTRIKE.width`, centred on (x, z), running towards (sin yaw, cos yaw). Splash reaches `AIRSTRIKE.blast.radius` past the first and last mark.

## Airstrike: the run

```ts
world.strikes: { id: number; owner: number; at: number; x: number; z: number; yaw: number }[]
// at: world.tick at which it was accepted. Bomb i (0 to 7) has the projectile id  strike.id + 1 + i.
projectile.kind === 'bomb'; projectile.bomb: { strike: number; index: number; turned: boolean }
```

- `strikeView(world, strike)`: the markers still to come, `{ index, id, x, y, z, falling, ticks }[]`. `ticks` is until it lands. A redirected bomb reports its new landing place. A bomb that has gone off is left out.
- `threatTo(world, f)`: `{ strike, ticks } | null`. The kart, the caller included, is where a blast would reach it, and in how many ticks. Null under a solid roof or behind cover.
- `releaseTick(strike, i)`: when bomb i enters the simulation, at `dropHeight(arena)` metres, falling straight down at `AIRSTRIKE.fall` m/s. The first is two seconds after `at`. Draw the jet, and anything above that height, from this.

A strike stays in the list until its last bomb is gone. A late joiner gets it from the snapshot, without events.

## Events

| Event | When |
| --- | --- |
| `{ type: 'activate', fighter, weapon }` | The voice line. Control: on firing. Airstrike: only once the server has accepted |
| `{ type: 'fire', fighter, weapon, shot }` | Same moments. `shot` is the projectile id, or the strike id |
| `{ type: 'controlHit', shot, attacker, target, until, x, y, z }` | Steering reversed |
| `{ type: 'controlMiss', shot, fighter, target, reason, x, y, z }` | `solid`, `expired`, `blocked` (shield or protection) or `immune` (already affected). `target` is 0 without a kart |
| `{ type: 'decoyPop', fighter, control, index, x, y, z }` | Puff and laughing face. Online only ever reaches the victim |
| `{ type: 'strikeCall', strike, fighter, at, x, z, yaw }` | Accepted. Start the alarm. Rounded, so take places from `world.strikes` |
| `{ type: 'explosion', weapon: 'airstrike', source, x, y, z, radius }` | One per bomb. `source` is the bomb's id |
| `batHit` / `hornPush` with `target: 'controlUday' \| 'bomb'` and `shot` | Turned round. It now belongs to `fighter` |

There is no event for a bomb's release: its projectile appears. Nothing comes twice after a correction or a reconnect. An accepted strike is never guessed, so its voice, lane and alarm start one round trip after the release.
