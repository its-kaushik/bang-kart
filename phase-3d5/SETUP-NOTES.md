# Phase 3D.5 · Setup notes

Written while preparing the worktrees. Read-only findings, no gameplay code. `CONTRACT.md` takes precedence once it exists.

- Base of both worktrees: `b28f6e0883dd29a3202c70fd7150ad4af25af956` (PR #21, released on Railway). Not the 3D.4 integration branch.
- Rules: `../kart-3d05-rules`, `feature/phase-3d-05-rules`, port 5202. View: `../kart-3d05-view`, `feature/phase-3d-05-presentation`, port 5203.

## For the integrator: next PROGRESS.md update

The four browser test files left out of the 3D.3/3D.4 release check (`flightView`, `garage`, `loadout`, `ramView`) passed after the
release, as reported by the owner. Update "Release check of 3D.3 and 3D.4", which still says 35 of 39. Also record that PR #21 is
merged and deployed. Do this with the 3D.5 integration, not as a documentation-only push to `main`.

## To settle in CONTRACT.md

1. Gravity is the constant `RELIEF.gravity` (22). It has to become a per-kart value in `fly()`, including the ceiling limit at
   `relief.ts:185`, and in every clone that predicts: `dodge.ts:25`, `tow.ts:117`, `hands.ts:25`, `client/air/landingSpot.ts:16`.
2. A 3 m rise at 40% gravity takes 7.27 m/s and is back on level ground after about 1.65 s, not 4 s. Does the low gravity go on after
   landing, for further jumps, until the deadline?
3. No ground slam exists, and F is unbound. The slam uses Space, so the full control byte is no obstacle.
4. "Protected spawn areas" do not exist on any map. Only `Fighter.protection` does.
5. A landing and a fatal hit on its owner in the same tick: damage settles at the end of the tick, so both would count by default.
6. The height that the 4 m and 8 m are measured to. `explode()` uses `kart.y + 0.7`.
7. With a Paisa copy left, a slam press just after the deadline would start the next lift.
