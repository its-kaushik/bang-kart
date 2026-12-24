# 08 · Bugs and performance

## Test environment

| Item | Value |
|---|---|
| Computer | Apple M5, 10 cores, 24 GB memory, macOS |
| Browser | Chrome 159, headless, using the real graphics chip through Metal |
| Node | 24.16.0 |
| Build | Production build of `822a591`, in a separate worktree |
| Date | 24 December 2026 |

This is a fast computer. **The results say little about ordinary laptops.**

## Automated checks

| Check | Result |
|---|---|
| Type checks | Pass |
| Production build | Pass, with a warning about bundle size |
| Unit and simulation tests | **1,067 of 1,067 pass** |
| Network tests | **38 of 38 pass** |
| Browser tests, one worker | **133 passed, 0 failed** |
| Known vulnerabilities in runtime packages | 0 |
| Lint, continuous integration | None exist |

## Defects found

| # | Severity | Problem | How to see it | Where |
|---|---|---|---|---|
| 1 | **High** | The public homepage link cannot host or join rooms | Open `bang-kart.vercel.app`, create a room | Hosting |
| 2 | **High** | Players joining online never see the controls | Follow an invite link on a fresh browser | `src/client/screens/screens.css:144` |
| 3 | Medium | Leaving for over 3 s restores full health with no death | Refresh slowly, or close and reopen the tab at low health | `src/server/room.ts:117` |
| 4 | Medium | A player who leaves is removed from the results, even when leading | Leave, then wait for the end | `src/server/room.ts`, `remove` and `finish` |
| 5 | Medium | One computer can use up every room | Open 200 connections that each create a room | `src/server/game.ts` |
| 6 | Low | A removed player can rejoin with the same code | Remove, then rejoin | `src/server/game.ts` |
| 7 | Low | Everyone wins a match with no knockouts and no deaths | Start a match and wait | `src/shared/net/rules.ts` |
| 8 | Low | Escape does nothing in Create room and Join room while typing. The text field is focused on opening | Open Create room, press Escape | `src/client/input.ts:45` |
| 9 | Low | Pop-up messages have lost their padding, so text touches the box edge | Have the other player leave | `src/client/screens/screens.css` |
| 10 | Low | On an upright phone the controls card covers the weapon panel | `screenshots/responsive/phone-portrait-practice.jpg` | `src/client/style.css` |
| 11 | Low | On large screens the practice panel and pause menu stay small | `screenshots/responsive/desktop-1080p-practice.jpg` | `src/client/combat/practiceTools.css` |

Items 3, 4 and 7 follow from the current rules and may be deliberate. They are listed because they can surprise players.

**No crash, failed asset or console error appeared in the solo, garage, map, phone-size and short multiplayer runs.**

## Frame rate

At the normal 60 frames a second cap, every solo case held **59.9 fps, with 99% of frames at 16.8 ms**: both maps, driving and fighting, at 1280 × 720 and 1920 × 1080. One of the browsers in the four-player match also held 60 fps for the whole match, with no frame over 16.8 ms.

**Eight players**, from the project's browser tests: 60 fps with one real browser and seven simulated players, and 60 fps in the three browsers measured while eight real ones shared this computer. 95% of frames were under 17.7 ms.

With the cap removed:

| Case | Mean frame | 99% of frames under |
|---|---|---|
| Depot 07 1280x720 driving | 1.61 ms | 4.9 ms |
| Depot 07 1280x720 fighting | 1.62 ms | 4.9 ms |
| Depot 07 1920x1080 driving | 1.75 ms | 4.7 ms |
| Depot 07 1920x1080 fighting | 1.7 ms | 4.6 ms |
| Bellshot Bay 1280x720 driving | 1.91 ms | 4.6 ms |
| Bellshot Bay 1280x720 fighting | 1.74 ms | 3.5 ms |
| Bellshot Bay 1920x1080 driving | 2.49 ms | 5.1 ms |
| Bellshot Bay 1920x1080 fighting | 2.37 ms | 4 ms |


- Uncapped fighting runs had four pauses each, of about 100 to 135 ms at worst. They did not appear in the capped runs, and the cause was not found.
- With Chrome's processor slowed six times, Bellshot Bay still held 60 fps. That setting does not slow the graphics chip, so it does not stand in for a weak laptop.

## Scene cost

| Map, practice | Draw calls | Triangles per frame |
|---|---|---|
| Depot 07 | 115 to 297 | 303,000 to 555,000 |
| Bellshot Bay | 201 to 368 | 834,000 to 1,100,000 |

Bellshot Bay costs roughly twice as much as Depot 07. It is the map to watch on integrated graphics.

## Loading

| Measure | Local | 10 Mbit/s with 40 ms delay (simulated) |
|---|---|---|
| Ready to use | 0.35 s | 0.85 s |
| Downloaded in the first seconds | 1.4 MB | 1.4 MB |

The live sites were ready in 1.4 s (Railway) and 2.1 s (Vercel) on the audit connection.

| Build part | Size |
|---|---|
| Whole site on disk | 7.2 MB, including compressed copies |
| Script | 1,116 kB, 342 kB compressed |
| Styles | 40 kB, 9 kB compressed |
| Audio | 4.7 MB of uncompressed WAV. 11 voice lines (about 1.6 MB) load only from the F8 panel |
| Models | None. They are generated in code |

## Memory

Sampled every 30 s through the full match, after forcing clean-up:

| Second | Memory | Shapes on the graphics chip | Textures |
|---|---|---|---|
| 3 | 13 MB | 96 | 36 |
| 30 | 13.5 MB | 139 | 40 |
| 60 | 14 MB | 145 | 40 |
| 90 | 14.6 MB | 177 | 40 |
| 120 | 14.7 MB | 187 | 40 |
| 150 | 14.9 MB | 187 | 40 |
| 180 | 15 MB | 187 | 40 |
| 210 | 15 MB | 187 | 40 |
| 240 | 15.1 MB | 187 | 40 |
| 270 | 15 MB | 187 | 40 |


Memory levelled off at about 15 MB after two minutes, and shapes and textures stopped growing. **No leak was seen in a five-minute match.** Longer sessions were not measured.

## Technical debt

| Item | Effect |
|---|---|
| No automated checks before merging | Breakage is found by hand |
| `src/client/main.ts` wires everything | Merge conflicts |
| One large script bundle | Slower first load as content grows |
| About 130 MB of phase pictures and notes in the repository | Slow clones and builds |
| Out-of-date documents | See file 09 |
| Two unused functions, `inTide` and `pastShore`, prepared for water effects | Trivial |
| Trails, 11 voice lines and server match length | Finished parts waiting for a feature |

## Not tested

- Integrated graphics, Windows, older computers, real phones, Safari, Firefox.
- How anything sounds.
- Screen readers and photosensitivity.
- Sessions longer than one match.

**About the pictures.** All come from the running game. A private network address was painted out of five lobby pictures. In `practice/03-knocked-out.jpg` and `garage/13-black-hole-knockout.jpg`, "your own machine gun" appears because the audit script applied the damage.
