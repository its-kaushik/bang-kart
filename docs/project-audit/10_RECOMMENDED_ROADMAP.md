# 10 · Recommended roadmap

These are proposals for the owner. Nothing here has been started. Each step should end with the game playable.

## Recommended next milestone: "Friends' night"

**Goal.** Six to eight friends open one link, understand the controls without help, play three matches and ask for another.

**Why this first.** The online foundation works. What is missing is a link that works for everyone, a reason to enjoy movement, and evidence from real people. More content before that test would be guesswork.

| # | Work | Size | Done when |
|---|---|---|---|
| 1 | Make one public link the official one. Point the repository homepage at the working server, and retire Vercel or connect it to that server | Small | Two people on different networks finish a match from the public link |
| 2 | Show the controls during the online countdown | Small | A first-time guest sees them without opening a menu |
| 3 | Close the leaving loophole: keep health on return, and keep leavers in the results | Small | Tests cover both |
| 4 | Decide on the voice lines: clear, re-record or remove. Consider making streamer mode the default until then | Owner decision | A written decision in `ASSETS.md` |
| 5 | Review PR #8, resolve its one text conflict, listen to it, then merge or decline | Medium | Owner has listened and the full tests pass |
| 6 | Drift-to-boost, connected to the six finished trails | Medium | Players choose to drift. Trails appear online |
| 7 | Countdown beeps, final ten seconds, win and lose sounds | Small | Heard in a full match |
| 8 | Run type checks and unit tests on every pull request | Small | A failing change cannot be merged unnoticed |
| 9 | Hold the playtest and write down what people did | Small | Notes on confusion, laughter and rematches |

**Not in this milestone:** new modes, accounts, public matchmaking or a third map.

## After that

### Milestone B · More jokes, better fights
1. **Water that matters** on Bellshot Bay, with credit to whoever pushed you. This gives the bat and horn a purpose.
2. **Tune the crates.** Reduce the share that cannot score, bring MKB Aag down and grenades up, then compare using the same simulation.
3. **Specials in batches.** Suggested order:

| Batch | Specials | Reason |
|---|---|---|
| 1 | Legendary Chappal, Control Uday, Airstrike | Clear to see, funny, and close to existing projectiles |
| 2 | Pass the Parcel, Maaro Mujhe Maaro, Delhi Traffic Police | Create stories between two players. Need new state shared online |
| 3 | Ruko Zara, Paisa Double, Utha Le Re Baba | Touch many projectiles at once, or add height |
| 4 | Mr. India, Teen Guna Lagaan | Need the server to hide or fake positions. Today every client receives every kart's true position |

### Milestone C · Reasons to return
1. Match length and score limit options.
2. Simple computer drivers to fill small rooms.
3. A team mode.
4. End-of-match awards and local statistics.
5. A shareable clip or picture of the winning moment.

### Milestone D · A wider audience
1. Controller support, then touch controls.
2. A low graphics setting, tested on an ordinary laptop.
3. Safari and Firefox checks.
4. Quick play with strangers, together with name filtering, reporting and limits per address.
5. A plan for more than one server process.

## Decisions needed from the owner

| Question | Why it matters |
|---|---|
| Should the repository stay public? | It contains uncleared recordings |
| Is 300 s with immediate late joining the intended rule? | It differs from the brief |
| Is boost approved? | Trails depend on it, and it changes the accepted driving baseline |
| Should practice's tools and debug figures stay visible to everyone? | Kept as is by an earlier decision, but they crowd a newcomer's first screen |
| Is knockout by water approved? | It changes how Bellshot Bay plays |

## How to judge progress

| Measure | Now | Suggested target |
|---|---|---|
| Real group playtests recorded | 0 found | 3 |
| Specials playable | 3 of 14 | 6 of 14 after Milestone B |
| Crates that can score | 5 of 8 | 7 of 8 |
| Players who find the controls unaided online | Not measured | All |
| Smooth play on an integrated-graphics laptop | Not tested | 60 fps at 1080p |
