# Phase 3D.1 · State and events for the presentation

Early contract from the rules worktree (`kart-3d01-rules`). Names below are final unless RULES-HANDOFF.md says otherwise.
Weapon ids `chappal` (power 2) and `parcel` (power 3) are appended to `WeaponId`. Ticks are 1/60 s.

## State

```ts
// Fighter: weapon stays 'chappal' while it flies. ammo 1 = in hand, 0 = in the air.
fighter.catches: number            // 0 to 5. 5 is gold. Only means anything with a chappal in the slot.

// Projectile.kind: 'rocket' | 'grenade' | 'chappal' | 'parcel'. `owner` gets the credit, and changes when batted.
projectile.chappal?: {             // only on kind 'chappal'
  thrower: number;                 // who first threw it, even after a bat
  leg: 0 | 1 | 2;                  // LEG.out, LEG.back, LEG.batted
  catches: number;                 // 5 is gold
  turned: number;                  // age in ticks when it turned back
  fumbled: boolean;                // its thrower pressed too early, so it can no longer be caught
  struck: number[];                // karts already hit by this throw
}

// World
world.parcels: {
  id: number;                      // same id as the shot that stuck
  attacker: number; passer: number;// who fired it, and who gets the credit now
  carrier: number;                 // fighter id, or 0 when it lies at (x, y, z)
  x: number; y: number; z: number; // always filled in. On a kart, the kart's own middle
  due: number;                     // world.tick at which it goes off. Never changes
  lock: number;                    // ticks until it can be passed
  barred: number;                  // who it came from, until they have been apart
  passes: number;
}[];
```

Helpers: `combat/chappal.ts` has `LEG`, `isGold(catches)`, `sizeOf(catches)` (1 to 1.4) and
`catchTiming(world, projectile): { ticks: number; open: boolean } | null` (null unless it is coming back; `open` is "a press now catches").
`combat/parcels.ts` has `carriedBy(world, fighterId)` and `secondsLeft(world, parcel)`. Blast radius: `PARCEL.blast.radius`.

## Events

| Event | When |
| --- | --- |
| `{ type: 'activate', fighter, weapon }` | First use of each pickup only. The voice line |
| `{ type: 'fire', fighter, weapon, shot }` | Every throw or launch. `shot` is the projectile id |
| `{ type: 'chappalHit', shot, attacker, target, catches, x, y, z }` | It met a rival. `damage` or `blocked` for the same hit also comes |
| `{ type: 'chappalCatch', shot, fighter, catches, x, y, z }` | Caught. `catches` includes this one |
| `{ type: 'chappalEnd', shot, fighter, reason, catches, x, y, z }` | `missed`: struck its thrower. `lost`: blocked or timed out. `spent`: gold or a batted one is finished |
| `batHit` / `hornPush` with `target: 'chappal' \| 'parcel'` and `shot` | Turned round. It now belongs to `fighter` |
| `{ type: 'parcelStick', parcel, attacker, target, due, x, y, z }` | Stuck to its first victim |
| `{ type: 'parcelMiss', parcel, fighter, reason, x, y, z }` | `solid`, `expired`, or `refused` (shield, protection, already carrying) |
| `{ type: 'parcelPass', parcel, from, to, passes, x, y, z }` | Moved to another kart |
| `{ type: 'parcelDrop', parcel, fighter, x, y, z }` | Its carrier was knocked out or taken off the track |
| `{ type: 'explosion', weapon: 'parcel', source, x, y, z, radius }` | The bang. `source` is the parcel id |

Online, `fire`, `activate`, your own `chappalCatch`, and `explosion` are shown at once. Everything else waits for the server. Nothing comes twice.
Gold comes back to its thrower like any other, but cannot be caught and does not hurt them.
