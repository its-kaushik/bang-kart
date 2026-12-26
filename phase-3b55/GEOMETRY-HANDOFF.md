# Build 05.5 · Environmental collision geometry · Handoff

> **Integrated on 26 December 2026** into `feature/phase-3b-055-integration`, together with the balance branch. The pictures in `phase-3b55/geometry/` are not committed. They are in the `kart-3b055-geometry` checkout, and `shoot.mjs` makes them again. Status and test results are in the Build 05.5 section of `PROGRESS.md`. The text below is the original handoff.

Branch `feature/phase-3b-055-geometry`, worktree `kart-3b055-geometry`, based on `aff12c8`. Nothing is committed, pushed or deployed. Not played by a person, not owner-approved.
`main.ts` and `PROGRESS.md` are untouched. So are movement, fuel and weapon numbers.

## What changed

- **Stacked containers** end at their roofs, 5.2 m. Karts can land on them and fly over them.
- **The four landmarks** in Bellshot Bay were each one block, 7.7 m tall for shots and endless for karts. Each is now built from parts that follow its model.
- **Nothing inside either arena is taller than it looks**, apart from the leftovers under Limits. Only outer walls and posts too tall to fly over still stop a kart at any height.
- **The flight ceilings have not moved**: 7.1 m on Depot 07 and 10.4 m on Bellshot Bay.

## To integrate

1. Merge with the balance branch. A trial three-way merge with that worktree, as it was during this work, had no conflicts. Both branches change `relief.ts` and `combat/world.ts`, in different places. This branch does not touch `flight.ts` or `tuning.ts`.
2. **Deploy client and server together.** The map revisions went up: Depot 07 to 3, Bellshot Bay to 3. A page with an older map is told to reload, as before. `PROTOCOL` is unchanged.
3. No wiring is needed in `main.ts`.

`roofOf(s) === 'land'` no longer covers every surface a kart can stand on. Use `isGround(s)` from `map.ts`. The new `perch` is the same ground, but does not raise the flight ceiling.

## Files

- **Rules and maps:** `src/shared/map.ts`, `relief.ts`, `combat/world.ts`, `arenas/bellshot/layout.ts`
- **New:** `arenas/bellshot/landmarks.ts` (what is solid in each landmark) and `shapes.ts` (how it is built)
- **Client:** `src/client/chaseCamera.ts`, `src/client/air/landingMark.ts`
- **Tests:** new `tests/geometry.test.ts` and `tests/net/geometry.test.ts`, small changes in `tests/flight.test.ts` and `tests/jump.test.ts`
- **Pictures:** `phase-3b55/shoot.mjs` and `phase-3b55/geometry/`

`client/arenas/bellshot/landmarks.ts` draws the landmarks and was not changed. If its models move, change the shared file with the same name too.

## Classification

| Class | In the code | What |
| --- | --- | --- |
| Solid, landable | `land`, `perch` | Every container roof, ship deck and ramps, dry dock pier, fish market pier, sand inside the palm fort |
| Solid, not landable | `slide`, domes | Crates, barriers, rails, reefs, lighthouse rocks, palisade, thatch, cannons, awnings, loft and signs, boat, cradle, shed, cargo |
| Solid, top out of reach | `none`, `sky` posts, `overhead`, `airspace` | Lighthouse tower, crane, gantry legs, canopy and its pillars, hanging container, crane cab, gantry brace, bell and beam, masts |
| Decorative | Not in the map | Palms outside the fort, the lighthouse palm, leaves, bushes, ropes, mooring posts, flags, lookouts, high beams |
| Containment | `sky` walls | Both outer walls, at every height |

## Heights

In metres. "Before" is where a kart was stopped, up to the flight ceiling.

| Object | Before | Now |
| --- | --- | --- |
| Stacked containers (8) | Any height | 5.2, landable |
| Single containers (10), crates, barriers | 2.6, 1.5 and 1.2, 0.9 | Same |
| Lighthouse | Any height | Outer rocks 2.2, crag 4.8, tower to 25 |
| Palm fort | Any height | Palisade 4.7 to 6.2, sand 3.0, thatch 7.3 to 8.3, palm trunks to 12 |
| Fish market | Any height | Pier 1.3, awnings 4.4, loft 7.0, signs 8.7 |
| Dry dock | Any height | Pier 1.65, cargo 2.85, shed 6.4, boat 5.25 to 6.7, crane to 13 |
| Bell, gantry brace, crane cab | Passed through | Solid |
| Reefs, ship, ramps, rails, underpass | | Same |

