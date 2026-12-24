# 03 · Gameplay and combat

**How to read this file.** *Observed* means seen in the running game or measured. *Rule* means read from the code. *Opinion* is design judgement. Nobody other than the audit scripts played the game for this report, so fun is assessed by reasoning and not by playtest.

## Driving

All values are in `src/shared/tuning.ts` and `src/shared/kart.ts`.

| Property | Value |
|---|---|
| Top speed, reverse | 22 m/s, 8 m/s |
| Time to top speed | about 1.8 s (acceleration falls from 16 to 9 m/s²) |
| Braking, coasting | 31.5 m/s², 7 m/s² |
| Turn rate | 2.7 rad/s slow, 1.95 rad/s fast. Minimum radius 3 m |
| Grip | 9.5, dropping to 2.3 on the handbrake |
| Handbrake | Turns 1.6 times faster, 65% power, extra drag 6. The slide is limited, so the kart cannot spin out |
| Wall contact | 22% bounce above 4 m/s. Karts straighten along the wall |
| Kart contact | 25% bounce, equal mass for every body |
| Gravity | 22 m/s². Only matters when dropping off the Bellshot Bay deck |
| Camera | 6 m behind (6.9 at speed), 3.5 m up, field of view 62° to 70°, avoids obstacles |

- **All six bodies drive identically.** They are cosmetic.
- **There is no boost, jump, drift reward or air control.** The handbrake slide loses speed, so it helps only in tight turns.
- **Input is keyboard only.** W A S D or arrows, Shift, Space, R (practice), Esc, Tab. There is no controller, touch or key rebinding.

## Combat rules

| Rule | Value |
|---|---|
| Health | 100. It never recovers except by respawning |
| Respawn | 2 s, then 1.5 s of protection that ends on firing |
| Weapon slot | One. You cannot swap or drop a weapon, only use it up |
| Crates | Ready again after 5 s. All eight weapons are equally likely, **12.5% each** |
| Scoring | 1 per knockout. Knocking yourself out costs nothing except a death |
| Credit | The last source of damage. No assists, and no credit for shoving someone into danger |

## The eight working weapons

All eight come from ordinary crates in practice and online. Number keys 1 to 8 also equip them in practice. All were fired in the running game (`screenshots/weapons/`) and all are covered by browser tests.

| # | Weapon | Ammo | Numbers | Effects and voice | Counterplay |
|---|---|---|---|---|---|
| 1 | **Rocket Launcher** `rocket` | 1 | 42 m/s, lasts 3 s, 100 direct, 60 splash falling to 0 over 4 m, shove 11 | Trail, blast, shake. No voice | Dodge, cover, shield, bat, horn |
| 2 | **Machine Gun** `machineGun` | 20 | 10 per hit, 10 shots a second, 48 m, instant. A knockout takes 1 s of steady hits | Muzzle flash, tracers | Break line of sight, shield |
| 3 | **Grenade** `grenade` | 2 | 1.6 s fuse, 100 within 2 m falling to 0 at 6 m, shove 15. Landing marker shown | Pulsing fuse, blast | Leave the marker, bat, horn |
| 4 | **Landmine** `landmine` | 3 | Arms in 0.8 s, lasts 15 s, 2 m trigger, 100 within 2.4 m falling to 0 at 4.5 m. Up to six per kart | Blinking light | See it and steer round it, horn pushes it |
| 5 | **MKB Aag** `flamethrower` (special 6) | 5 s fuel | 40 damage a second, 8 m, cone widens 17° to 30°, burn 5 a second for 2 s, leaves fire trails, pushes you back | Flames, fire patches, *"Maa ka bhosda, aag!"* (explicit) | Distance, cover, shield |
| 6 | **Energy Shield** `shield` | 5 s | Blocks all damage but not shoves. Warns 1.5 s before ending. You cannot fire while it holds the slot | Bubble, hum | Wait, or shove |
| 7 | **Gully Cricket** `bat` (special 16) | 3 swings | 3 m reach. A 0.1 s perfect window returns a projectile 1.5 times faster. Shove 12, **no damage** | "SIXER!", *"Sahi khel gaya!"* | Stay out of reach |
| 8 | **Jaldi Wahan Se Hato** `horn` (special 13) | 1 | 90° cone, 12 m, shove 15 falling to half, turns projectiles and pushes mines, **no damage** | Shockwave, *"Jaldi wahan se hato!"* | Stay behind or behind cover |

