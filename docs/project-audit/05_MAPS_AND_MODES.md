# 05 · Maps and modes

Both maps are open to everyone in practice and online. No hidden or unfinished map was found.

## Depot 07 (`depot-07`)

![Depot 07 plan](screenshots/maps/depot-07/3-plan.jpg)

| Item | Detail |
|---|---|
| Theme | A sunny Indian freight depot with stacked containers, bilingual signs, trees and a yellow gantry |
| Size and layout | 100 × 80 m, flat, with cut corners. Container islands form lanes around an open centre |
| Spawns and crates | 8 spawns, 8 crates |
| Obstacles | Containers, wooden boxes, striped barriers, gantry legs, a 1 m outer wall |
| Height, hazards, moving parts | None |
| Best for | 2 to 8 players. The most even pace in simulation |

Screenshots: `screenshots/maps/depot-07/`

## Bellshot Bay (`bellshot-bay`)

![Bellshot Bay from above](screenshots/maps/bellshot-bay/2-overview.jpg)

| Item | Detail |
|---|---|
| Theme | A pirate beach island with a shipwreck bridge, a giant brass bell and a crab |
| Size and layout | Ellipse of about 180 × 122 m. A ship's deck crosses the middle, with a lighthouse, palm fort, fish market and dry dock around it |
| Spawns and crates | 12 spawns, of which the first 8 start a match and all serve respawns. 11 crates |
| Obstacles | Four large landmarks, six reefs, ship rails, a rounded edge |
| Height | Two real driving levels. Ramps climb 5.9 m to the deck, and karts can drive underneath or drop off the open sides |
| Interactive | Taking the deck crate rings the ship's bell for everyone |
| Hazards | **None. The water is only painted ground**, with no drag and no danger |
| Best for | 5 to 8 players. Quiet with two |

Screenshots: `screenshots/maps/bellshot-bay/`

## Map comparison

| | Depot 07 | Bellshot Bay |
|---|---|---|
| Area | about 8,000 m² | about 17,000 m² |
| Crates per 1,000 m² | 1.0 | 0.6 |
| Triangles per frame (measured, practice) | 303,000 to 555,000 | 834,000 to 1,100,000 |
| Draw calls per frame (measured, practice) | 115 to 297 | 201 to 368 |

**No destructible scenery, boost pads, moving obstacles or map-specific rules exist on either map.** Bellshot Bay's lack of water danger is the clearest missed chance, because the map looks as though it should have it.

**Choosing a map.** Pick a picture on the title screen or, as host, a button in the lobby. The choice locks during a match. There is no vote, random choice or rotation, and changing maps between matches requires returning to the lobby.

## Modes

| Mode | State | Notes |
|---|---|---|
| Solo practice | **VERIFIED** | All weapons on number keys, four drills, dummies that fire on command, unlimited time, no score target |
| Free-for-all, online | **VERIFIED** | 2 to 8 players, 5 minutes |
| Team battle | MISSING | No team concept in the rules |
| Racing | MISSING | No laps, checkpoints or track. Parked by the brief |
| Custom games | MISSING | The host can only choose the map |
| Play against computer drivers | MISSING | Dummies are targets, not opponents |

## Match flow

| Stage | What happens |
|---|---|
| Invite | Link or 6-character code. The name is remembered |
| Lobby | Real karts on show, map choice, look changes, remove a player. No ready check |
| Countdown | 3 s, silent |
| Match | 300 s fixed. Live standings, knockout feed, Tab scoreboard |
| Knockout | 2 s wait with the culprit named, then 1.5 s of protection |
| Late arrival | Enters at once with 0 knockouts |
| End | Most knockouts wins, then fewest deaths. Full ties share the win |
| Results | Ranking, then each winner's victory animation in turn |
| Next | Host presses Rematch, or returns to the lobby |

**Differences from the project brief.** The brief asks for 180 s, late joiners waiting for the next round, and equal knockouts sharing the win. The game does otherwise in all three. These may be deliberate, but no recorded decision was found.

**Gaps**
- If nobody scores and nobody dies, **every player wins** and all the victory animations play in turn.
- There is no overtime or sudden death.
- The countdown and the last seconds have no sound.
- Only the host can start a rematch. If the host walks away without closing the page, everyone waits.
- There are no awards such as longest streak or best shot.

## First-time journey

| Step | Works? | Friction |
|---|---|---|
| Open the link | Yes | The repository's public link leads to the copy without multiplayer |
| Understand the title screen | Yes | None seen |
| Create a room and invite | Yes, about four actions | None seen |
| Friend joins | Yes, name and one button | None seen |
| Learn the controls | **Practice only** | Invited friends get no explanation online |
| Play, finish, rematch | Yes | No sound at the start or end |
| Come back tomorrow | Look, name and map are remembered | Nothing else is |
