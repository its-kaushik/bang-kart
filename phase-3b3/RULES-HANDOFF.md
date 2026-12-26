# Build 03 · Ramming, adrenaline and overboost · Rules and networking handoff

Branch `feature/phase-3b-03-rules`, worktree `kart-ram-rules`, based on `ab305ab` (`origin/main` with Builds 01 and 02). Nothing is committed, pushed or deployed. Deploy client and server together: `PROTOCOL` is now 4, so open pages are told to reload.

## Interface

State is on `kart`. Online, read rivals through `predictor.shown(f)`. For your own kart it returns the live state.

| Needed | Where |
| --- | --- |
| What is pushing | `boostSource(kart)`: `none`, `fuel`, `drift` or `overboost`. Raw: `kart.boosting` 0 to 3. `boostPower` stays 0 or 1 |
| Heat, 0 to 1 | `heatShare(kart)`. Raw: `kart.heat`, 0 to `OVERBOOST.full` (100) |
| Lockout left, in seconds | `lockoutLeft(kart)`. Raw ticks: `kart.overheat`, 300 to 0. Already set on the last tick that fires |
| Press E again | `kart.boostLock`. Separate from lockout, and 0 during emergency thrust |
| Faster recovery applies | `quickRecovery(fighter)` in `combat/rewards.ts`. It is about the rate, not whether fuel is rising now |
| Who rammed whom last | `fighter.rammedBy` (fighter id, 0 for nobody) and `rammedAt` (world tick). For Build 07. Right on the server only |

`kart.reserve`, `kart.shoved` and `world.rams` belong to the rules. Presentation does not need them.

Events, each delivered once per page:

- `{ type: 'ram', attacker, target, side, mutual, over, speed, knock, x, y, z, nx, nz }`
  - `side`: part of the target that was hit, `rear`, `side` or `front`. `over`: the attacker was in emergency thrust.
  - `speed`: closing speed in m/s. `knock`: m/s added to the target on top of the ordinary bump. (`nx`, `nz`): unit vector from attacker to target. Position in metres.
  - `mutual`: both rammed and both recoil. Still one event, with the faster kart as attacker, then the lower id.
  - A `bump` for the same contact always comes on the same tick. Online the bump is local, and a ram you did not start arrives later.
- `{ type: 'boostReward', fighter, reason: 'ko' | 'deflect' | 'ram', fuel }`. `fuel` is what was really added, 0 on a full tank. Sent by the server only, so it lands one round trip late.

Overboost has no events. Its start, end and overheating follow from the state.

`driftBoost` still fires for a drift released during lockout, though it gives no thrust. Check `boosting === 2` before showing any.

## Rules

**Ram.** The attacker is boosting (E, drift or emergency), with its nose within 0.9 rad of the target, bringing 14 m/s along the line between the karts, and the two close at 10 m/s or more. Glancing hits have less speed along that line, so they are weaker or do not count. The knock grows until 40 m/s.

| | Effect on top of the ordinary bump |
| --- | --- |
| Rear | 3 to 9 m/s, turned towards the way the target faces |
| Side | 3 to 9 m/s sideways, and a turn rate of 3 to 7 rad/s that the steering takes back at once |
| Front | 3 to 9 m/s straight back |
| Mutual | 4 to 10 m/s for each kart |

No damage. All karts are the same mass and size. Contacts that are not rams behave as before.

**Again.** The pair must stay 3 m apart, centre to centre, for 0.6 s.

**Protection.** A kart with spawn protection cannot be rammed. Ramming ends the attacker's own. Shields do not stop the shove.

**Adrenaline.** +30 weapon knockout, +20 perfect bat return of someone else's shot, +15 ram (each driver in a mutual one). Nothing for a self-knockout or for two karts that go out together. 7 fuel a second instead of 5 at 25 HP or less, on the same conditions.

**Overboost.** Starts only on the tick after E burned the last fuel, with E and the throttle still held and the wheels down. Same thrust and 33 m/s cap as the rocket. Full heat after 2 s from cold, sooner with heat left over. Letting go, braking, leaving the ground or a drift boost ends it for good. Another needs 20 fuel and a new dry tank. Fuel that arrives in the middle is burned next, without a fresh press.

**Heat and lockout.** Heat takes 5 s to fade from full. Lockout is 5 s without rocket or drift thrust, whatever the tank holds. E has to be pressed again once it ends.

**Reset.** Respawn, practice reset and rematch clear heat, lockout, the shove and `rammedBy`. A knockout freezes heat and lockout until the respawn, so hide them while `!alive`. Reconnecting keeps fuel. Heat and lockout run on while away.

## Choices to review

- **A rammed kart may pass its own speed limits for 0.6 s**, up to the existing 33 m/s forwards and 16 m/s backwards (normally 8), easing off. Without this, ramming a kart at its 22 m/s top speed would do nothing, and every head-on recoil would be cut to 8 m/s. Set `RAM.carry` to 0 to compare.
- A reward is not guessed by the page. A page can show an empty tank for one round trip after the server has paid.

Numbers are in `RAM` and `OVERBOOST` (`tuning.ts`) and `ADRENALINE` (`combat/config.ts`).

## Network

8 bytes per kart in each snapshot, 1 for the list of rams and 9 per pair still waiting. No new input bit.

## Files

- New: `src/shared/combat/{ram,rewards}.ts`, `tests/overboost.test.ts`, `tests/combat/ram.test.ts`, `tests/net/ram.test.ts`
- Shared: `boost.ts`, `kart.ts`, `relief.ts`, `tuning.ts`, `combat/{config,contacts,damage,types,world}.ts`, `combat/weapons/bat.ts`, `net/{codec,config}.ts`
- Server and adapter: `server/room.ts`, `client/net/predictor.ts`
- Changed tests: `tests/boost.test.ts` (holding E past empty, and +15 for a hit), `tests/net/boost.test.ts` (keeps shuffled starts off the test road)

## Left for integration

1. Combine with the presentation branch and wire `ram` and `boostReward` into `combatView.ts` and audio.
2. `readBoost` reports emergency thrust as power 1 with an empty tank. The meter needs heat and lockout from the fields above.
3. Run the full unit, network and browser suites and the build. None of these was run here. Browser specs written for Builds 01 and 02 may need new numbers where a held E outlasts the tank or a boosted kart hits another.
4. Update `PROGRESS.md`.