**The numbering overlaps.** The six standard weapons are 1 to 6. The fourteen approved specials include MKB Aag, which is the upgraded standard flamethrower. So the plan is 19 distinct weapons, and 8 exist.

## The eleven missing specials

None has any gameplay code. Each has a recorded voice line that plays only in the F8 sound panel, and each has empty slots for its effect sounds.

| Special | Approved idea |
|---|---|
| 1 Ruko Zara, Sabar Karo | Freeze nearby projectiles, then release them along your heading |
| 2 Legendary Chappal | A returning slipper that grows with every catch |
| 3 Pass the Parcel | A sticky bomb passed on by touching another kart |
| 4 Paisa Double | A gate that doubles projectiles passing through |
| 5 Delhi Traffic Police | Hook and tow a rival for 4 s |
| 7 Airstrike | Aim a line of bombs, with a 2 s warning |
| 8 Mr. India | 8 s of invisibility and one ram knockout |
| 9 Maaro Mujhe Maaro | Absorb damage for 4 s, then release it as a shockwave |
| 10 Utha Le Re Baba | A giant hand lifts the kart for a ground slam |
| 12 Control Uday, Control | Reverse a rival's steering for 4 s |
| 14 Teen Guna Lagaan | Three decoys, one of which you can swap with |

## Pacing and balance, simulated

Twelve matches per row, 300 s each, on the real game rules. Every kart used the same simple script: fetch the nearest crate, chase the nearest rival, fire when lined up. **These are not people.** The scripts never dodge, time a bat swing or play for position. Use the numbers to compare weapons and maps, not to predict real scores.

| Map and karts | KOs per 5 min match | Seconds between KOs | Self-KO share | Time holding a weapon | Mean speed |
|---|---|---|---|---|---|
| Depot 07, 2 karts | 9.3 | 32.1 | 15% | 81% | 8.7 m/s |
| Depot 07, 4 | 30.3 | 9.9 | 14% | 72% | 8.9 m/s |
| Depot 07, 8 | 82.2 | 3.7 | 15% | 67% | 8.5 m/s |
| Bellshot Bay, 2 | 5.7 | 52.9 | 12% | 53% | 13.3 m/s |
| Bellshot Bay, 4 | 19.9 | 15.1 | 10% | 57% | 10.9 m/s |
| Bellshot Bay, 8 | 57.3 | 5.2 | 8% | 59% | 10.7 m/s |

**Knockouts per crate collected, by weapon**

| Weapon | Depot 07, 2 karts | Depot 07, 4 | Depot 07, 8 | Bellshot Bay, 2 | Bellshot Bay, 4 | Bellshot Bay, 8 |
|---|---|---|---|---|---|---|
| MKB Aag (flamethrower) | 0.96 | 1.02 | 1.00 | 1.27 | 1.32 | 1.32 |
| Landmine | 0.60 | 0.91 | 1.44 | 0.70 | 0.62 | 1.02 |
| Machine Gun | 0.43 | 0.44 | 0.48 | 0.48 | 0.64 | 0.58 |
| Rocket Launcher | 0.37 | 0.29 | 0.44 | 0.17 | 0.19 | 0.37 |
| Grenade | 0.13 | 0.24 | 0.32 | 0.09 | 0.20 | 0.22 |
| Energy Shield | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| Gully Cricket | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| Jaldi Wahan Se Hato | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |

What this suggests, to be checked with people:

- **MKB Aag is the strongest crate** in most rows, at 0.96 to 1.32 knockouts each.
- **Landmines scale with crowds**, from 0.60 with two karts to 1.44 with eight. Scripts do not avoid mines, so this is overstated.
- **Grenades are the weakest damaging weapon**, at 0.09 to 0.32.
- **Three of the eight crates (37.5%) cannot score directly.** The shield and horn never can. The bat can only by returning a projectile.
- **Bellshot Bay is too large for two players.** Knockouts came every 53 s, against 5 s with eight.

