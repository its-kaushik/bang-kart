# Phase 2C.6 · Loadout saving and online looks

Equipped looks are saved in the browser and shown to everyone online. Built and tested on `feature/loadout-saving`. The owner has not yet reviewed it.

**Boost trails still play only in the Garage, because the game has no boost.** Victory animations play online only, because practice has no win.

## What works where

| | Saved | Garage | Practice | Online |
| --- | --- | --- | --- | --- |
| Driver, body, headgear, wheels, paint, two colours | Yes | Yes | Yes | Yes |
| Knockout effect | Yes | Yes | Yes | Yes |
| Victory animation | Yes | Yes | **Pending: no win** | Yes |
| Boost trail | Yes | Yes | **Pending: no boost** | ID shared. **Pending: no boost** |

## Saving

- `src/client/loadout.ts` keeps `{ v: 1, look: { driver: 'frog', ... } }` under `kart-arena.loadout` in localStorage. IDs only.
- Damaged saves load the defaults. A removed or unknown ID resets only its own slot. Slots added later start at their default. A save from a newer version keeps what this one knows.
- To rename an ID or change the shape: raise `VERSION` and add a step to `STEPS`. Adding a cosmetic needs neither.
- If the browser blocks storage, the look works until the page closes and the Garage says so.

## Garage

- A tile now says **Preview** while it is only being looked at, and **Equipped** with a check when it is in use.
- **Equip** is new: it equips, saves and stays in the Garage. **Try in practice** and **Use this look** equip too, then leave. Anything else that closes the Garage drops the preview.
- "Look saved" shows for about two seconds, or as a short message after leaving.
- **Reset to default** asks first, then equips and saves the plain Rookie and Apex.

## Online

Looks were already part of joining and of the room view, checked by the server, and never part of snapshots. No message or server code changed. Fixed around that:

- A look equipped while the line was down, or just as a match began, was lost. It is now sent again after reconnecting or when the match ends.
- A cosmetic ID this build does not know could have crashed the lobby. Every room view is now cleaned on arrival.
- The victory track of someone who joined late was not fetched ahead of time.

A look cannot change during a match. After a refresh the room's copy wins over the saved one, so two tabs can be two players.

## Assets

All 54 were previewed, equipped, saved and read back from the player's kart by a test, and looked at as pictures by Claude: 12 drivers, 6 bodies, 6 headgear, 6 wheels, 6 paints, 6 trails, 6 knockouts, 6 victories. No asset needed changing. Existing tests cover every driver and body pair, the 90 listed style combinations, and each effect with every driver and body. Sounds were checked by code only.

## Checks

Headless Chrome on the development Mac.

- Type checks, production build and all 1,060 Vitest tests pass.
- All 130 Playwright tests passed in one full run on one worker. The Garage footer was then made slightly shorter, the 67 loadout, Garage, style, driver and multiplayer tests were run again on the production build: 66 passed. The one failure, `kart stays clear of the panel at every angle, 1024x768`, then passed 7 times out of 7. Its cause was not found, because only the first line of the error was kept.
- New: `tests/loadout.test.ts`, `tests/net/loadouts.test.ts`, `e2e/loadout.spec.ts`. They cover a first visit, refresh, a real browser restart, damaged, old and newer saves, blocked storage, reset, rapid equipping, eight knockouts in a row, a late joiner, a dropped line, a refresh mid-match and a restart.
- Two complete looks matched the default exactly for position, speed, wall contact, health, weapon and ammo over a 200-tick drive with a hit and gunfire.
- Frame rate, 8 s of driving at 1280 x 720, capped at 60: 60 fps for the default and for three full looks. 99% of frames took under 18.1 ms either way. Draw calls peaked at 246 to 255.
- 72 Garage trips with a full change of look: textures (38), shader programs (50) and built shapes (225) stayed the same, and shapes on the graphics card went from 230 to 232. The heap went from 13.0 to 13.5 MB, which was still rising slowly.

## Pictures and recordings

Take them again with `npm run dev`, then `node phase-2c6/shoot.mjs`.

- [All 54 assets](implemented/audit.jpg) · every tab on [desktop](implemented/tabs-desktop.jpg) and [mobile size](implemented/tabs-mobile.jpg)
- Preview, equip, refresh, reset on [desktop](implemented/saving-desktop.jpg) and [mobile size](implemented/saving-mobile.jpg)
- [Six saved looks in practice](implemented/practice.jpg) · [an online match with a late joiner and a refresh](implemented/online.jpg)
- Recordings, without sound: [Garage to practice, refresh and reset](implemented/garage-to-practice.mp4) · [online match](implemented/online-match.mp4)

## Limits

- Looks are saved per browser. There are no accounts, so they do not follow a player to another device. Private windows forget them.
- Two open tabs share one save. The last one to equip wins.
- Someone who joins late with a knockout effect nobody else has may cause a brief stutter the first time it plays. Not measured.
- Not tried: real phones, Safari, Firefox, integrated graphics, screen readers. Nobody has listened to the sounds or assessed the bright effects for photosensitivity.
