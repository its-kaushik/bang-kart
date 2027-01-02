# Phase 3D.6 · State, events and helpers for the presentation

From the rules worktree (`kart-3d06-rules`, on `4651b37`). Names are final unless RULES-HANDOFF.md says otherwise.
Weapon ids `stealth` (power 8, cue key `invisible`) and `decoys` (power 14, cue key `decoy`) are appended after `utha`: numbers 18 and 19. `PROTOCOL` is 15.
Numbers are `STEALTH` and `DECOYS` in `combat/config.ts`. Ticks are 1/60 s. Metres, radians, m/s. `until` is the world tick **on which** something ends. Time left is `(until - world.tick) / 60`.

In the code a clone is a **double**. "Decoy" already means the fake crates of Control Uday (`decoysOf`, `decoyPop`), which have nothing to do with this.

## Who may know what

| | Owner | Attacker | Everyone else |
| --- | --- | --- | --- |
| Mr. India: `activate`, `fire`, `copyNext` | yes | never sent | never sent |
| Hidden kart, driver, hat, shadow, name, health, map marker, off-screen arrow, engine, idle sound, held item | outline only | hide | hide |
| Its tyre marks, dust, spray, sand, boost exhaust, landing dust | show | show | show |
| `dash`, `dashEnd`, `stealthEnd` | yes | yes | yes |
| A real parcel or tow cable on it | show | show | show |
| `split`, `doubleIn`, `doubleHit`, `doublePop`, `splitEnd`, `fake*`, `mockTow` | yes | yes | yes |
| `swap`, `swapDenied`, the selection marker, which kart is real | yes | never sent | never sent |
| `mockKo` | no | only the attacker | never sent |

The server filters events per player. **Practice has no server**, so its wiring must drop what `heardBy(e, me.id)` (`combat/privacy.ts`) refuses, before cues, HUD and effects see it.

**Limit:** this is visual-only at the network layer. Every snapshot still holds the position of hidden karts and says which kart is real, because every browser needs that for collisions and prediction. A modified page could read it.

## Controls

Space only. No new key.

| Press | What happens |
| --- | --- |
| Mr. India, 1st | Hidden for 8 s |
| Fresh press while hidden | The dash is committed, along the nose, pitch included in the air. Cannot be called off |
| Teen Guna, 1st | Split |
| Fresh press with doubles out | One swap with the highlighted double, by a message of its own. `Keyboard.read(world, me)` adds it as `input.swap` |
| Menu, blur, lost line | Never commits or swaps. A dash already committed goes on |

Both keep the slot, with `ammo` 0, until that copy is over. Each further Paisa copy needs a fresh press, and waits 0.5 s.

## Mr. India: `combat/stealth.ts`

```ts
fighter.cloak: Cloak | null
Cloak { id, until, dash: Dash | null }      // id: the use, the same as `shot` in its `fire`
Dash { at, nx, ny, nz, struck }             // at: tick of the press. (nx, ny, nz): locked direction. struck: internal, always 0 between ticks
fighter.stall: number                       // ticks without engine or rocket after a miss. Steering still works
```

| Call | Gives |
| --- | --- |
| `isHidden(world, f)` | Hide this kart from everyone but its driver. False while Utha holds it up. **The only test to use** |
| `cloakLeft(world, f)` | Seconds left. The owner's timer. Flicker for others below `STEALTH.flicker` (1 s) |
| `dashStage(world, f)` | `null`, `'tell'` or `'go'` |
| `dashPath(world, f)` | For the owner's aim guide: `{ x, y, z, tx, ty, tz, blocked }`, where a dash pressed now would start and end against solids. Says nothing about karts |
| `heartbeat(world, me)` | 0 for silence, up to 1 at contact, for the nearest hidden rival within 10 m with nothing solid in between. No direction. Use it for the sound and for the visual cue |

A dash is 0.18 s (11 ticks) of tell, in which the kart rolls on with its heading locked, then up to 12 m at 40 m/s in 18 ticks. The kart stays hidden until it ends. If the 8 s run out on the way it shows, and still finishes.

| Event | When |
| --- | --- |
| `dash { use, fighter, x, y, z, nx, ny, nz }` | Committed. Streak and sharp sound, for everyone |
| `dashEnd { use, fighter, outcome, target, double, x, y, z }` | One per `dash`, unless the driver is knocked out or gone first. `outcome`: `hit`, `shield` (thrown back), `protected`, `clone`, `solid`, `miss`. `target` is the real kart or 0, `double` the clone or 0 |
| `stealthEnd { use, fighter, reason, x, y, z }` | Visible again for good. `timeout`, `dash`, `ko`, `lost`. Once per use |

Harm comes as the usual `damage`, `blocked`, `absorb` and `ko` with weapon `stealth`. `solid` and `miss` are followed by `fighter.stall`. The others are not.
Being lifted is no event: go by `isHidden`. No voice when it hides again.

## Teen Guna Lagaan: `combat/doubles.ts`

```ts
world.splits: Split[]                       // normally empty. Never in world.fighters
Split { id, owner, until, slot, swapped, doubles: Double[] }
Double { id, owner, alive, slot, role, kart: KartState, hp, weapon, input, lifted, tow }
// slot, 0 to 3: a visible body. The real kart is in `split.slot`, each double in its own
// hp: what to show, 0 to 100. weapon: 'rocket', 'grenade' or null, only for show
// tow: { by, until } | null while a hook has it. lifted: id of the Utha lift that holds it (`world.lifts`), or 0
// `Split.waiting` and `Double.mind` exist only on the server and in practice. Do not read them
```