The hanging container, the canopy and the crane cab now also stop shots and blasts.

## Newly accessible

- All eight stacked roofs. A lower row stands beside each one: floor to 2.6 m with a double jump, then to 5.2 m with another. The second is tight without thrust.
- The dry dock pier (double jump) and the edge of the market pier (one jump). **These can be reached from the sand without flying, which is new.**
- The sand inside the palm fort, by air. A double jump gets out again without fuel.
- The air over all four landmarks, except the tower, crane and palm trunks.

## Camera and marks

- `chaseCamera.ts`: it also ducks under the hanging boat and the thatch, and never ducks faster than 14 m/s. The horizon code is untouched.
- `landingMark.ts`: on a round floor the ring is cut off at the real edge.
- Shadows and landing marks needed no other change. They already ask the shared rules what is below.

## Tests

| Check | Result |
| --- | --- |
| Type checks: shared, server, client | Pass |
| Geometry, jump, flight and bay camera, 5 files | 99 pass |
| Combat, bay, air view, flight view and audio | 352 pass |
| Network: new roofs, maps and flight, 3 files | 21 pass |
| Merged with the balance branch, in a scratch copy | 100 pass. Thrust comes back on every new surface, and never while sliding |
| Browser, one worker: air view, flight view, maps, jump online | 16 pass |

- `tests/geometry.test.ts` is new. It drops a kart on every square metre of both maps, runs 120 random pilots per map from the roofs, pushes karts at the outer wall at every height and full speed, and compares landmark heights with the drawn models.
- `tests/net/geometry.test.ts` is new. Two real pages and a server agree on height, landing and grounded state at 0 and 150 ms, on three surfaces and on the drop from one roof to the next.
- Two older tests changed. One picked a reef by its place in a list. The other now skips the thin gantry brace.
- **Cost:** with eight karts and rockets, a tick in Bellshot Bay takes 0.14 to 0.17 ms instead of 0.10 to 0.12. It has 443 solids instead of 327. Depot 07 shows no clear change. Frame rate was not measured.
- **Not run:** the full suites, the production build, and `npm run share`, so the team link does not have this. Safari, Firefox and a real network are not checked.

Pictures are in `phase-3b55/geometry/`. To take them again: `KART_URL=http://localhost:5188 node phase-3b55/shoot.mjs [name ...]`

## Camping

| Place | Risk | Counterplay |
| --- | --- | --- |
| Stacked roofs | Shots along the ground cannot reach them, and theirs pass over karts on the ground | Grenades, the row beside them, other roofs, flying. No crates or pads up there |
| Inside the palm fort | The palisade stops level shots both ways, so it is a place to hide | Grenades, flying in. Nothing to collect |
| Dry dock pier | Low | Open on all sides |

Watch the fort in a playtest. If people hide there, change its floor to `slide`.

## Limits

- **Leftover differences.** Sloping roofs and rocks are flat steps, up to about 0.8 m off. The reefs keep their old height, which is right in the middle and about 1.5 m too tall at the rim. Gaps narrower than a kart between props are filled.
- **The landmarks differ from each other**, so the bay is no longer the same for all four corners in the air. On the ground it still is.
- **Jumping from a stacked roof** meets the flight ceiling 1.9 m up, so a double jump there is cut short. A higher ceiling would let karts over the canopy, which has no roof to land on.
- **The camera can pass through the bell, its beam and the gantry brace**, as before.
- **One camera check is looser than the rest.** Over every raised surface in the bay, the biggest step in one frame was 0.51 m, on about 5 frames in 139,000. The usual limit in the tests is 0.45 m, and the kept test samples every fifth surface.

## Suggested, not built

The outer walls look 1 m tall but stop a kart at any height. A faint ripple on the invisible part, only where a kart touches it and only above the visible wall, would explain that. `KartEvents` already has the contact point.
