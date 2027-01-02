# Phase 3D.6 · Rules handoff (role B)

Worktree `kart-3d06-rules`, branch `feature/phase-3d-06-rules`, base `4651b37`. Nothing is committed. Names, events and helpers for C and D: `CONTRACT.md`.
Implemented and tested in simulation and over local sockets. Not seen in a browser, not played, not owner-approved.

## Files

New, all untracked, under `src/shared/combat/`: `bodies.ts` (what a direct attack can meet), `cloak.ts` and `stealth.ts` (hiding, dash, heartbeat), `split.ts` and `doubles.ts` (doubles, swap, their driving, fake shots), `privacy.ts` (who may hear what), `weapons/stealth.ts`, `weapons/decoys.ts`.
New tests: `tests/combat/stealth.test.ts`, `tests/combat/doubles.test.ts`, `tests/net/tricksters.test.ts`, `tests/tricksterBots.test.ts`.

| Changed | Why |
| --- | --- |
| `shared/relief.ts` | `dashKart` and `fitsAt`, sharing the ground code of `driveKart` |
| `combat/config.ts`, `types.ts`, `weapons/index.ts` | `STEALTH`, `DECOYS`, state, events, items 18 and 19, odds |
| `combat/world.ts`, `damage.ts` | Tick order, clearing on KO, spawn and reset, hits on doubles kept apart from real damage |
| `sweep`, `projectiles`, `parcels`, `control`, `tow`, `ruko`, `airstrike`, `maaro`, `slam`, weapons `bat`, `horn`, `flamethrower`, `machineGun`, `grenade`, `tow` | Doubles as targets |
| `combat/practice.ts`, `sparring.ts`, `bots/bot.ts`, `bots/squad.ts` | Drivers use both, lose sight of hidden karts, and cannot tell a double |
| `net/config.ts`, `codec.ts`, `rules.ts`, `protocol.ts` | Protocol 15, snapshot data, the `swap` message |
| `server/game.ts`, `server/room.ts` | `swap` checks, events filtered and numbered per player, late presses, parking |
| `client/net/predictor.ts`, `client/input.ts` | Own dash at once, smoothing by body, Space as a swap |

## Tuning

Mr. India: 8 s, flicker 1 s, heartbeat 10 m. Dash: tell 0.18 s, 12 m at 40 m/s, 100 damage, 0.45 s without engine after a miss.
Teen Guna: 3 doubles, 8 s, a swap needs 2.4 m of room, mock KO 0.5 s, hook 1.5 s, at most 2 fake shots each.
Odds: 1 for Mr. India and 2 for the rest, so 1/37 and 2/37 in crates, 1/35 and 2/35 as a prize.
My own numbers, not from the brief: 0.5 s before the next copy, 2.4 m, 1.5 s, 2 shots, and the speeds left after a dash.

## Decisions at the edges

- **Visual-only stealth.** Snapshots still carry the place of hidden karts, their held item and `pickup`, and say which of four is real. A modified page can read that. Accepted for this phase.
- Only direct hits are wasted on doubles. Splash, grenades, mines, floor fire, burns and thrown karts pass them by. Bat, horn and Utha move them.
- Real karts bump each other, and doubles are driven through. So touching one tells it apart, which follows from "no physical shove".
- A swap is refused as `sealed` with a wall, deck or ramp on the line, and as `blocked` also when a mine would go off there. Crates and barriers on the line do not stop it.
- `diving` cannot come up in a match: a dive needs Utha in the slot and doubles need Teen Guna there. It is a safeguard only.
- A swap ends tricks and drift on both sides. Swapping out of the air onto the ground gives the second jump back.
- Away from the game, hiding and doubles run on by the clock, also once the kart is parked. Only a dash under way ends then.
- Practice dummies in a drill dash, but do not swap. Sparring drivers and room bots do both.

## Checks

59 focused files with 983 tests, all passing, run in parts. Not the full suite. `tsconfig.shared` and `tsconfig.server` are clean.

- Dash: miss, shield (also raised on the tick of contact), protection, Maaro, clone, cover, two at once, last tick, air. Over 200 dashes on both maps from many places: none went through a deck, ramp or wall.
- Swap: replayed, wrong driver, cast or match, too old, every reason for refusal, double lost the tick before, live parcel kept. Malformed messages over a socket do nothing.
- Weapons against a double: every one that can meet it, with no reward, feed or damage. The exceptions are shield, Ruko and Paisa, which do not attack. Fake shots do not charge Maaro or enter Ruko.
- Secrecy: only the driver hears of hiding and of a swap, and event numbers show no gap. Short and long absence and late joining find the same end time.
- Drivers: with a hidden kart moved to the other side of the map, bots and practice drivers press exactly the same keys. In plain view they do not. A swap changes nothing in what they press either.
- Two minutes of eight bots per map: 29 dashes (13 hits, 3 on clones, 4 into something solid, 8 misses, 1 with another end), 36 splits, 32 swaps, 137 hits wasted on doubles.

## Load

Eight players driving at random, 30 s a run, middle of three runs, Apple M5, Node 24. `Room.advance` only, so without socket or operating system time. Base is `4651b37` with the same script. The doubles run casts again as soon as each cast ends: 23.9 out on average.

| | Tick, mean | p99 | Worst of all runs | Snapshot, mean | Largest | Per player |
| --- | --- | --- | --- | --- | --- | --- |
| Base, Depot | 0.03 ms | 0.07 | 0.1 | 965 B | 1061 | 29.8 kB/s |
| Now, no doubles, Depot | 0.04 | 0.08 | 0.6 | 967 B | 1063 | 29.9 |
| Now, 24 doubles, Depot | 0.09 | 0.17 | 0.6 | 1949 B | 2177 | 60.5 |
| Base, Bellshot | 0.08 | 0.38 | 0.7 | 974 B | 1070 | 30.1 |
| Now, no doubles, Bellshot | 0.08 | 0.32 | 0.6 | 975 B | 1072 | 30.2 |
| Now, 24 doubles, Bellshot | 0.30 | 0.50 | 2.1 | 1987 B | 2252 | 61.6 |

A tick may take 16.7 ms. Traffic doubles in this worst case, about 41 bytes a double and snapshot. Bandwidth is snapshots plus event text at 30 a second, without socket framing.

## Existing tests that changed

- Item counts, lists and odds, and protocol 14 to 15: `boost`, `control`, `paisa`, `specials`, `trickTogether`, `world`, `net/meme`, `net/strikeLive`. `net/harness` can send a swap.
- `combat/jump`: the height limit on Depot was 5.7 m and is now `flightCeiling`, 7.1 m. The kart that went over was in an Utha lift, which has been able to do that since 3D.5. The new odds only drew it at that moment.

## Left for others

- C: icons and models. Until then `npx tsc -p tsconfig.json` and so `npm run build` fail, in `client/combat/icons.ts:11` and `models.ts:59` only. Also everything in the visibility table.
- C, audio: the note for `invisible` says to keep the engine noise. The approved decision is a silent engine for opponents, and that goes first. Both recordings (`invisible.wav`, `decoy.wav`) are already in `public/audio/vo_original`.
- D: `'swap'` in `connection.ts`, then `online.ts`, `main.ts`, `combatView.ts`, practice with `heardBy`, and `PROGRESS.md`. **Without `heardBy`, practice would give the secret away.**
- Not checked: a browser, a real network, feel and balance, the full suite.