**Bodies and slots.** A swap exchanges poses and slots together. So the body in one slot always moves without a jump, whoever is in it. Key trails, skids, engine sounds and smoothing by `(split.id, slot)` and not by fighter, for the real kart too, or a swap shows. Smoothing offsets are already moved across: `predictor.offsets` holds doubles by their `id`, and `predictor.onShiftDouble` is `onShift` for them.

Draw each double with the owner's body, driver, hat, paint, name and health bar, with its own `hp`. Boost and slides come from `double.kart` as for any kart. There can be fewer than three at first: in a tight place the rest come out later, with `doubleIn`.

| Call | Gives |
| --- | --- |
| `splitOf(world, f)` | The split of this driver, or undefined |
| `splitLeft(world, s)` | Seconds left |
| `swapTarget(world, f)` | For the owner only: `{ double, reason } \| null`, the double nearest to where the nose points. `reason` is null when a press would be accepted, otherwise why not. Null once the swap is used |
| `swapOrder(world, f)` | What a press sends: `{ token, target } \| null` |
| `fakeParcels(world)` | `{ double, parcel }[]`: every double that has to show the owner's live parcel, with the same `due` |

| Event | To | When |
| --- | --- | --- |
| `split { use, fighter, until, x, y, z }` | all | The same burst on all four. Play the voice from here, not from the real kart |
| `doubleIn { use, double, fighter, x, y, z }` | all | One came out late |
| `doubleHit { use, double, fighter, attacker, weapon, amount, hp, x, z }` | all | Show it like `damage` to that driver |
| `doublePop { use, double, fighter, attacker, weapon, reason, x, y, z }` | all | It is gone. `hit`, `dash`, `tow` |
| `mockKo { attacker, fighter, double, weapon, x, y, z }` | attacker | The mock badge. "SCAM HO GAYA" within `DECOYS.mock` (0.5 s) |
| `splitEnd { use, fighter, reason, x, y, z }` | all | Any that are left vanish. `timeout`, `spent` (all popped), `ko`, `lost` |
| `swap { use, fighter, double, x, y, z }` | owner | Done. The place is the new one |
| `swapDenied { use, fighter, double, reason }` | owner | Not spent |

`reason` of a refusal: `gone`, `tethered`, `diving`, `sealed` (a wall, the deck or a ramp is in between), `occupied`, `blocked`.

A pop is never a `ko`, `damage` or `boostReward`, and changes no score, feed, streak or statistic. For the attacker, hold back the confetti until the badge has been seen. A real `ko` at the same time comes first.

## Fake attacks: also in `combat/doubles.ts`

```ts
world.fakes: Fake[]
Fake { id, owner, kind: 'rocket' | 'grenade', x, y, z, vx, vy, vz, age }   // the fields of a projectile
```

Draw them like `world.projectiles` of that kind. They fly by the same rules. A rocket bursts at the first kart or solid in its way, a grenade at the end of its fuse, both without any effect. They pass through doubles.

| Event | When |
| --- | --- |
| `fakePickup { double, fighter, weapon, x, y, z }` | Sound and sparkle. The crate stays |
| `fakeFire { shot, double, fighter, weapon, x, y, z }` | Muzzle flash and sound, like `fire` |
| `fakeEnd { shot, fighter, weapon, reason, x, y, z }` | `burst`: draw it exactly like `explosion` with that weapon's radius. `ruko`: confetti instead, and no `rukoCatch` |

Nothing they do causes damage, a shove, a charge, a dodge, or a mark on a shield.

A hook that meets a double: `mockTow { tow, fighter, double, until, x, y, z }` comes instead of `towLatch`. Draw the cable from `double.tow`. A press or the end pops it. No `towFling`.

## Real weapons and doubles

- Direct hits count for show: rocket, machine gun, flames, chappal and bomb when they touch it, a Maaro blast aimed at it, a slam right on it, a dash. They give `doubleHit`, and `doublePop` at 0.
- Splash, so grenades too, mines, floor fire, burning, a Maaro burst and thrown karts pass it by. Bat, horn and Utha move it, for no reward.
- A parcel gives `parcelMiss` with `refused`, Control Uday `controlMiss` with `immune` and `target` 0. Nothing sticks.
- **Ids:** `maaroRelease.target`, `slamImpact.target` and `chappalHit.target` can be the id of a double. Look it up with `doubleById` (`combat/bodies.ts`) when no fighter has it.

## Order within a tick

1. Splits that are over end. Then swaps, from where everyone stood after the last tick.
2. Everyone drives, or dashes. Then the doubles.
3. Dashes meet the first thing in their way, real or not.
4. Fire. Shields and Maaro raised on this tick still count against a dash.
5. All damage settles together, then the illusions. Two that dash into each other both go.

## For the integrator

- `online.ts`: `predictor.tick(bits, now, input.strike, input.swap)`, and next to `collectStrike()`: `const swap = predictor.collectSwap(); if (swap) p.connection.send('swap', this.match, ...swap);`, before the controls. Add `'swap'` to the names `Connection.send` accepts.
- Practice: pass `keyboard.read(world, me)` on as it is, filter events with `heardBy`, and reset with `world.splits.length = world.fakes.length = 0` wherever the other lists are cleared by hand.
- Shown at once on the player's own page: `fire`, `activate`, `dash`, and `dashEnd` for `solid` and `miss`. `split`, `swap` and every other `dashEnd` come from the server.
- `input.ts` and `predictor.ts` are done. `connection.ts` still needs that one name.
- While someone is away, hiding and doubles run on by the clock, also once their kart is parked. Only a dash under way ends then.
- Joining late or coming back, everything above is in the snapshot with its real deadlines, and no old events come.
