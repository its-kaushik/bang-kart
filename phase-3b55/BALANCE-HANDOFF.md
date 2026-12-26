# Build 05.5 · Movement balance · Handoff

> **Integrated on 26 December 2026** into `feature/phase-3b-055-integration`, together with the geometry branch. Points 1 and 2 under "Needed from the UI" are done. One rule was made more exact for it: `capped` is only true when the limit, not a full tank, held the fuel back. Points 3 and 4 are unchanged. Status and test results are in the Build 05.5 section of `PROGRESS.md`. The text below is the original handoff.

Branch `feature/phase-3b-055-balance`, worktree `kart-3b055-balance`, based on `aff12c8` (Build 05). Nothing is committed, pushed or deployed. Not played by a person, not owner-approved. **`PROTOCOL` is now 7**, so deploy client and server together.

## Final values

All in `src/shared/balance.ts`, next to the Build 05 ones.

| | Build 05 | Build 05.5 |
| --- | --- | --- |
| Fuel for thrust in the air | 37.5 a second | 45 a second |
| Full thrust allowance | 2 s | 1.5 s |
| Allowance comes back | All at once on landing | Evenly over 1.5 s on the ground |
| Same trick in a row | Always 100% | 100, 50, 25, then 0% |
| Stunt fuel | No limit | 25 within any 5 s |
| Dodge: rocket was due to hit within | 0.25 s | 0.34 s |

Gravity, jumps, flips, turning, top speeds and the +15 for a dodge are unchanged.

### Choices the brief left open

- **Allowance** needs only the wheels on the ground, also when parked. Walls, rivals, barriers and roofs a kart slides off never count as ground, and a one-tick touch gives one tick back.
- **Repeats** are forgotten after 5 s of driving (over 1 m/s) without leaving the ground. Standing still pauses that count, and leaving the ground restarts it.
- **Same trick**: left and right rolls are one trick, and all doubles are one. Front flip and backflip are two different tricks, so alternating them pays in full until the 25 limit. To merge them, give both the same word in `repeat.kind`.
- **The limit** counts only fuel that fitted in the tank.
- **Respawns and reconnects** keep the repeats and the limit. A respawn gives a full allowance, as it gives a full tank. A rematch starts afresh.

## Comparing

- `KART_BALANCE=build05 npm run dev -- --port 5187` plays the old numbers in this build. `KART_BALANCE=air,limit` turns on only those changes. The parts are `air`, `repeat`, `limit` and `dodge`.
- It sets the page and the rooms of that dev server together. Builds ignore it, and nothing in the game can change it.
- `node phase-3b55/compare.mjs` prints the tables below. Add the path of another checkout to run the same pilots there. The `build05` preset gave the same numbers as the real Build 05 checkout.

## Results

Scripted pilots on open flat ground, 110 s each. They show direction, not what people will do.

| Pilot | Speed, m/s | In the air | Boosting | Stunt fuel a second |
| --- | --- | --- | --- | --- |
| | 05 → 05.5 | 05 → 05.5 | 05 → 05.5 | 05 → 05.5 |
| Drive | 22 → 22 | 0 → 0% | 0 → 0% | 0 → 0 |
| Drive, boost when possible | 23.4 → 23.4 | 0 → 0% | 12 → 12% | 0 → 0 |
| Hop, same roll (or left and right) | 22.3 → 22.3 | 81 → 81% | 0 → 0% | **12.1 → 0** |
| Hop, front, back, roll | 20.9 → 20.9 | 81 → 81% | 0 → 0% | **10.8 → 4** |
| Fly and roll nonstop | **31.7 → 23.3** | 85 → 81% | 26 → 1% | 9.7 → 0 |
| Fly nonstop, varied tricks | **29 → 24.9** | 84 → 83% | 25 → 10% | 9.2 → 4.2 |
| Fly varied, drive in between | 24.2 → 24.1 | 17 → 16% | 12 → 10% | 1.3 → 1.3 |

Passive recovery is 5 a second while driving without boost, so neither kind of hopping beats it now.

One change at a time:

| | Hop, same roll: fuel a second | Hop, varied: fuel a second | Fly and roll: m/s | Fly varied: m/s |
| --- | --- | --- | --- | --- |
| Build 05 | 12.1 | 10.8 | 31.7 | 29 |
| Air only | 12.1 | 10.8 | 30.5 | 26.3 |
| Repeat only | 0 | 10.8 | 23.4 | 29 |
| Limit only | 4 | 4 | 27 | 24.7 |
| All of 05.5 | 0 | 4 | 23.3 | 24.9 |

