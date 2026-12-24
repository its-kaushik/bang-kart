# 09 · Team contributions

From the Git history of `origin/main` at `822a591`. All work is dated 24 December 2026. Line counts are per commit, include tests, documents and data, and do not measure effort. Commits written with AI tools appear under the person who committed them.

## Who built what

| Contributor | Commits on main | Main contributions |
|---|---|---|
| Mayank Kaushik | 24, including merges | Driving, Depot 07, cel-shaded look, combat and all eight weapons, meme voice system, garage, 12 drivers, 6 bodies, cosmetics, trails, knockout effects, victory animations, saved looks |
| Saksham Bhatia (also `saksham-unberry`) | 8, including merges | All online multiplayer, Bellshot Bay, the title screen, Fly.io files |
| Yashneet | 2 | Engine, driving, collision, weapon and menu sounds |

## Work from other developers, in detail

| Commit | Author | What it added | Size | State in the game |
|---|---|---|---|---|
| `b6944e9` | Saksham | Private rooms, lobby, server simulation, prediction, results, rematch | +4,908 lines, 65 files | Connected and working |
| `4b70de6` | Saksham | Fix for the online clock running ahead after a page freeze | +92 | Connected |
| `e43e8bf` | Saksham | `Dockerfile`, `fly.toml`, `DEPLOYMENT.md` | +95 | Present. Fly.io itself is not in use |
| `b263635` | Saksham | Bellshot Bay with two driving levels, map choice, new title screen | +4,849 lines, 94 files | Connected and working |
| `7198e78` | Yashneet | Generated engines for all six bodies, skids, impacts, weapons and menu sounds | +976 lines, 17 files | Connected |

## Merge history

| PR | Content | Merged |
|---|---|---|
| #1 | Victory animations | 24 Dec |
| #2 | Trails and knockout effects | 24 Dec |
| #3, #4 | Multiplayer, clock fix, deployment files | 24 Dec |
| #5 | Animated cosmetics in game | 24 Dec |
| #6 | Bellshot Bay | 24 Dec |
| #7 | Saved looks | 24 Dec |

No merge regression was found: type checks, unit tests and the merged features were checked together on this revision.

## Not in main

| Branch | Author | Content | Status |
|---|---|---|---|
| `feature/kart-audio-v3`, **PR #8, open** | Yashneet | 85 licensed recordings (3.43 MB) replacing most generated sounds, a low-health heartbeat, surface-specific impacts, a build tool | Reported as conflicting on GitHub. A trial merge found **one conflict, in `PROGRESS.md`**. The code merges automatically, but the merged result was not built or tested here |
| `feature/realistic-audio` | Yashneet | Earlier version of the same work | Superseded by PR #8 |
| `feature/animated-cosmetics` | Mayank | One empty redeploy commit | Nothing to merge |

**Repository state during the audit.** Local `main` was 20 commits behind `origin/main`. The checked-out branch `feature/loadout-saving` had exactly the same files as `origin/main`. Neither was changed.

## Documents that disagree with the code

| Document says | Reality |
|---|---|
| Nothing has been deployed | Railway and Vercel both serve this revision |
| The repository is private (`PROGRESS.md`) | It is public on GitHub, with uncleared meme recordings in it |
| Bellshot Bay is on its own branch, "Nothing is committed" | Merged in PR #6 |
| Match length 180 s, equal KOs share the win, late joiners wait (project brief) | 300 s, ties broken by fewest deaths, late joiners enter at once |
| `PARALLEL_DEVELOPMENT.md`: no multiplayer backend | Written before multiplayer existed |
