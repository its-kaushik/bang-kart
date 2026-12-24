# 01 · Executive summary

**Kart Arena** is a free-for-all kart combat game in the browser, with cel-shaded graphics and Indian meme humour. Friends join a private room by link and fight for five minutes with weapons from crates.

| | |
|---|---|
| Audited commit | `822a591de315afe296ae8a773f139cc130800c8d`, latest `origin/main` |
| Audit date | 24 December 2026 |
| Method | Code reading, all project tests, and scripted play in real Chrome sessions. No human playtest |
| Features checked | 123 |

![Title screen](screenshots/screens/02-title-bellshot-bay.jpg)

## Verdict

**The foundation is strong and the game is playable today. The next gains come from movement, variety and a real playtest, not from more infrastructure.**

A full five-minute match ran correctly on an ordinary server with four separate players. It covered joining by link, a late arrival, a dropped connection, matching results and a victory animation. For a project whose whole history fits in one day, the engineering quality is unusually high.

The game is thinner than its presentation suggests. The garage offers 54 finished cosmetics, while combat has 8 weapons, one mode and no boost. Most of the promised meme powers do not exist yet.

## At a glance

| Status | Features |
|---|---|
| VERIFIED | 69 |
| IMPLEMENTED | 2 |
| PARTIAL | 3 |
| PREVIEW ONLY | 1 |
| DISCONNECTED | 2 |
| BROKEN | 2 |
| MISSING | 44 |

| Area | State |
|---|---|
| Driving | Works well. No boost, jump or drift reward |
| Weapons | 8 of 8 built weapons work. 6 standard and 3 special, with the flamethrower counted in both |
| Specials | **3 of 14**. The other 11 have only a voice line |
| Maps | 2, both playable alone and online |
| Modes | 2: solo practice and online free-for-all |
| Multiplayer | Works for 2 to 8 friends in private rooms |
| Cosmetics | 54 across eight categories. The 6 trails show only in the garage |
| Tests | 1,105 unit and network tests pass. Browser tests: 133 passed, 0 failed |
| Speed | 60 fps on an Apple M5. Ordinary laptops not tested |

## Five most urgent concerns

1. **The public link is wrong.** The repository's homepage opens a copy at Vercel where creating a room always fails. A working copy runs on Railway.
2. **Invited friends are never shown the controls.** The help card appears only in practice.
3. **The meme recordings are not cleared for use**, and they are in a public repository and on public sites. One is explicit and on by default.
4. **Fights lack depth.** Movement has no payoff, three of the eight crates rarely or never score, and simulated results favour the flamethrower heavily.
5. **Leaving can be rewarded.** Anyone away for over 3 s returns with full health and no death, and leavers vanish from the results.

## Strongest assets

- One set of game rules shared by practice, server and browser.
- Clear, characterful art made entirely in code, so the first load is only 1.4 MB.
- Two genuinely original weapons: the timed cricket bat and the horn.
- Knockout and victory effects that are funny to watch.
- Thorough automated tests.

## Recommended next step

A short **"Friends' night"** milestone: one correct link, controls shown online, the leaving loophole closed, a decision on the recordings, drift-to-boost with the finished trails, and a real playtest with 6 to 8 people. Details are in file 10.

## What this audit could not establish

- Whether the game is fun. Nobody played it for this report.
- How it sounds.
- How it runs on ordinary laptops, phones, Safari or Firefox.
- How it plays between people on different home networks.

## Files

| File | Content |
|---|---|
| 02 | Every feature with its status |
| 03 | Driving, weapons, balance, problems and opportunities |
| 04 | Multiplayer design and test results |
| 05 | Maps, modes and match flow |
| 06 | Audio and cosmetics |
| 07 | Architecture |
| 08 | Bugs and performance |
| 09 | Who built what, and unmerged work |
| 10 | Roadmap |
