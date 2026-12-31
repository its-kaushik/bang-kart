# Phase 3D.2 · Rules handoff

Worktree `kart-3d02-rules`, branch `feature/phase-3d-02-rules`, on `d97b415`. Nothing is committed. The state, helpers and events are in CONTRACT.md.
Implemented and tested in code. Nobody has played it in a browser yet, and it is not owner-approved.

## What is in

- **Control Uday** (`controlUday`, power 12, cue `control`): swaps left and right for exactly 240 ticks on the ground, in a drift, and for yaw and roll in the air. Q flips, pitch and aiming are as they were. The swap is made once, inside the simulation, on raw input.
- **Fake crates**: worked out from the hit by everyone alike, never sent as positions, popped for the victim only.
- **Airstrike** (`airstrike`, power 7, cue `strike`): aim, one-use confirmation, eight falling bombs with real contact against roofs, the deck and karts in the air. The caller can be hit.
- **Counterplay**: shield and spawn protection, hard cover, a bat or a horn for one bomb at a time. A turned bomb scores for whoever turned it.
- **Bots**, in rooms and in practice, use both. They aim at least as long as the rules require, get the same two seconds of warning, and try to leave a lane they have noticed. They do not chase fake crates.
- **Practice**: a dummy ordered to use an airstrike aims, then calls it on the player.

The ten earlier items keep their ids, order and numbers. All twelve have odds of 1, so 1/12 each. Kart tuning is unchanged.

## Settings

| Control Uday | | Airstrike | |
| --- | --- | --- | --- |
| Speed, life | 35 m/s, 1.5 s | Hold to aim, longest aim | 0.2 s, 5 s |
| Swapped steering | 4 s | Lane | 35 x 8 m, starts 12 m ahead |
| Immunity afterwards | 2 s | Warning, run | 2 s, 8 bombs over 1.5 s |
| Fake crates | up to 2, 8 to 20 m away | Fall | 40 m/s, straight down |
| Damage, shove | none | Direct, splash | 100, up to 70 falling to 0 at 4 m |
| | | Turned bomb | gravity 18, at most 2 s more |

The brief gave no numbers for the fall speed, the blast's shove (11) or a turned bomb. Those are first guesses.

Measured in the tests:

| | Depot 07 | Bellshot Bay |
| --- | --- | --- |
| Bombs enter at / pilots reach | 12.0 m / 7.1 m | 26.0 m / 10.4 m |
| First contact with a pilot at the ceiling | 2.07 s | 2.33 s |
| First bomb on the ground, middle of the map | 2.28 s | 2.48 s |
| Poses at starts, crates and pads with two fake crates | 100 of 104 | 150 of 156 |

The rest of those poses get one. None got nothing.

## Protocol 11

`origin/main` was still on 10 when this started. A page on 10 is told to reload.

- New message `strike(match, tick, token, x, z, yaw)`, sent once, before that tick's controls. The byte of controls is unchanged.
- The server refuses non-finite numbers, another match, a tick too old or too far ahead, and a second one while one waits. The simulation then requires a living kart, the item, the token of the aim still open, a place inside the map, and a heading within 0.25 rad.
- An order a few ticks late counts only while that aim is still open.
- Snapshots gain `control` on affected karts, the aim of whoever holds an airstrike, the list of strikes, and three fields per bomb.
- The browser never guesses a hit, an accepted strike or a rival's pop. The voice, lane and alarm therefore start one round trip after release.

## For the integrator

1. **`main.ts`, practice**: call `keyboard.read(world, player)` in both places that feed `input` (after `keyboard.ticked()`, and once per frame). Without it, letting go only cancels. Online already does this.
2. **Aiming**: pass `keyboard` as the `AimKeys` of `AimControl`. No adapter is needed.
3. **Networking glue**: `online.ts` and `connection.ts` were changed here, by a few lines, to read and send the order. The presentation had not touched them.
4. **`combatView.ts`** ignores the shot kinds `controlUday` and `bomb`. The presentation's effects have to be connected.
5. **`practiceMatch.ts` `danger()`** calls any unknown shot a Rocket. It needs a name for `controlUday`, and should skip `bomb` and use `threatTo`.
6. **`practiceTools.ts`**: the picker's buttons come from `ITEM_IDS`, so both new ones appear by name. Every button past the ninth is labelled `-`, which is now wrong for these two: leave their key blank. Also check in `main.ts` that keys 1 to 9, minus and 0 still do what they did, and add a line to `HELP` for the airstrike.
7. **Types**: alone, this worktree fails in `icons.ts` and `models.ts` only, which lack the two new entries. The presentation has them.

## Checks

- Combined scratch copy, this worktree plus the presentation's files as they were on 2026-12-31: type check and production build pass. No file was changed by both.
- New: `tests/combat/control.test.ts`, `tests/combat/airstrike.test.ts`, `tests/net/strike.test.ts`, `tests/net/strikeLive.test.ts` (real server and clients at 0 and 150 ms, a third joining mid-warning), and additions to `tests/bots.test.ts` and `tests/input.test.ts`.
- Rerun: combat, drift, flight, jump, recovery, geometry, sim, bellshot, bots, and online basics, meme, memeDuel, reconnect, match, rooms, bots, boost, flight, jump and ram. All pass.
- Three older tests assumed one press uses any item (`combat/boost`, `combat/world`, `drift`). They now leave out the airstrike, whose own tests cover its use and the loss of protection. `net/meme` and `combat/boost` now expect twelve items.
- Not run: the full suite, Playwright, a browser, the other online suites, or anything on frame rate.

## Open

- A hard bot with swapped steering hit nothing in 40 tries, against 33 of 40 normally. It does not adapt at all, so against bots the item is very strong. Worth a look in the playtest.
- Whether people can get out of the lane in time, and whether the fake crates fool anyone, needs players.
- Confirming a strike at the very moment aiming times out can be refused online. The item is kept.
