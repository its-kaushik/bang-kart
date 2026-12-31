# Phase 3D.1 · Legendary Chappal and Pass the Parcel · Rules and networking handoff

Branch `feature/phase-3d-01-rules`, worktree `kart-3d01-rules`, based on `4d99730`. Nothing is committed, pushed or deployed. Not played by a person, not owner-approved. `PROTOCOL` is now 10, so deploy client and server together.

**Do not run this branch's client by itself.** With either weapon in play the current `combatView.ts` fails, because it looks for a mesh for every projectile. See "Left to integrate".

## Interface

State, helpers and events with their payloads are in [CONTRACT.md](CONTRACT.md), and are final. Types are in `src/shared/combat/types.ts`.

- `WeaponId` gains `chappal` (power 2) and `parcel` (power 3), at the end of the list. All ten have odds 1, so 10% each.
- Control byte unchanged. Space does everything.

## Rules decided here

The brief left these open. The first four are worth a look in the playtest.

1. **The chappal keeps pace with its thrower.** 28 m/s is on top of the kart's forward speed, like the grenade, and it returns at 28 m/s relative to the kart. Otherwise a boosting kart (33 m/s) outruns its own throw. Out and back takes about a second at any speed.
2. **One try per throw.** A press on the way back but before the last 0.25 s spoils the catch, so hammering Space does not work. Presses on the way out are ignored.
3. **Gold comes back, cannot be caught and does not hurt its thrower.** The item is spent when it arrives.
4. ~~A disconnected kart with a parcel stays on the track until it is gone.~~ **Changed at integration**, as `PHASE_3D.md` asks: after the usual 3 s the kart is taken off and the parcel is dropped where it was, with the same fuse and credit. It cannot be passed again, and does not come back with its carrier.
5. A normal chappal turns back at the first rival it hits, and passes through others on the way home. Each is hit once per throw.
6. It never arrives sooner than 0.35 s after turning, so a throw at a near wall can still be caught.
7. A blocked return waits at the wall and can still get home if the way clears. After 2.5 s it is lost, without damage. It cannot be caught through a wall.
8. Bat and horn both turn a chappal once. It then flies straight, for its new owner, and neither can turn it again. The thrower's slot is freed.
9. A bat or horn also turns a parcel in flight, by the rocket's rules. A parcel already on a kart is not affected.
10. A pass needs a new contact at 2 m/s or more, from the side or from above, with nothing solid between. An active shield, spawn protection or a parcel of their own refuses it. So does a team-mate among practice rivals.
11. A dropped parcel falls to the ground below, keeps its fuse and credit, and cannot be picked up.

## Tuning (`combat/config.ts`)

| `CHAPPAL` | | `PARCEL` | |
| --- | --- | --- | --- |
| Speed, range | 28 m/s, 14 m | Speed, life | 42 m/s, 3 s (rocket's) |
| Growth per catch | 8% size and speed, up to 1.4x | Fuse | 8 s |
| Damage | 30, +10 a catch, up to 70 | Lock after moving | 0.35 s |
| Gold | after 5 catches, 100 | Separation before going back | 3 m |
| Catch window | 0.25 s (15 ticks) | Slowest contact | 2 m/s |
| Shortest return | 0.35 s | Carrier damage | 100 |
| Life | 2.5 s | Blast | grenade's: 100, full to 2 m, none at 6 m |
| Self-damage | 20 | | |
| Pause after a catch | 0.2 s | | |

## Network

- Projectile kinds 2 (chappal) and 3 (parcel) follow rocket 0 and grenade 1, whose bytes are unchanged. A chappal adds 9 bytes, and 4 for each kart it has hit.
- One byte per snapshot for the number of parcels. Each parcel is 26 bytes, and 12 more once on the ground.
- One more byte for a kart that has a chappal in its slot (`catches`).
- **Prediction.** A browser guesses its own throw, catch and miss, and every explosion. Sticking, passing, dropping and damage are only ever the server's word, so a parcel never flickers between karts.
- **Late join, reconnect, rematch.** Everything needed is in the snapshot. Events are not repeated, so no old voice line plays. A new match starts with a new world.

## Bots

Room bots and practice rivals collect and fire both. When carrying a parcel, even empty-handed, they drive at the nearest rival who can take it. Room bots catch as often as their `alert` skill allows: easy rarely, hard mostly. Hard practice rivals try every catch, easy ones none. They do not flee from a carrier.

## Files

New: `combat/chappal.ts`, `combat/parcels.ts`, `combat/weapons/chappal.ts`, `combat/weapons/parcel.ts`, `tests/combat/chappal.test.ts`, `tests/combat/parcel.test.ts`, `tests/net/meme.test.ts`.

Changed in `src/shared/combat`: `config`, `types`, `world`, `projectiles`, `sweep` (`meetsBody` moved here), `dodge` (import only), `damage`, `deflect`, `practice`, `sparring`, `weapons/{index,bat,horn}`. Also `shared/bots/bot.ts`, `shared/net/{codec,config}.ts`, `server/room.ts`, `client/net/predictor.ts`.

Changed tests: `tests/combat/boost.test.ts` (ten weapons; with fire held down the chappal costs its thrower 20), `tests/net/basics.test.ts` (ten karts, and a size limit per kart), `tests/bots.test.ts`.

## Left to integrate

1. **`icons.ts` and `models.ts`** need entries for both ids. These two are the only type errors here. The presentation branch has edits to both.
2. **`combatView.ts`, the projectile loop (about line 723)** must skip or draw `chappal` and `parcel`. Everything that is not a rocket is now taken for a grenade, and the missing mesh throws.
3. **`src/client/meme/view.ts`** (presentation branch): fill in `readMeme`, `readHeld` and `readMemeNews` from the contract. `size` is `sizeOf(catches)`, `arrives` is `ticks / 60` and `open` is `open` from `catchTiming`, `left` is `secondsLeft`.
4. **`practiceMatch.ts`, `danger()`** would call either one a rocket.
5. **`main.ts`** number keys: 9 gives the chappal by the existing rule. The parcel is tenth and needs a key, because 0 empties the slot.
6. **`tests/audio/audio.test.ts`** fails on this branch alone, because it expects three voice lines. The presentation branch's version fits. Take that one.
7. Help texts, and `PROGRESS.md`.

## Checks

Run on this branch, all passing: `tests/combat/*`, `tests/bots`, `tests/drift`, `tests/bellshot`, `tests/geometry`, `tests/flight`, `tests/balance`, and `tests/net/{meme,basics,ram,reconnect,bots,match,loadouts}`. The shared and server type checks pass.

`tests/net/meme.test.ts` runs two real clients and a latecomer at 0 and 150 ms: one catch, one pass in the last moments, one bang, and the same score for all.

Not run: the full suite, the build, anything in a browser, and performance. Not judged by a person: feel, and whether the catch is discovered.
