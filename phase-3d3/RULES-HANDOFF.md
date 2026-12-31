# Phase 3D.3 · Rules and networking handoff

Branch `feature/phase-3d-03-rules`, worktree `kart-3d03-rules`, on `6f33f06`. Nothing is committed. Interface: `phase-3d3/CONTRACT.md`.
Implemented and tested here. Not yet seen in a browser, and not owner-approved.

## Files

New, untracked: take these along when integrating.

| File | What |
| --- | --- |
| `src/shared/combat/tow.ts` | Hook, cable, throw, and the helpers for the view |
| `src/shared/combat/cable.ts` | Ending a cable. Apart from `tow.ts` because `damage.ts` needs it |
| `src/shared/combat/maaro.ts` | Burst, blast and the helpers for the view |
| `src/shared/combat/hands.ts` | When bots and dummies press the second time |
| `src/shared/combat/weapons/tow.ts`, `weapons/maaro.ts` | The two items |
| `tests/combat/tow.test.ts`, `tests/combat/maaro.test.ts` | Rules |
| `tests/net/copWeapons.test.ts`, `tests/net/copLive.test.ts` | Snapshot, late input, reconnect; real sockets at 0 and 150 ms |
| `phase-3d3/CONTRACT.md`, `phase-3d3/RULES-HANDOFF.md` | |

`PHASE_3D_3.md` is the brief and was already there.

Changed in `src/shared/combat`: `config`, `types`, `world`, `damage`, `contacts`, `ram`, `parcels`, `dodge`, `projectiles`, `deflect`, `practice`, `sparring`, `weapons/{index,weapon,shield,bat,horn}`.
Elsewhere: `shared/kart.ts` and `shared/relief.ts` (one optional `towed` flag, off for everyone else), `shared/bots/bot.ts`, `shared/net/{codec,config,rules}.ts`, `server/room.ts`, `client/net/predictor.ts`.
Tests that counted twelve items or named protocol 11: `bots`, `combat/{boost,control,trickTogether}`, `net/{meme,strikeLive}`.

## Tuning

All in `TOW` and `MAARO` in `combat/config.ts`. The numbers of the brief are as written. Chosen here:

| Value | Now | Why |
| --- | --- | --- |
| `pull`, `topSpeed` | 140 m/s², 28 m/s | With 90 and no limit, a long hard turn stretched the cable to 18 m and snapped it. Now it holds 8 to 12 m |
| `grip` | 1.2 | Keeps the sideways speed, so it swings wide |
| `brake`, `settle` | 60 m/s², 0.9 s | Not reeled into the back of the towing kart |
| `fling.fullSwing` | 18 m/s | A full-speed turn gets there in about 2 s |
| `fling.weak`, `strong` | 3, 9 m/s | The arrow turns from the nose to the swing without a jump |

## For the integrator

1. Icons and models: `ICONS` (`icons.ts:8`) and `mounted` (`models.ts:70`) need `tow` and `maaro`. These are the only two type errors here: TS2739, "missing the following properties: maaro, tow". They were left as they are. Until then the client does not typecheck and an equipped kart has no model.
2. `main.ts`, `combatView.ts`, `practiceTools.ts` (`HELP` and the item buttons), README and PROGRESS.md are untouched. Existing keys keep their meaning.
3. No new input wiring. `Keyboard.read` already reports `dropped`, and that is what cancels a held blast.
4. `combatView`'s projectile drawing meets a new kind, `hook`.
5. Voice lines follow from `power` 5 and 9 through the existing `activate`. Both recordings are in `public/audio/vo_original`.
6. Protocol 12: old pages are told to reload.

## Checks

- `vitest run` on 36 impacted files, one at a time: 633 passed. No full suite, as asked.
- `npm run typecheck`: the two errors above and no others.
- Not run: a build, a browser, Playwright, port 5196, frame times.

## Known limits

- **Throws are short on level ground.** 3 m/s up and 22 m/s² of gravity is 0.27 s of flight, and landing ends the throw. That is 4.5 m from standing and 8 m at full swing, and the 0.7 s never run out there. This follows the brief. To reach further, raise `TOW.fling.up`: 6 doubles it.
- Full throttle straight away from the towing kart gains the captive about half a metre. Their control is in steering, braking, jumping and shooting.
- Online, a hook that touches somebody hangs there until the server answers, about one round trip.
- With the line gone for good, a tow and Maaro end after 3 s with nothing going off. A towing driver lets go at once.
- A late key press counts from when it was really pressed, but never past the deadline: the server's clock decides that.
- Bots, over 20 simulated matches of two minutes with eight of them: about half of their hooks catch, and 10 of 54 throws hit a third kart. About 60% of their Maaros puff, mostly because the shot they saw coming missed. Knockouts per match fell from 23.8 to 20.9 on Depot 07 and from 24.1 to 17.7 on Bellshot Bay, compared with the same matches without the two items.
