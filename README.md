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

Handling and camera numbers are in `src/shared/tuning.ts`, and flight and stunt balance in `src/shared/balance.ts`. Weapon, crate and health numbers are in `src/shared/combat/config.ts`. Add `?fps=30` to the dev URL to compare feel at a lower frame rate.

## Play with friends

1. Choose **Create room** and enter a name. No account is needed.
2. Send the invite link or the six-character code. Friends open the link, or choose **Join room** and type the code.
3. **Change look** opens the garage. The host starts the match once at least two players are in, and bots count.

Everyone fights everyone for five minutes, and the most KOs wins. Everyone's KOs are listed at the top left. Hold **Tab** for deaths and ping. **Escape** opens a menu while the match goes on. If your connection drops, you have 30 seconds to come back to the same seat and score, even after a refresh.

To try it alone, open two browser windows. Every tab is a separate player. On a development server the host can also start a match alone, and **F9** shows frame rate, ping and traffic (add `?netstats` elsewhere).

Network, room and match numbers are in `src/shared/net/config.ts`.

## Bots

In any room the host can add bots, fill the empty seats, and set each one to Easy, Medium or Hard. A friend who joins a full room takes a bot's seat. Bots use the same controls, kart and weapons as people. Their skill settings are in `src/shared/bots/skills.ts`.

## Combat practice

Choose **Practice** from the menu, or open `/?practice` to go straight there. It never needs the server.


Hold **E** while driving forward to boost. A full tank lasts four seconds and refills as you drive without boosting. Keep holding **E** as it runs dry and the kart goes into overboost: up to two more seconds of the same thrust, while the engine heats up. Let go before full heat. If it overheats, neither **E** nor a drift boosts for five seconds. Press **E** again after that. Overboost needs at least 20% fuel in the tank again before it can be used another time.

Drive nose first into another kart while boosting to ram it. The faster you close in, the harder it is thrown. A ram does no damage and pays 15% fuel. Two karts that ram each other head-on are both thrown back.

Press **Q** to jump, and again in the air to jump higher, once per flight. In the air, **A** or **D** with **Q** is a barrel roll and **S** with **Q** a backflip. For a front flip, tap **W** in the air just before **Q**: W held down from driving does not count, so Q then is a plain double jump.

Hold **E** in the air to fly where the nose points, for up to one and a half seconds on a full allowance. It comes back over one and a half seconds on the ground, and the **AIR** bar under your kart shows how much there is. Thrust burns fuel faster than boosting on the ground. **S** lifts the nose and a fresh press of **W** lowers it, **A** and **D** turn, and **Shift** with **A** or **D** rolls. The kart levels itself when you let go. To turn that off, untick **Level the kart by itself in the air** in the menu. Land flips and rolls upright, or jump clear of a rocket at the last moment, to earn fuel. The same trick again pays half, then a quarter, then nothing, until you mix in another or drive for five seconds. Stunts pay 25% fuel at most in any five seconds.

Hold **Shift** while turning to drift, and let go for a free boost. The longer the drift, the longer the boost: blue sparks after 0.6 seconds, orange after 1.2 and purple after 2. Keep the throttle down to use it. Hitting something loses the charge. Energy pads on the floor refill the tank: small ones add 20%, large ones fill it.

Drive through a **?** crate to get a random weapon, then use it with **Space**. You carry one weapon at a time. Crates return after five seconds. Five dummies take damage, explode and come back. They only shoot when you ask them to, or during a match.

After a knockout you wait three seconds, then press **Space** to come back. You blink and cannot be hurt for 2.5 seconds, or until you fire a weapon. Boosting, ramming and the shield do not end it.

**1** to **8** equip Rocket Launcher, Machine Gun, Grenade, Landmine, MKB Aag (flamethrower), Energy Shield, Gully Cricket and Jaldi Wahan Se Hato. **0** empties the slot. Add `?dummies=0` to the URL to drive without dummies. The practice panel (**P**) also sets up drills and has dummies fire rockets (**T**) and grenades (**G**) at you. Press **L** for the firing lane first. `PROGRESS.md` lists what to try. The shared link has all of this too.

Choosing **Practice** from the menu starts a **match**: three minutes or first to 10 KOs, you against five rivals who all hunt you. A name turns red when that rival is aiming at you. **B** goes round Easy, Hard and Off, and the choice is remembered. **O** or any drill ends the match for free practice. Weapons come only from crates during a match, so the number keys do nothing. `/?practice` opens what you last used.

## Maps

**Depot 07** is a container yard, best for a few players. Every container roof can be landed on, single or stacked. **Bellshot Bay** has a ship to drive over and under, and landmarks to fly over. The dry dock and fish market piers can be jumped onto, and the palm fort entered from above. The outer walls hold at every height.

## Garage

Press **Escape**, then **Garage** to look over your kart. Drag it, or use the left and right arrow keys. **Escape** goes back.

Choose any of 12 drivers and six kart bodies on the **Driver** and **Kart** tabs. Use the arrow keys to move between tiles and Enter or Space to select. The **Style** tab adds six hats, six wheel styles and six paint finishes, plus a primary and secondary colour for any paint. **None**, **Stock** and **Original** put each one back. The **Trail**, **KO** and **Victory** tabs hold animated effects that play on your kart when you pick them, with **Replay** and a preview sound button. KO effects show when you are knocked out, and victory animations when you win an online match. Trails play while you boost. Picking a tile only previews it. **Equip** puts it on and saves it in this browser, and **Try in practice** does the same, then resumes your run. Back or Escape cancels the preview. **Reset to default** brings back the plain kart. Friends see your saved look online. Handling, health and hit areas are identical whatever you choose.

## Sound

Sound starts after your first key press or click. **Escape** opens volume, mute and streamer settings, with a separate slider for engines. Each kart body has its own engine: pick one in the Garage to hear it. **F8** opens a panel for playing every engine, recording and effect. Files and rights are listed in `ASSETS.md`.

## Browser test frame rate

If headless Chrome caps both test runs at 30 FPS, use `KART_UNCAPPED=1 npm run test:e2e -- --workers=3` to compare the game's 30 FPS cap with uncapped rendering.

## Live game

The team plays at [bang-kart-production-9c1ea696.up.railway.app](https://bang-kart-production-9c1ea696.up.railway.app/). It redeploys on every merge to `main`, which ends running rooms. See `DEPLOYMENT.md`.

## Share a playtest link

Run `npm run build`, then `npm start`, then in a second terminal `cloudflared tunnel --url http://127.0.0.1:4173`. Share the `trycloudflare.com` link it prints. The link is public, changes on every run and works only while both commands are running. Share the production build this way, never the dev server.

To update the link, run `npm run share`, which tests and rebuilds the game, then stop and start `npm start` again. Restarting ends any running room. If a test or type check fails, keep the old one running.
