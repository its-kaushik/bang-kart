# Parallel development for Kart Arena

Use one writing session per checkout, whether it runs Codex CLI or Claude Code. From any sibling checkout, read this guide at `../bang-kart/PARALLEL_DEVELOPMENT.md`. Each checkout has its own `AGENTS.md` and `CLAUDE.md` imports it.

The common starting commit is `315c2c1`. It adds the agent instructions to Milestone 1 (`12b20a5`). **Graphics work is local to the original checkout.** The other four checkouts start without the cel-shading comparison, recovery fixes or updated progress notes. The older milestone text in those branches does not authorize new work. Wait for an explicit assignment.

## Start a session

All five directories are siblings under `/Users/mayank/Workspace/personal/repos`. Run one command per terminal from that parent directory. Open the same directory in the corresponding agent session. If graphics is already serving the original checkout, reuse it.

| Role | Directory | Branch | Vite port |
| --- | --- | --- | --- |
| Graphics | `bang-kart/` | `main` | 5173 |
| Combat | `kart-combat/` | `feature/combat` | 5174 |
| UI | `kart-ui/` | `feature/ui` | 5175 |
| Multiplayer | `kart-multiplayer/` | `feature/multiplayer` | 5176 |
| Integration | `kart-integration/` | `integration` | 5177 |

```sh
(cd bang-kart        && npm run dev -- --host 127.0.0.1 --port 5173 --strictPort)
(cd kart-combat      && npm run dev -- --host 127.0.0.1 --port 5174 --strictPort)
(cd kart-ui          && npm run dev -- --host 127.0.0.1 --port 5175 --strictPort)
(cd kart-multiplayer && npm run dev -- --host 127.0.0.1 --port 5176 --strictPort)
(cd kart-integration && npm run dev -- --host 127.0.0.1 --port 5177 --strictPort)
```

Open `http://127.0.0.1:<port>/`. These ports serve the browser client. There is no multiplayer backend yet. If a port is occupied, check its owner, agree on another port for that process and report the URL. Leave other sessions running.

Before editing, check `pwd`, `git status --short --branch` and `git worktree list`. Read the local instructions, `PROGRESS.md` and the relevant brief section. Confirm role, files and checks in chat. Branches share Git history, while working files, indexes, dependencies and builds are separate. Use Node 22.12+ and npm. Dependencies are installed. Use `npm ci` in your own checkout for a fresh install or after an agreed lockfile change.

## Ownership

Keep `main` in the original graphics checkout and `integration` in the integration checkout. Use `feature/<area>` for assigned feature branches, with one active writer per branch. The paths below are relative to each checkout. Paths marked “proposed” are reserved for future assignments and do not exist at the starting commit.

| Owner | Responsibilities and paths |
| --- | --- |
| Graphics | Scene, models, visual effects and materials in `src/client/arenaView.ts`, `kartView.ts`, `geometry.ts`, `textures.ts`, `effects.ts` and `chaseCamera.ts`. Toon materials and outlines are in `src/client/cel.ts`. Cel shading is the only look. Preserve camera behaviour. |
| Combat | Weapon rules, pickups, hit detection, damage and timers. Proposed `src/shared/combat/` and `tests/combat/`. Reuse existing simulation helpers. Request shared changes through Integration. |
| UI | Menus, readouts and styles in `src/client/ui.ts` and `src/client/style.css`. Proposed `src/client/hud/` and `tests/ui/` for components, icons and test fixtures. Keep mocks out of production. Coordinate the pending debug readout edits first. |
| Multiplayer | Server, rooms, transport, network validation and tests when assigned. Proposed `src/server/`, `src/client/network/` and `tests/multiplayer/`. Coordinate protocol types with Integration. |
| Integration | Startup, input, wiring and page shell in `src/client/main.ts`, `src/client/input.ts` and `index.html`. Own existing `src/shared/*.ts`, cross-role types, `tests/sim.test.ts`, `e2e/`, `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `playwright.config.ts` and shared docs including `PROGRESS.md`. |

**Pending overlaps at setup.** The original checkout already changes `src/client/main.ts`, `src/client/ui.ts`, `src/shared/kart.ts`, `src/shared/tuning.ts`, `playwright.config.ts`, `e2e/driving.spec.ts`, `package.json`, `README.md` and `PROGRESS.md`, alongside graphics files and a new `tests/recovery.test.ts`. The local `npm run share` script is absent from the shared commit. Leave those edits with the original writer until handoff. Coordinate before editing any overlapping path. Work in separate modules meanwhile. Record any delegation with one owner and exact paths.

## Shared interfaces

- `Keyboard.read()` in `src/client/input.ts` returns `KartInput` from `src/shared/kart.ts`. Example for accelerating right is `{ throttle: true, brake: false, steer: 1, handbrake: false }`. Steering ranges from −1 to +1. Space is reserved.
- `src/client/main.ts` calls `FixedLoop.advance(frameSeconds, tick)` from `src/shared/fixedLoop.ts`. Each tick calls `stepKart(kart, input, DEPOT_07.solids, SIM.dt, events)` at 60 Hz. `src/shared/map.ts` supplies solids and spawns. Keep timing in `src/shared/tuning.ts` and use `src/shared/collision.ts` for collision queries.
- `KartState` uses metres for x and z, metres per second for vx and vz, and radians for yaw. Rendering reads interpolated state and consumes per-tick `KartEvents` such as impact speed. Visuals never apply gameplay changes. `Ui` exposes `menuOpen` and `setMenu(open)` and accepts `reset` and `menuChanged` callbacks.
- Combat, HUD and network contracts are still open. Propose fields, units, producer, consumer and one example in chat. Integration lands each agreed type once before consumers depend on it. Keep `src/shared/` free of DOM and Three.js. For future online work the server owns simulation and outcomes, and clients submit controls.

## Review and integration

1. Agree on the base commit, paths and tests. Check the live handoff for ownership. Never switch, stash, reset or clean someone else's checkout. Stage only assigned files when a commit is requested.
2. In your checkout run `npm test` and `npm run build` (includes `npm run typecheck`). Report branch, commit if any, changed files, checks, actual URL, outstanding wiring and risks. Uncommitted changes remain local to the writer.
3. In `kart-integration`, review one committed change at a time with `git log --oneline integration..feature/combat` and `git diff integration...feature/combat`, substituting the assigned branch. Review graphics from `main` after handoff. Resolve overlapping behaviour with its owner before an authorized merge.
4. After each authorized merge rerun the checks, drive the build and verify the changed flow. Only Integration updates `PROGRESS.md` after integration. Coordinate any return to `main` with the graphics writer. Commits, merges, pushes and deployment require an explicit request.

### Avoid testing the wrong checkout

The committed `playwright.config.ts` points both the browser and its reusable server at `localhost:5173`. Running plain `npm run test:e2e` from another checkout can silently test graphics. Use a temporary Playwright config for that run. Set `use.baseURL` and `webServer.url` to the same role URL, set `webServer.command` to the matching launch command above from the checkout root (omit the directory change), and set `reuseExistingServer: false`. Leave the chosen port free for Playwright. Pass the config with `npm run test:e2e -- --config <path>`. Keep tracked port defaults unchanged.

For a production smoke test, run `npm run build` then `npm start -- --host 127.0.0.1 --port 4177 --strictPort` in Integration. Preview defaults to 4173 in every checkout, so use distinct preview ports for concurrent checks.
