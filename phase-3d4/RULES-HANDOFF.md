# Phase 3D.4 · Rules handoff

Branch `feature/phase-3d-04-rules`, worktree `kart-3d04-rules`, base `d451a94`. Nothing is committed. Implemented and tested in code. Not seen in a browser, not owner-approved.
State, helpers and events for the presentation are in [CONTRACT.md](CONTRACT.md).

## What is in

- `ruko` and `paisa`, appended in that order as numbers 15 and 16. Every item is now 1 in 16. `PROTOCOL` is 13.
- Ruko: field, queue of eight, tap, volley, automatic release, bombs that live on without their strike.
- Paisa: arming, collecting with the slot taken, tap to keep, five-second hold, four outcomes, copies for all fifteen other items.
- Prediction, snapshots, late keys, disconnects, bots and practice rivals for both.

## Tuning

All in `src/shared/combat/config.ts`, first-playtest values from the brief.

| `RUKO` | | `PAISA` | |
| --- | --- | --- | --- |
| `duration` | 5 s | `copies` | 2 |
| `radius` | 6 m | `jackpot` | 4 |
| `capacity` | 8 | `hold` | 5 s |
| `hold` | 0.25 s (15 ticks) | `odds` | 40 / 30 / 20 / 10 % |
| `fan`, `gap` | 12° to a side, 5° between two at most | | |
| `bombHeight`, `bombLoft` | as a grenade, 0.1 | | |

Bots, in `bots/bot.ts`: `RISK` 0.35 of prizes, started only with nobody within `ALONE` 16 m and nothing incoming, given up if somebody comes within `CLOSE` 6 m. Practice rivals always keep two.

## Attribution

| Case | Credit |
| --- | --- |
| Shot let go by Ruko | Whoever let it go: owner, knockout, fuel. `from` keeps the first shooter |
| The same shot batted or horned afterwards | Whoever turned it, as before. `from` stays |
| Returned bomb | As a turned bomb today. Spares whoever let it go, can hit its caller |
| Bankrupt | The kart itself, weapon `paisa`, no reward to anybody |

## Behaviour worth knowing

- The volley leaves as the 15th tick is reached, without waiting for key-up.
- Time left is kept exactly. **A grenade caught with its fuse nearly out can hurt whoever lets it go.** Only the usual first 4 ticks are safe. `shotLeft` is there to warn.
- A rocket or Uday shot let go in the air follows the nose, up or down.
- One kart's own bombs are never caught by it. A bomb turned by a rival can be.
- Arming Paisa keeps spawn protection, like a shield. Opening the field ends it.
- A stacked Airstrike waits for that player's previous run to end. A single one is unchanged.
- An armed kart winning a crate known to hold Paisa gets one new draw on the server, after winning. Nobody else's crate changes.
- Parked for a long time during Ruko, the use in progress ends with nothing going off. Spare copies stay.
- **A fix that also touches Maaro and the tow:** a menu or focus loss reported late used to be dropped by the server when a newer tick had been played. It now counts on the next tick for every item that times the key.

## Files

Changed: `src/shared/combat/` `airstrike, cable, config, damage, deflect, dodge, hands, projectiles, sparring, types, world`, `weapons/airstrike, weapons/index, weapons/rocket, weapons/weapon`; `src/shared/bots/bot.ts`; `src/shared/net/codec.ts, config.ts`; `src/client/net/predictor.ts`; `src/server/room.ts`.
Changed tests: `tests/bots`, `tests/combat/` `boost, chappal, control, trickTogether, world`, `tests/net/meme, strikeLive`.

**Untracked, take these along:**
`src/shared/combat/dice.ts`, `src/shared/combat/ruko.ts`, `src/shared/combat/paisa.ts`, `src/shared/combat/weapons/ruko.ts`, `src/shared/combat/weapons/paisa.ts`, `tests/combat/ruko.test.ts`, `tests/combat/paisa.test.ts`, `tests/net/holdWeapons.test.ts`, `phase-3d4/CONTRACT.md`, `phase-3d4/RULES-HANDOFF.md`. `PHASE_3D_4.md` was there before.

`src/client/input.ts` needed no change: the server and the shared rules time the key.

Existing tests changed in meaning, not only in a number: `chappal` now times only chappal slots, because karts there also drive over crates and a Ruko slot is rightly held longer. `world` leaves Paisa out of "using an item ends spawn protection".

## Checks

On the final code, one file at a time: `npx vitest run --no-file-parallelism tests/bots.test.ts tests/combat tests/net` gives 43 files, 665 tests, all passed (about 5 minutes).
Before the last change to how bots gamble, these also passed: `drift, input, balance, bellshot, recovery, brawlLink, memeLink, trickLink` and `tests/audio`.
`tsc` for shared and server is clean. The client has only the two errors named below.

| Asked for | Where |
| --- | --- |
| Capacity, simultaneous catches, expiry, cover, fuse, death, one catch per life, bombs after their strike | `tests/combat/ruko.test.ts` |
| Four probability edges, each outcome settling once, full uses of all fifteen items with 2 and 4 copies, cancelled strike, caught Chappal, one voice line per pickup | `tests/combat/paisa.test.ts` |
| Snapshots, tap and hold with late news, menus, reconnect, parking, late joiners, nothing shown twice | `tests/net/holdWeapons.test.ts` |
| Bots on both maps | `tests/bots.test.ts` |

Outcomes are forced in tests by setting the seed of the world. There is no override in the game.
In the bot test, 58 prizes gave 53 kept and 5 gambled to the end.

## Left for integration

1. **Type errors until the presentation lands:** `client/combat/icons.ts:9` and `client/combat/models.ts:72` have no `ruko` and `paisa`. The client build fails until then. There are no other errors.
2. `client/tricks/view.ts` lists bombs of strikes through `strikeView`. Add `looseMarks(world)` for bombs that were let go. Its `bombs` list already includes them.
3. `client/combat/practiceTools.ts`: `HELP` texts for both. The buttons come from `ITEM_IDS`; check that 15 and 16 fit and that number keys still mean what they did.
4. `client/combat/practiceMatch.ts:143` skips every bomb in its warning. One with `freed` has no strike warning, so it needs its own.
5. `client/combat/combatView.ts` and `client/audio/gameAudio.ts` react to `weaponEmpty`. Between copies `copyNext` comes instead.
6. Voice: power 1 is cue `freeze`, power 4 is cue `double`. Both recordings exist in `public/audio/vo_original`. The rules send `activate` once per pickup, so nothing has to be filtered.
7. A caught shot disappears from `world.projectiles`. Stop its sound and trail on `rukoCatch`, not as if it had gone off.

## Not checked

- Nothing in a browser: no build, no look, no feel, no console, no frame rate.
- Two real browsers in one room. Rooms were driven in-process, and prediction with a simulated delay of 1 and 5 ticks each way without packet loss.
- The full suite was not run, as asked.
- How often people take the gamble, and whether 6 m, 0.25 s and 5 s feel right, is for a playtest.