## Five players' views (opinion)

| Player | Likely first ten minutes |
|---|---|
| **New player** | The title screen is clear and driving is forgiving. Practice explains the controls. **A friend who follows an invite link never sees them**, because the controls card is hidden online |
| **Casual group** | Starting is quick: one link, one name, one button. The voice lines and knockout effects give early laughs. With three voice lines and one mode, novelty may run out within a few matches |
| **Competitive player** | Prediction, clear timings and the bat's perfect window are good foundations. Movement offers little to master, and random equal crates decide many fights |
| **Low-end laptop** | There are no graphics settings to turn down. Bellshot Bay draws about 1.1 million triangles a frame. Not tested on such a machine |
| **Player with latency** | Automated runs held up at 50 to 200 ms. Your own kart responds at once. Hits are judged on the server's current positions without rewinding, so fast shots need some lead |

## Design assessment (opinion, 1 to 5)

| Quality | Score | Reason |
|---|---|---|
| Driving feel | 3 | Responsive and stable, but no burst of speed or trick to look forward to |
| Combat feel | 4 | Strong feedback: hit direction, shake, smoke at low health, distinct knockouts |
| Weapon variety | 3 | Eight weapons with real differences. Two are inventive |
| Balance | 2 | Wide spread between best and worst crates |
| Skill ceiling | 2 | The bat is the main skill. Movement adds little |
| Counterplay | 4 | Almost everything can be dodged, blocked, returned or pushed |
| Comeback | 2 | Fast respawn helps, but nothing helps a player who is behind |
| Chaos | 3 | Good with eight, thin with two |
| Humour | 3 | Excellent tone, limited quantity |
| Readability | 4 | Clear shapes, markers and warnings. The practice screen is crowded |
| Replayability | 2 | One mode, two maps, no goals or progress |
| Shareable moments | 3 | Knockout effects and victories are made for clips. The game has no replay or capture |

## Ten biggest problems

1. **The public homepage link cannot host multiplayer.** The repository points to the Vercel copy, which has no game server. *Observed.*
2. **Most of the promised humour is missing.** 11 of 14 specials do not exist. *Observed.*
3. **Movement has no payoff.** With no boost or drift reward, driving is only transport between fights. *Rule and opinion.*
4. **Invited players never see the controls.** *Observed.*
5. **A third of crates rarely score.** Shoves from the bat and horn lead nowhere, because no map has anything to be shoved into. *Rule.*
6. **You cannot play a real match alone.** No bots and no public matchmaking. Practice dummies follow fixed routes and shoot only on command. *Observed.*
7. **One mode with no options.** Always free-for-all, always five minutes. *Observed.*
8. **Leaving can beat staying.** Drop out for over 3 s and you return with full health and no death. A leader who leaves vanishes from the results. *Observed.*
9. **The voice recordings are not cleared**, and one is explicit and on by default. *Documented by the team.*
10. **Little to return for.** No statistics, unlocks, goals or match history. *Observed.*

## Ten highest-impact opportunities

1. **Drift to earn boost.** It adds skill and speed, and switches on six finished trails that players can already select.
2. **Make shoves matter.** Water that knocks you out on Bellshot Bay, with credit for whoever pushed you.
3. **Send everyone to the working link**, and check it with a real group.
4. **Show the controls during the online countdown.**
5. **Ship specials in small batches**, starting with the simplest and funniest.
6. **Give the leader a visible bounty** or a crown, so trailing players have a target.
7. **Weight crates by position and by outcome**, so trailing players draw better weapons and weak ones appear less.
8. **Add simple bots** to fill small rooms. The rules already run without a screen, which makes this practical.
9. **Offer 3, 5 and 8 minute matches or first to a score**, then a team mode.
10. **Capture the winning moment** as a short clip or picture with the victory animation.
