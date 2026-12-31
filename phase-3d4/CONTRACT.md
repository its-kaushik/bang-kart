# Phase 3D.4 · State, events and helpers for the presentation

From the rules worktree (`kart-3d04-rules`, on `d451a94`). Names are final unless RULES-HANDOFF.md says otherwise.
Weapon ids `ruko` (power 1, cue key `freeze`) and `paisa` (power 4, cue key `double`) are appended to `WeaponId` in that order: numbers 15 and 16.
Ticks are 1/60 s. Metres, radians, m/s. `PROTOCOL` is 13. Numbers are `RUKO` and `PAISA` in `combat/config.ts`.
`until` is the world tick **on which** something ends. Time left is `(until - world.tick) / 60`. On that tick the end always wins over a key.

## Controls

Fire only. The client sends nothing new.

| Item | Press | What happens |
| --- | --- | --- |
| `ruko` | 1st press | Field opens for 5 s. Letting go does nothing |
| | Fresh press, up in under 15 ticks | Oldest shot leaves, on key-up. The field stays |
| | Fresh press, 15 ticks | Everything leaves **as the 15th tick is reached**, not on key-up. The item ends |
| | Either, with nothing held | Nothing. The field stays. A long press is used up: let go and press again |
| | Time runs out | Everything leaves together. With nothing held it just ends |
| | Menu, blur, lost line | The press is dropped, nothing leaves, the clock goes on |
| `paisa` | 1st press | Armed. Further presses do nothing until a real crate is collected |
| Prize, undecided | Nothing | Stays safe for ever |
| | Up in under 300 ticks | ×2 banked, on key-up |
| | 300 ticks | The server draws, once |
| | Menu, blur, lost line while holding | ×2 banked |
| Prize, decided | Fresh press | The weapon, as usual. A key still down from the gamble or from the copy before does nothing |

## Ruko Zara, Sabar Karo

```ts
fighter.ruko: Ruko | null
Ruko     { id, until, held, shots: HeldShot[] }   // shots[0] is the oldest and goes first. At most RUKO.capacity (8)
// held: ticks of the press so far. 0 not pressed, 255 a long press that found nothing
HeldShot { id, kind, from, age, speed, launch, bomb? }
// id: the same as in flight, before and after. kind: 'rocket' | 'grenade' | 'controlUday' | 'bomb'
// from: fighter who first fired it. age: ticks flown, standing still. bomb: { strike, index }
```

A held shot is **not** in `world.projectiles`. It is in exactly one of the two, under one id. Positions in the trailing line are yours to work out from the index.

```ts
projectile.freed?: number   // world tick on which a Ruko let it go. Present = has been held once, and cannot be again
projectile.from?: number    // who first fired it, once it belongs to somebody else (bat, horn or Ruko)
projectile.owner            // whoever let it go. Gets the credit
```

Helpers in `combat/ruko.ts`. They change nothing:

| Call | Gives |
| --- | --- |
| `rukoLeft(world, f)` | Seconds left, 0 when off. Tick faster below `RUKO.warning` (1 s) |
| `volleyShare(f)` | 0 to 1 towards the volley. 0 for a used-up press |
| `shotLeft(held)` | Seconds of flight or fuse it still has. **A grenade low on fuse goes off close to whoever lets it go** |
| `catchable(world, f, p)` | This flying shot would be caught by this kart if it came near: for highlighting. False when the queue is full |

The field is a sphere of `RUKO.radius` (6 m) around `kart.y + COMBAT.bodyHeight`.

## Bombs on their own

A caught bomb leaves its strike at once: `strikeView` no longer lists it, before or after its release, and the strike may end without it.
Once let go it is an ordinary turned bomb (`bomb.turned`, `freed`) with a marker of its own:

```ts
looseMarks(world): LooseMark[]                                  // combat/airstrike.ts
LooseMark { id, strike, index, owner, x, y, z, ticks }          // (x, y, z) on the ground, ticks until it lands. id is the bomb's
```

Draw those next to `strikeView`. Both can be there at the same time for bombs of one strike, never for the same bomb.

## Paisa Double

```ts
fighter.stack: Stack | null
Stack { id, stage, copies, full, held, lock }
```

