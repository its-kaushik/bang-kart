# Phase 3D.5 · Rules handoff (role B)

Worktree `kart-3d05-rules`, branch `feature/phase-3d-05-rules`, base `b28f6e0`. Nothing is committed. Names, events and helpers for C and D: `CONTRACT.md`.
Implemented and tested in simulation. Not seen in a browser, not played, not owner-approved.

## Files

New: `src/shared/combat/lift.ts` (who is in a lift, gravity, every way it ends), `src/shared/combat/slam.ts` (cast, landing predictor, dive, damage), `src/shared/combat/weapons/utha.ts`, `tests/combat/utha.test.ts`, `tests/net/utha.test.ts`, `tests/uthaBots.test.ts`.

| Changed | Why |
| --- | --- |
| `shared/relief.ts` | Gravity is a parameter of `driveKart`, also in the ceiling limit. New `plungeKart` for hanging and diving |
| `combat/config.ts`, `types.ts`, `weapons/index.ts` | `UTHA`, `Lift`, `Slam`, events, 17th item |
| `combat/world.ts`, `damage.ts`, `contacts.ts` | Tick order, clearing on KO, spawn and map change, no second bump out of a direct hit |
| `combat/dodge.ts`, `tow.ts`, `hands.ts` | Gravity of the kart in question. `flingPath` also when a lift ends on the way |
| `combat/practice.ts`, `sparring.ts`, `bots/bot.ts` | Drivers cast, steer in the air, slam, jump again, clear out of a locked mark and go for the caster |
| `net/config.ts`, `net/codec.ts` | Protocol 14, lifts in snapshots |
| `client/net/predictor.ts` | `slamLock` and `slamDenied` are guessed for yourself |
| `server/room.ts` | `utha` in `timesFire()`. A parked player leaves the lift |

No change to `input.ts`, `net/rules.ts`, `main.ts`, `combatView.ts` or `landingSpot.ts`.

## Tuning (`UTHA`)

Lift: radius 12 m, 4 s, gravity 8.8 instead of 22, 7.27 m/s up for 3 m from rest, 0.5 s before the next copy can start.
Slam: clear drop 0.6 m, warning 0.35 s (21 ticks), 30 m/s down, at most 14 m/s across, given up after 1 s of diving. 100 direct, 60 to 4 m, 30 to 8 m. Shove 13 m/s in the middle to 4 at 8 m.

## Decisions at the edges

- Distances are 3D between wheels. 12, 4 and 8 m themselves count as inside.
- A lifted kart cannot start another lift, and its item is kept. On one tick the lower fighter id goes first.
- A kart already rising faster than the impulse keeps its speed. A falling one is caught and sent up.
- A shield does not stop the lift. It blocks the damage but not the shove, as with other weapons. Maaro banks the damage. Ruko catches nothing.
- The preview runs the very steps of the dive. A kart pushed in the warning heads for its mark again, within 14 m/s, so a hard shove can land it off the mark. It never jumps there.
- Any top counts as a landing, also a barrier it slides off afterwards. Damage starts where the kart really comes down.
- A kart hit from above in mid-air is noted, and pays when the diver lands. If the dive is cancelled first, it pays nothing.
- Touching down in the warning, or being thrown off a cable, cancels the slam but not the lift. After the 4 s that ends the lift too.
- A landing and a fatal hit on the caster in the same tick both count, like all damage of one tick.
- Losing the line: the lift keeps its end and a locked dive goes on. Parked, the caster ends it for all, and a rival only leaves.
- Audited and left alone, because kart gravity plays no part: airstrike drop, mines, grenades, contacts, `flightCeiling`.
- `client/air/landingSpot.ts` still assumes ordinary gravity until C passes `gravityAt`.

## Checks

Focused files only, 33 of them with 650 tests, all passing: `utha` (rules, network, bots), the other weapons and moves, bots, drift, Bellshot, audio, and the room and network files that touch this. `tsconfig.shared` and `tsconfig.server` are clean.

- Rules: 12, 4 and 8 m, direct before blast, cover per kart, deck from both sides, ribs, both map ceilings, stack, ramp, barrier, expiry on the tick, KO in the warning and the dive, same-tick KO, overlapping and simultaneous casts, Paisa copies, a late press.
- 2291 slams from random places and speeds over both maps: every one landed on its mark, and none went through a deck or into a solid.
- 200 s of random eight-kart play per map with random knockouts: every lock had exactly one end, and nobody was in two lifts or hit twice by one slam.
- With: shield, Maaro, tow, parcel, Ruko, airstrike.
- Network: snapshots at every stage, late keys, menu, short and long absence, joining late. Prediction with 1, 5 and 9 ticks each way stays within 5 cm, and each event is shown once.
- Cost on this laptop with eight casters: 0.02 ms a tick on average on Depot, 0.08 on Bellshot, at worst 0.7. One `slamSpot` takes under 0.1 ms.

## Existing tests that changed

- Item counts and lists, 16 to 17, and protocol 13 to 14: `control`, `trickTogether`, `boost`, `paisa`, `net/meme`, `net/strikeLive`.
- `drift`: Utha is left out of "spoils neither", since it takes its own kart off the ground. `combat/boost`: it may cost fuel there, since a boost in the air does.
- `net/copWeapons`: the copied world no longer collects crates. It always did, by accident. With 17 items the crate held a tow, which that check notices.
- `bots`: "sometimes risk it" now asks for more than 0 gambles instead of more than 3. Over 192 bots on each side, the base gambled 12 times and this branch 11, and with Utha's odds at 0 every count was equal to the base. The run in the suite is too short for more than 3 to be anything but luck. Worth a look by the integrator.

## Left for others

- C: icon and model for `utha`. Until then `npx tsc -p tsconfig.json` and so `npm run build` fail, in `client/combat/icons.ts:10` and `models.ts:57` only. Also HUD, marker, audio and `landingSpot.ts`.
- D: wiring in `main.ts`, `combatView.ts`, practice, `PROGRESS.md`. The files from A, `PHASE_3D_5.md` and `phase-3d5/SETUP-NOTES.md`, are untracked here too.
- Not checked: a real browser, real network, feel and balance, the full suite. Bots slam after about half of their lifts.
