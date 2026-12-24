# Multiplayer progress (Phase 3A)

All seven stages are built and tested. Owner playtest pending.

- [x] 3A.1 server and rooms
- [x] 3A.2 lobby, joining and synced looks
- [x] 3A.3 driving with prediction
- [x] 3A.4 all eight weapons, crates and hits
- [x] 3A.5 match clock, scoreboard, results and rematch
- [x] 3A.6 reconnecting and host handover
- [x] 3A.7 multi-browser, latency and load tests, `DEPLOYMENT.md`

## Where things are

| Path | What |
| --- | --- |
| `src/shared/net/` | Numbers (`config.ts`), messages (`protocol.ts`), binary snapshots (`codec.ts`), names, looks, match rules |
| `src/server/` | `room.ts` one room and its match, `game.ts` sockets and rate limits, `main.ts` production server, `vitePlugin.ts` the same server inside `npm run dev` |
| `src/client/net/` | `connection.ts` socket and seat, `predictor.ts` prediction and correction, `online.ts` drawing and sound, `matchHud.ts`, `netStats.ts` |
| `src/client/screens/` | Menus, lobby, results and the parked karts |
| `tests/net/`, `e2e/multiplayer`, `latency`, `load` | Tests. `tests/net/slowLine.ts` imitates a bad connection |

## How it works

- The server runs the shared simulation and owns everything. Browsers send one byte of controls per tick, nothing else.
- Each browser runs a copy slightly ahead, so your kart, shots, crates and impacts respond at once. Every snapshot rewinds that copy to the server's state and replays your unconfirmed controls. Damage and knockouts always wait for the server.
- Crate contents are drawn when an empty-handed kart comes within 14 m, and only then sent. That is what lets a crate arm you on contact without revealing the rest of the map.
- A dropped kart can be hit for 3 seconds, then leaves the track. The seat and score wait 30 seconds.

## Decisions that differ from the brief

- **60 Hz simulation instead of 30.** The bat window and machine-gun interval are 0.1 s, and prediction needs the same step on both sides. A tick with eight players takes about 0.05 ms.
- **30 snapshots a second instead of 20**, to shorten every wait for the server.
- **Other karts are projected forward, not shown about 100 ms in the past.** A delayed kart would be drawn metres from where the server checks bumps and aim. The cost is a small slide when someone changes direction suddenly on a slow connection.
- KOs in a match are not added up across rematches.

## Known limits

- Rooms live in memory. A server restart ends them, and only one instance can run.
- A player who returns after being taken off the track starts with full health and no weapon.
- A removed player can rejoin with the code.
- A blast is shown at once. On a slow connection the server may then rule that it missed.
- No touch controls, so phones can join but not drive.