The repeat rule stops farming one trick, and the limit stops alternating. The air costs alone change little.

### Perfect dodge

How long a press of Q pays, in ms, by the distance the rocket was fired from:

| | 10 m | 12 m | 15 m | 20 m | 30 m | 45 m | 60 m |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Standing, Build 05 | 0 | 50 | 83 | 67 | 83 | 83 | 83 |
| **Standing** | 0 | 50 | 117 | 150 | 167 | 167 | 167 |
| **Driving away** | 117 | 167 | 150 | 167 | 167 | 167 | out of range |
| **Driving at it** | 0 | 0 | 50 | 133 | 167 | 183 | 167 |
| **Driving across** | 17 | 67 | 133 | 167 | 150 | not measured | not measured |

- The target of 150 to 180 ms is met from about 20 m. Driving at the rocket at 20 m gives 133.
- Closer than that it cannot be met. The wheels need about 0.17 s to clear a rocket, and it arrives too soon.
- 0.36 s would give 200 ms. 0.32 s gives 150.
- In every run, no press was paid when the rocket still hurt, and none twice. A dodge still needs a copy of the kart without the jump to be hit.
- "Not measured": the script's rocket missed even without a jump.

## Network

- `airThrust` is now sent for every kart, also on the ground: 4 bytes more for a kart on the ground, the same as before in the air. The page predicts it.
- Repeats and the limit are in `fighter.stunts`. Only the server's copy counts, it is never sent, and a guess never pays.
- If the geometry branch also raises `PROTOCOL`, keep one number above 6 for the combination.

## Needed from the UI

Nothing under `src/client` was changed.

1. **"Tank full" is now wrong at times.** `air/stunts.ts` shows it whenever a stunt paid 0. The `stunt` event has two new fields: `share` (1, 0.5, 0.25 or 0) and `capped` (the limit held some back). Suggested when `fuel` is 0: `share === 0` "Repeated trick", otherwise `capped` "Stunt limit", otherwise "Tank full". `air/news.ts` has to pass both on. The celebration already shows at 0 fuel.
2. **AIR gauge on the ground.** It is correct in the air, but hidden on the ground, where the allowance now comes back. Show it there while `kart.airThrust < 1`. `thrustWait(kart)` in `shared/flight.ts` gives the seconds left.
3. **"Land to recharge"** suggests an instant refill. "Recharges on the ground" is closer.
4. **Fractions.** Rewards can be 7.5 or 3.75, and the card rounds them, so 15 + 8 + 3 can show for 25.

## Remaining concerns

- Nobody has judged the feel. Watch whether 0% from the fourth repeat feels like a bug until the text in point 1 is in.
- Varied flying is 1.5 m/s faster than boosting on the ground, on open ground without pads, walls or rivals.
- A nonstop flyer is still in the air over 80% of the time, just slower. That matters because few weapons reach a flying kart. This build does not address it.

## Tests

| Check | State |
| --- | --- |
| Type checks: shared, server, client | Pass |
| Focused unit and combat tests, 14 files, 292 tests | Pass |
| `tests/flightView.test.ts`, `tests/airView.test.ts` | Pass |
| Focused network tests, 10 files, up to 200 ms | Pass. New: recovery with prediction, late joining, a lost line, a rematch |
| Browser: `flightMatch`, `flightView`, 8 tests, up to 150 ms with jitter | 7 pass. 1 skipped, needs an old build to compare. The gauge test failed at first because it expected the refill on landing. It was changed, and passed when run again alone |
| `KART_BALANCE` | The dev page and its rooms get the same preset. A server build ignores it |

Not run, by instruction: the full suites. Also not run: the client production build, a real network, and `npm run share`, so the team link does not have this.

## Files

- New: `src/shared/balance.ts`, `src/shared/combat/stunts.ts`, `tests/balance.test.ts`, `phase-3b55/`
- Rules: `shared/{flight,jump,boost,relief,kart,tuning}.ts`, `shared/combat/{config,damage,dodge,rewards,types,world}.ts`
- Network: `shared/net/{codec,config}.ts`
- Dev switch: `vite.config.ts`
- Changed tests: `tests/flight.test.ts`, `tests/combat/flight.test.ts`, `tests/net/flight.test.ts`, `e2e/flightMatch.spec.ts`, `e2e/flightView.spec.ts`. They expected the old burn, the 2 s and the refill on landing.
- `relief.ts` changed by one import and one line in `driveKart`, in case the geometry branch edits it too.
