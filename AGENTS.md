# Kart Arena — shared instructions for Codex CLI and Claude Code

Build an original, fast, browser-based multiplayer kart game. Keep driving responsive, combat readable and the game playable after each change. Both CLIs follow this file. Keep shared rules here and keep CLAUDE.md as the import.

## Start each task

1. Identify the requested outcome, role and scope. A request for ideas, a plan or a review is read-only. A milestone listed in a document is not an instruction to start it.
2. Inspect the working directory, current branch, status and relevant code. In Git use `git status --short --branch` and `git worktree list`. Preserve all existing edits, including untracked files. Worktrees show checkouts, not live file ownership.
3. Read `PROGRESS.md` and the relevant section of `Kart_Arena_Claude_Code.md` when available. Check the actual scripts, package manager, tests and current implementation. The latest explicit project decision takes precedence over older plans. Report discrepancies that affect the task.
4. Before editing, briefly state the role, branch, files or modules you expect to change, and checks you will run. Then proceed within scope. If an assignment is clear, infer the role from it. If there is no task, wait for one.

## Product decisions

- Milestone 1 driving is the accepted baseline. Preserve steering, braking, grip, controls, camera, collision shapes and map layout unless the assignment explicitly changes them.
- Milestone 1.5 uses option B, cel-shaded 3D. Use clean contours, two or three lighting bands, saturated colours and clear silhouettes. Keep the original and cel-shaded comparison modes until the owner approves removal. Preserve game state when switching. Compare from the same camera pose.
- Milestone 2 starts with rocket, machine gun, mine and lobbed bomb in solo practice. Use the project brief for balance. Custom weapons, Indian meme cues, boosters and racing are ideas until explicitly assigned. Do not add them during unrelated work.
- Later milestones cover private multiplayer, timed rounds and browser release. Keep the current milestone in PROGRESS.md. Do not advance it automatically.

## Working in parallel

Use one writer per checkout. Simultaneous editing sessions use separate Git worktrees and branches based on the same agreed commit. A new worktree will not include another checkout's uncommitted changes. If assigned a worktree, stay in it. Never switch or clean another session's checkout.

These are suggested roles, not fixed assignments to a particular CLI. Use the actual module paths in the repository. Ports are preferences for development servers only.

| Role | Owns | Suggested port |
| --- | --- | --- |
| Graphics | Scene visuals, models, materials, lighting, shaders, visual comparison | 5173 |
| Combat | Weapon rules, pickups, hit detection, damage, timers, simulation tests | 5174 |
| UI | HUD components, icons, menus, styles, mock display data | 5175 |
| Multiplayer | Room lifecycle, transport, server simulation and network tests when assigned | 5176 |
| Integration | Shared interfaces, application startup, game loop wiring, cross-module tests and progress | 5177 |

- A solo assignment can span roles. During parallel work, one designated integrator owns shared files, including entry points, shared types, input bindings, manifests, lockfiles, build configuration and PROGRESS.md. If a shared file is explicitly delegated, name its single owner in the handoff.
- If two roles need the same file, split the work into independent modules. Use an existing interface or agree on a small example of the data exchanged. UI can use a mock state while combat tests run without graphics. Keep mocks out of production. Report any missing interface and continue independent work.
- If no shared interface exists, propose the smallest one with field names, units and an example. Let the integrator land it once before dependent branches use it. Avoid independent competing versions of the same type.
- Use per-process port and endpoint overrides. Check availability, report actual URLs and avoid changing tracked configuration just to select a port. Never kill an unrelated process.
- Do not reset, stash, discard or overwrite another contributor's edits. Only commit, merge, push, deploy or spend money when requested. If asked to commit, stage only your own changes. Never include credentials or local environment files.
- For integration, review each diff, combine one feature at a time on the agreed integration branch and run relevant checks after each. Resolve conflicting behaviour deliberately. Preserve the playable baseline and leave unrelated changes alone.

## Implementation standards

- Follow existing project conventions and lockfiles. Prefer small, reversible changes. Avoid opportunistic rewrites, dependency upgrades and repository-wide formatting.
- Keep simulation separate from rendering and input. Use the existing fixed simulation step and central tuning values. Gameplay results must not depend on render FPS. Make visual effects consume gameplay events without applying damage themselves.
- For online play the server owns positions, pickups, cooldowns, damage, scores and match time. Clients submit inputs. Validate messages and isolate rooms. Keep development cheats out of online play.
- Target smooth 60 FPS on a typical laptop. Reuse common meshes and materials, bound transient effects, remove listeners and dispose of unused GPU resources. Report measurements only when collected.
- Use original or appropriately licensed assets. Keep track of source and licence for third-party material. Do not fetch meme clips or add external audio without an explicit asset decision.

## Verification and handoff

Run relevant existing tests, type checks and builds for the changes. Use the repo's documented commands. If browser access is available, exercise the changed flow and inspect console errors. Never invent passing checks, screenshots or performance numbers.

| Area | Minimum useful check |
| --- | --- |
| Graphics | Same-view comparison, movement, wall approach and repeated style switching without resetting the kart |
| Combat | Pickup contention, ammo, cooldowns, blocked shots, single damage application and respawn |
| UI | Empty and armed states, damage and respawn, readable at small and large desktop sizes |
| Multiplayer | Two independent clients, separate rooms, disconnect and reconnect |
| Integration | Start the built game, drive, exercise the integrated feature and check earlier behaviour |

In parallel work, return a short handoff in chat. Only the integrator updates PROGRESS.md after integration. In solo work, update it for completed milestone work if the project uses it. Keep planning and review requests read-only.

End implementation tasks with the outcome, changed files, checks run and results, exact launch command or verified URL, and anything unverified. Include branch, commit if any, and any wiring the integrator still needs to do. Distinguish implemented, tested and owner-approved.