| Field | Meaning |
| --- | --- |
| `id` | The investment. Given when Paisa is armed, kept to the last copy |
| `stage` | `'armed'`: `weapon` is `paisa`, `ammo` 0, waiting for a crate. `'offer'`: `weapon` is the prize, not decided, cannot be fired. `'kept'`: decided |
| `copies` | Complete uses left, **with the one in the slot**. 0 armed, 2 on offer, then 4 or 2 down to 1. The stack is null after the last |
| `full` | Starting `ammo` of one copy. `fighter.ammo` is what is left of this one |
| `held` | Ticks of the gamble so far, up to 300. Only on offer |
| `lock` | The key has to come up before it counts for the weapon |

| Call in `combat/paisa.ts` | Gives |
| --- | --- |
| `riskShare(f)` | 0 to 1 of the hold. Stays at 1 online until the server has drawn |
| `riskLeft(f)` | Seconds still to hold |
| `copiesLeft(f)` | `stack.copies` for a decided or offered prize, else 1 for any weapon, 0 for none |
| `strikeWaits(world, f)` | A stacked Airstrike cannot be aimed yet, because this player's last run is not over |
| `PAISA.odds` | `[['jackpot', 0.4], ['safe', 0.3], ['scammed', 0.2], ['bankrupt', 0.1]]` |

A short tap also counts up `held`, so show the gamble only from about 0.2 s.

## Events

| Event | When |
| --- | --- |
| `activate { fighter, weapon }` | Voice line. Once for `ruko`, once for `paisa` as it is armed, once for the prize on its first use. **Never again for further copies** |
| `fire { fighter, weapon: 'ruko', shot }` | Field opened. `shot` is `ruko.id` |
| `fire { fighter, weapon: 'paisa', shot }` | Armed. `shot` is `stack.id` |
| `rukoCatch { use, fighter, shot, kind, owner, count, x, y, z }` | A shot was taken out of the air there. Stop its sound. `count` includes it. `owner` had it until now |
| `rukoRelease { use, fighter, mode, shots, x, y, z }` | `mode` is `one`, `all` or `auto`. `shots` are ids, oldest first. Exactly one `all` or `auto` per finished use. `auto` with no shots is a harmless end. No `fire` comes for these shots |
| `pickup { pickup, fighter, weapon }` | As ever. For an armed kart `weapon` is the prize |
| `paisaPrize { investment, fighter, weapon, copies }` | Right after that `pickup` |
| `paisaBank { investment, fighter, weapon, copies, cancelled }` | ×2 kept by letting go. `cancelled` when the keys were taken away |
| `paisaResult { investment, fighter, weapon, outcome, copies }` | `jackpot` 4, `safe` 2, `scammed` 0, `bankrupt` 0. Never with a `paisaBank` for the same investment |
| `copyNext { investment, fighter, weapon, copies }` | One copy is used up and the next is in the slot. Instead of `weaponEmpty`, which comes after the last |
| `explosion { source }` | Now also for a rocket or grenade that a Ruko let go. `source` is its id |

`bankrupt` is followed in the same tick by one `damage` and one `ko`, with the kart as its own attacker and weapon `paisa`. There is no `explosion` event: nobody else is touched.
A returned shot keeps its own weapon in `damage`, `ko` and `explosion` (`rocket`, `grenade`, `airstrike`), with the kart that let it go as attacker.

## Online

- Shown at once on the player's own page: `fire`, `activate`, `pickup`, `rukoCatch`, `rukoRelease` with shots in it, `paisaBank`. The rest comes from the server. Nothing is repeated after a correction.
- `paisaResult` always comes from the server, about a round trip after `riskShare` reaches 1.
- An armed kart that wins a crate already known to hold Paisa sees its prize a round trip later.
- Someone who joins or reconnects gets `ruko`, `stack`, `freed` and `from` as they are, with the real deadlines and no old events.

## Order within a tick

1. Everyone drives, bumps and is thrown.
2. Fire: Ruko ends or lets go, gambles are settled, bats and horns act.
3. Bombs that are due are let go of.
4. Fields catch: earliest contact, then the lower kart id. A shot that meets cover or another kart first is not caught.
5. Everything left flies. Damage settles. Crates are collected.
