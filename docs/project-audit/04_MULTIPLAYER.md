# 04 · Multiplayer

**Verdict: ready for private games with friends, on the right link.** The full journey was tested on a normal server, and briefly on the live Railway site. It is not ready for strangers or a public launch.

## Design

| Topic | How it works |
|---|---|
| Technology | Socket.IO 4.8 over WebSocket, with a Node server |
| Authority | The server decides positions, pickups, ammunition, damage, scores and time. Clients send controls only |
| Rates | Rules at 60 steps a second. Controls sent 30 times a second, snapshots received 30 times a second |
| Your own kart | Predicted at once, corrected by replaying unconfirmed steps |
| Other karts | Projected forward from their last controls for up to 0.4 s, then smoothed. This is extrapolation, not interpolation |
| Hits | Judged at the server's current positions. The server does not rewind for a shooter's delay |
| Rooms | Private only. 6-character code or link, 2 to 8 players, 200 rooms per server |
| Dropped players | Seat held 30 s. After 3 s the kart leaves the field |
| Storage | Memory only. A restart ends every room |

## What was tested in this audit

Each player was a separate Chrome session with its own storage.

### Full 300 s match, three players plus a late joiner, normal server

| Check | Result |
|---|---|
| Create, invite link, join, names and looks in the lobby | Pass. Every look matched |
| Host cannot start alone, guests have no Start button | Pass |
| Two players driving at once with real key presses | Pass. Both screens agreed on positions to within 1 mm at rest |
| Pickups, weapons, damage, knockouts, scores | Pass. All eight weapons came from crates during the match |
| Late joiner after 60 s | Pass. In play at once with full health, seeing the same looks |
| Line cut mid-match | Pass. Back in 0.8 s with score and deaths kept |
| Leaving the page for 4.2 s, then returning | Same seat and score, **but health went from 46 to 100 with no death** |
| Results | Pass. Identical on both screens compared |
| Victory animation | Pass |
| Console errors | Not recorded for this run, because the test script stopped after the results screen. The shorter checks below recorded none |

### Shorter checks

| Check | Result |
|---|---|
| Rematch | Pass. Scores, health and weapons reset |
| Nobody scores | Everyone is told "Shared win!" |
| Host leaves | Pass. The next player becomes host |
| Remove a player | Works, but **they rejoined at once with the same code** |
| Everyone else leaves | Pass. Back to the lobby with a message |
| Leader leaves before the end | **They disappear from the results** |
| Bellshot Bay online | Pass |

### Live sites

| Site | Result |
|---|---|
| Railway | Two browsers finished the countdown and drove together. Ping 77 ms, 30 snapshots a second, both screens agreed. Both browsers were on one computer in India |
| Vercel | **Fails.** "The game server is not answering. Check your connection and try again." (`screenshots/screens/09-vercel-create-room-fails.jpg`) |

### Traffic and server cost

| Measure | Value |
|---|---|
| Received per player, 4-player match average | 15.8 kB/s |
| Received per player, 8 players firing constantly | 20.4 kB/s |
| Sent per player | 0.5 to 0.6 kB/s |
| Server time per step, 8 players | 0.077 ms median, 0.16 ms at the 99th percentile |
| Server memory after the match | about 85 MB |

A step has 16.7 ms available, so processing is far from a limit on this computer. Railway's own capacity was not tested.

### Latency

The project's browser tests ran two players through a simulated slow line. Results are in the table below.

| Simulated round trip | Own kart, largest jump | Rival, largest jump | Kart moving backwards | Measured ping |
|---|---|---|---|---|
| 50 ms | 0.04 m | 0.02 m | 0 frames | 52 ms |
| 100 ms | 0.02 m | 0.05 m | 0 frames | 103 ms |
| 150 ms | 0.03 m | 0.08 m | 0 frames | 152 ms |
| 200 ms | 0.02 m | 0.11 m | 0 frames | 202 ms |
| 100 ms with 20 ms jitter and 2% resends | 0.02 m | 0.15 m | 0 frames | 234 ms |


## Input safety

| Probe | Result |
|---|---|
| Malformed names, looks, controls and commands | Rejected or cleaned. The server stayed up |
| Developer commands on a normal server | Ignored |
| Oversized messages, too many messages | Limited to 8 KB and by rate |
| Another website opening a connection | **Accepted.** There is no check on where a connection comes from. The effect is small, because there are no accounts or cookies |
| One computer opening many rooms | **It could hold 199 rooms, after which every other host was told the server is busy** |
| Information cheating | Every client receives every kart's position, and the contents of a crate once any unarmed kart is within 14 m. A modified client could show both |

## Readiness

| Use | Ready? | What is missing |
|---|---|---|
| Friends with a link | **Yes, using the Railway address** | Fix the leaving loophole, show controls online |
| A company or community event | Nearly | Real network test with 6 to 8 people, restart plan |
| Public launch | No | Matchmaking, limits per address, name moderation, more than one server, monitoring |

## Not tested

- Players on different real networks, phones or countries.
- Safari and Firefox.
- More than one busy room at a time on the live site.
- What happens to players when a new version deploys mid-match. By design the rooms end.
