# Kart Arena

A browser kart combat game. Play online deathmatches with 2 to 8 friends in a private room, or practise alone. The plan is in `Kart_Arena_Claude_Code.md`, current status is in `PROGRESS.md` and hosting is covered in `DEPLOYMENT.md`.

Needs Node 22.12 or newer. Browser tests use an installed Google Chrome.

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Game and multiplayer server together at http://localhost:5173, with live reload. Other devices on your Wi-Fi can use the network address it prints |
| `npm run typecheck` | Type checks. `src/shared` is checked without browser types |
| `npm test` | Simulation and network tests |
| `npm run test:e2e` | Browser driving and combat tests (starts the dev server if needed) |
| `npm run build` | Type check, then build the game into `dist/` and the server into `dist-server/` |
| `npm start` | Run the built game and server at http://localhost:4173 and on your Wi-Fi |

Handling and camera numbers are all in `src/shared/tuning.ts`. Weapon, crate and health numbers are in `src/shared/combat/config.ts`. Add `?fps=30` to the dev URL to compare feel at a lower frame rate.

## Play with friends

1. Choose **Create room** and enter a name. No account is needed.
2. Send the invite link or the six-character code. Friends open the link, or choose **Join room** and type the code.
3. **Change look** opens the garage. The host starts the match once at least two players are in.

Everyone fights everyone for five minutes, and the most KOs wins. Everyone's KOs are listed at the top left. Hold **Tab** for deaths and ping. **Escape** opens a menu while the match goes on. If your connection drops, you have 30 seconds to come back to the same seat and score, even after a refresh.

To try it alone, open two browser windows. Every tab is a separate player. On a development server the host can also start a match alone, and **F9** shows frame rate, ping and traffic (add `?netstats` elsewhere).

Network, room and match numbers are in `src/shared/net/config.ts`.

## Combat practice

Choose **Practice** from the menu, or open `/?practice` to go straight there. It never needs the server.


Hold **E** while driving forward to boost. A full tank lasts four seconds and refills as you drive without boosting. If it runs dry, let go of **E** before the next one.

Hold **Shift** while turning to drift, and let go for a free boost. The longer the drift, the longer the boost: blue sparks after 0.6 seconds, orange after 1.2 and purple after 2. Keep the throttle down to use it. Hitting something loses the charge. Energy pads on the floor refill the tank: small ones add 20%, large ones fill it.

Drive through a **?** crate to get a random weapon, then use it with **Space**. You carry one weapon at a time. Crates return after five seconds. Five dummies take damage, explode and come back. They only shoot when you ask them to, or during a match.

**1** to **8** equip Rocket Launcher, Machine Gun, Grenade, Landmine, MKB Aag (flamethrower), Energy Shield, Gully Cricket and Jaldi Wahan Se Hato. **0** empties the slot. Add `?dummies=0` to the URL to drive without dummies. The practice panel (**P**) also sets up drills and has dummies fire rockets (**T**) and grenades (**G**) at you. Press **L** for the firing lane first. `PROGRESS.md` lists what to try. The shared link has all of this too.

Choosing **Practice** from the menu starts a **match**: no time limit, and the round ends when anyone reaches 10 KOs. Press Enter for a new round. It is a free-for-all with five rivals who fight each other as well as you, though some are always after you. Crates favour attack weapons here. In a match you carry two items: **Space** uses the attack weapon and **Q** the defence item (shield, bat or horn). A crate only gives what you have room for. A name turns red when that rival is aiming at you. **B** goes round Easy, Hard and Off, and the choice is remembered. **O** or any drill ends the match for free practice. Weapons come only from crates during a match, so the number keys do nothing. `/?practice` opens what you last used.

## Garage

Press **Escape**, then **Garage** to look over your kart. Drag it, or use the left and right arrow keys. **Escape** goes back.

Choose any of 12 drivers and six kart bodies on the **Driver** and **Kart** tabs. Use the arrow keys to move between tiles and Enter or Space to select. The **Style** tab adds six hats, six wheel styles and six paint finishes, plus a primary and secondary colour for any paint. **None**, **Stock** and **Original** put each one back. The **Trail**, **KO** and **Victory** tabs hold animated effects that play on your kart when you pick them, with **Replay** and a preview sound button. KO effects show when you are knocked out, and victory animations when you win an online match. Trails play while you boost. Picking a tile only previews it. **Equip** puts it on and saves it in this browser, and **Try in practice** does the same, then resumes your run. Back or Escape cancels the preview. **Reset to default** brings back the plain kart. Friends see your saved look online. Handling, health and hit areas are identical whatever you choose.

## Sound

Sound starts after your first key press or click. **Escape** opens volume, mute and streamer settings, with a separate slider for engines. Each kart body has its own engine: pick one in the Garage to hear it. **F8** opens a panel for playing every engine, recording and effect. Files and rights are listed in `ASSETS.md`.

## Browser test frame rate

If headless Chrome caps both test runs at 30 FPS, use `KART_UNCAPPED=1 npm run test:e2e -- --workers=3` to compare the game's 30 FPS cap with uncapped rendering.

## Share a playtest link

Run `npm run build`, then `npm start`, then in a second terminal `cloudflared tunnel --url http://127.0.0.1:4173`. Share the `trycloudflare.com` link it prints. The link is public, changes on every run and works only while both commands are running. Share the production build this way, never the dev server.

To update the link, run `npm run share`, which tests and rebuilds the game, then stop and start `npm start` again. Restarting ends any running room. If a test or type check fails, keep the old one running.
