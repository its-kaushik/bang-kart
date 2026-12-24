# 07 · Technical architecture

Audited revision: `822a591de315afe296ae8a773f139cc130800c8d`. File references are relative to the repository root.

## Summary

Kart Arena is one TypeScript codebase with three parts: shared game rules, a browser client and a Node server. The rules run at a fixed 60 steps per second and contain no rendering, input or network code. Practice, the server and the online client all run the same rules, so a weapon behaves the same everywhere. This is the project's strongest technical asset.

| Part | Lines | Contents |
|---|---|---|
| `src/shared` | 3,412 | Driving, collisions, combat, maps, network encoding, cosmetic IDs |
| `src/server` | 707 | Rooms, Socket.IO, static files, health page |
| `src/client` | 18,729 | Rendering, audio, menus, garage, prediction, all models and effects |
| `tests` | 4,544 | Unit, simulation and network tests |
| `e2e` | 3,285 | Playwright tests in real Chrome |

**Stack:** TypeScript 7, Vite 8, Three.js 0.188, Socket.IO 4.8, sirv 3, Node 22.12 or later, Vitest 5, Playwright 1.66. There are five runtime dependencies and no database.

## How the parts fit

```mermaid
flowchart LR
  subgraph Browser
    Input[Keyboard] --> Pred[Predictor]
    Pred --> View[CombatView, KartView, effects]
    Pred --> Sound[GameAudio, CombatAudio]
    UI[Screens, Garage, HUD] --> Conn[Connection]
    Conn <--> Pred
    Prac[Practice world] --> View
  end
  subgraph Shared rules
    Sim[stepWorld, 60 Hz]
    Codec[Binary codec]
    Maps[Maps and tuning]
  end
  subgraph Node server
    Game[attachGame: sockets, limits] --> Room[Room: members, match clock]
    Files[sirv: built client]
    Health["/healthz"]
  end
  Pred --> Sim
  Prac --> Sim
  Room --> Sim
  Conn <-->|Socket.IO over WebSocket| Game
  Room --> Codec
  Codec --> Pred
  Sim --> Maps
```

## One online step

```mermaid
sequenceDiagram
  participant K as Keyboard
  participant C as Client predictor
  participant S as Server room
  participant O as Other clients
  K->>C: held keys
  C->>C: run tick N now, using a guess
  C->>S: one byte per tick, two ticks per message
  S->>S: run tick N with everyone's controls (authoritative)
  S->>C: snapshot at 30 Hz, with events
  S->>O: the same snapshot
  C->>C: rewind to the snapshot, replay unconfirmed ticks
  C->>C: spread any visible correction over several frames
```

The server decides positions, pickups, ammunition, damage, scores and time. Clients send controls only.

## Room life

```mermaid
stateDiagram-v2
  [*] --> Lobby: create room
  Lobby --> Playing: host starts, 2 or more connected
  Playing --> Results: 3 s countdown + 300 s
  Playing --> Playing: host restarts
  Playing --> Lobby: host ends it, or one player is left
  Results --> Playing: rematch
  Results --> Lobby: host returns
  Lobby --> [*]: everyone leaves
```

## Client modes

```mermaid
flowchart TD
  Home[Title] --> Create & Join & Practice & Garage & Settings
  Create --> Lobby
  Join --> Lobby
  Invite["/?room=CODE"] --> Join
  Lobby --> Match --> Results
  Results --> Match
  Results --> Lobby
  Practice --> Pause --> Garage
  Lobby --> Garage
```

## Main modules

| Area | Files | Notes |
|---|---|---|
| Driving | `src/shared/kart.ts`, `tuning.ts`, `collision.ts`, `relief.ts` | Central tuning. `relief.ts` adds the raised deck |
| Combat | `src/shared/combat/` | One module per weapon. Damage is collected, then settled once per tick |
| Networking | `src/shared/net/`, `src/server/`, `src/client/net/` | Codec, room, predictor |
| Rendering | `src/client/cel.ts`, `kartView.ts`, `combat/`, `flair/` | Toon shading with inverted-hull outlines. All models are generated in code |
| Garage | `src/client/garage/`, `drivers/`, `bodies/`, `cosmetics/`, `victory/` | Uses the live renderer for previews |
| Audio | `src/client/audio/` | About 40 sounds generated at load, plus WAV files |
| Start-up and wiring | `src/client/main.ts` | 640 lines, and the main merge hotspot |

## Persistence

| Key | Where | Content |
|---|---|---|
| `kart-arena.loadout` | localStorage | Version 1, ten cosmetic IDs |
| `kart-arena.name`, `kart-arena.map` | localStorage | Player name, last map |
| Sound settings, dismissed hint | localStorage | Volumes, mutes, streamer mode |
| Seat token | sessionStorage | Lets a refresh return to the same seat |

Nothing is stored on the server. A restart or deploy ends every room.

## Deployment

| Host | State on 24 December 2026 | Multiplayer |
|---|---|---|
| Railway, `bang-kart-production-9c1ea696.up.railway.app` | Live, serving the audited build | Server answers |
| Vercel, `bang-kart.vercel.app` | Live, same build. It is the GitHub repository's homepage link | **Cannot work. No game server (`/socket.io/` returns 404)** |
| Fly.io | `Dockerfile` and `fly.toml` present | No sign of a deployment |

`DEPLOYMENT.md` says "Nothing has been deployed yet". That is out of date.

## Assessment

**Strong**
- One rule set for practice, client and server, with a fixed step independent of frame rate.
- Real input validation, per-socket rate limits, message size caps, and one broken room cannot stop the others.
- Small dependency list. The production audit reported no known vulnerabilities.
- Heavy automated testing for a one-day-old project.

**Limits**
- **One process only.** Rooms live in memory, so a second instance would split players. Fine for private play, but not for public scale.
- **No continuous integration.** There is no `.github` workflow or lint script. The hosts build each push, but nothing runs the 1,105 unit tests or the browser tests before a merge.
- **`main.ts` and `CombatView` are central.** Nearly every feature branch edits them.
- **One 1.1 MB script bundle.** Practice, garage, both maps and all victory scenes load together.
- **The repository carries about 130 MB of phase evidence** (`phase-2c4` alone is 45 MB), against 1.4 MB of source. Every clone and container build copies it.
- **No version check between client and server** beyond the map revision. An open tab can outlive a deploy that changes the rules.
