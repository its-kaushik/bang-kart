# Phase 2B | Special weapons and power-ups

**For Claude Code or Codex CLI** — The owner reports Phase 2A complete. The 14 powers below are approved. Batch order, controls beyond Phase 2A, balance values and edge cases are proposed defaults for playtesting. Keep the original IDs so the owner's earlier references still work. IDs 11 and 15 are intentionally absent.

## Kickoff prompt

> Read PHASE_2B.md, the repo instructions and PROGRESS.md if present. Inspect the actual Phase 2A build. Implement and verify only Batch 2B.1, including its solo test setup. Preserve the existing game and work in this checkout. Give me the local URL, controls, test results and a short playtest checklist. Stop after 2B.1 for feedback.

## Working rules

- Check the current implementation before editing. Preserve kart handling, camera, arena, cel-shaded visuals, existing controls, normal pickups and HUD. Inspect the six Phase 2A items and existing tests. Fix only regressions that block the assigned batch. Report any other gaps.
- Use the current project conventions. Keep changes local to the assigned gameplay and presentation needs. No repo restructure, multiplayer build, new mode, extra powers or unrelated graphics pass.
- Keep **one equipped slot**. A timed effect already in the world can continue after its item is spent. A bomb stuck to a victim is a status, so it does not consume their weapon. A controllable multi-use item holds its slot until spent or expired. Never require a second inventory slot. Use another kart or a scripted test event for two-player combos.
- Keep new items selectable in a development-only practice picker until the owner approves balancing them into normal crates. Preserve existing shortcuts. Use stable IDs and human-readable names. Place starting values near existing tuning settings.
- Use simulation time for hits, timers and ability windows. Resolve each impact once, update ownership on deflection, and prevent immediate repeated hits from overlapping colliders. Clear temporary player effects on death, reset or session exit. Avoid unbounded particles, copies or spawned objects.
- Update the existing HUD minimally to show charges, time left and relevant feedback. Keep the road visible. Feedback must work with audio muted.
- Run the project's relevant tests, type checks and build. Exercise browser gameplay when available. Keep the handoff short and follow the repository's rules for PROGRESS.md. Separate automated results, observed gameplay and checks still pending. Do not advance to the next batch automatically.

## Audio rule for all 14 powers

One short activation voice cue per item use, typically 1–2 seconds. Never loop it or restart it for each damage tick, bat swing, chappal catch, clone, transfer, second-stage release or flamethrower tap. A fresh pickup creates a fresh use. Play the relevant weapon sound only while its action is happening. Impacts have their own sound. A held flame trigger must stop its sound when released and resume without repeating the dialogue.

Respect existing mute and volume controls. Prioritise the local activation over competing voices and limit distant cues. Keep invisibility activation private to its user. Only use available, cleared audio. Where assets are missing, add the appropriate cue events, a development-only text indicator and a list of missing cues for Phase 2C. Do not download clips, imitate a real person's voice or block combat on missing audio.

## 2B.1 | First playtest — can I turn an attack back on my friend?

Build the following three together. They use existing projectiles and the existing flamethrower. Make the timing visible enough that a missed shot feels understandable.

### #16 Gully Cricket

- Equip a large stylised cricket bat with three swings. A fresh Space press takes one swing. Holding Space cannot consume all three. Start with a 0.25 s active window, a 0.10 s perfect window at its centre and 0.45 s between swings.
- Sweep a short arc in front of the kart. Return incoming rockets and grenades along the kart's forward direction. A normal return keeps the incoming speed. A perfect hit multiplies speed by 1.5, capped at twice the original launch speed. Keep grenade fuse time. A bat can also knock away a nearby kart once per swing.
- Credit the batter for subsequent projectile damage. No repeated collisions with the bat or instant self-hit. Show **SIXER!** only on perfect contact. Keep a clean miss obvious.
- Voice cue *Aane de, aane de!* on the first swing. Use a swish for misses and a sharp bat crack for contact.

### #13 Jaldi Wahan Se Hato

- One Space press fires a broad loudspeaker shockwave. Start with a 90° forward cone, 12 m range and a small backward recoil. Apply one outward impulse to each kart, rocket, grenade and mine in unobstructed range. No damage from the wave itself.
- A redirected rocket or grenade credits the horn user. A displaced mine keeps its owner and arming state. Preserve live fuses. Walls block the wave. Clamp recoil and knockback to keep karts inside the map. Reuse airborne behaviour if present. Do not build aerial driving for this batch.
- Voice cue *Jaldi wahan se hato!* Use a single bass thump and a visible expanding pressure ring.

### #6 MKB Aag

- Upgrade the existing flamethrower in place. Retain five seconds of usable fuel and 40 direct damage per second. Releasing Space conserves remaining fuel and resets the widening cone.
- Sustained fire gradually widens the cone and adds mild recoil. Preserve steering control. After contact ends, apply 5 damage per second for up to two seconds. Refresh the burn timer without stacking damage. Never deal direct and lingering damage simultaneously.
- Directly ignited karts leave brief fire trails. Trail contact can ignite a second kart, but that secondary burn creates no further trail. Cap active segments and prevent damage through cover. Shields block new ignition and damage during protection. Clear burn on respawn.
- Voice cue *Ma ka bhosda, AAAAGGG!* once when this tank first fires. Flame loop only during firing, brief ignition effect on target contact.

### Solo test setup and acceptance

The existing practice targets may be passive. Make the mechanics playable even without another human. Add a developer-only, repeatable practice action to fire one telegraphed rocket from a dummy down a clear lane towards the player. Reuse the real projectile simulation. Allow a grenade and a parked mine to be spawned for testing. No full bot AI required.

1. Stand in the lane. Miss a rocket, then return the next one with the bat. Verify exactly one hit and correct KO credit. Compare an early swing to a perfect swing. Try holding Space.
2. Redirect a live grenade and a rocket with the horn. Check that an armed mine moves, a target behind cover stays still, and recoil cannot clip through walls.
3. Fire one fuel tank in three bursts. Expect one voice trigger, three flame starts and three stops. Test burn expiry, a second-generation victim, shields and reset during firing.
4. Confirm the other Phase 2A items, pickup cooldown, damage, respawn, steering and camera still behave as before. If available, compare scripted outcomes at 30 and 60 rendered FPS.
5. Report precise steps to reproduce these interactions and stop for owner feedback.

## 2B.2 | Chases and skill shots

| ID and power | Implementation target | Activation cue and effects |
| --- | --- | --- |
| #2 Legendary Chappal | Throw a returning slipper. Drive into its return path to catch it. Each catch increases size, speed and damage up to a cap. Five catches unlock a giant golden throw. Missing costs HP and ends the chain. A perfect cricket return can send it back at up to 3× base speed. | *Aaj toh tu gaya beta!* / spinning whoosh, slap |
| #3 Pass the Parcel | A sticky bomb transfers on kart contact. Eight-second timer never resets. Require separation before another transfer. Grow the bomb and accelerate the ticking. Detonate once on the final carrier. | *Abhi maza aayega na bhidu!* / accelerating ticks, blast |
| #5 Delhi Traffic Police | Hook one kart for four seconds. Let the victim steer and fire. Tow and swing them using a bounded pull. Break on solid obstruction, excessive separation, expiry or death. | *Gaadi side mein laga!* / hook, chain tension, siren |
| #12 Control Uday, Control | One aimed projectile reverses the victim's steering for four seconds. Keep accelerator and brake unchanged. Add visual wobble and a question mark. No stacking or extension. | *Control Uday, control!* / springs, tyre squeal |

**Gate** — Test each power against a moving target. Verify a last-second bomb transfer, bat versus chappal, a towed kart using flames, and steering restoration after KO. Add a scripted practice trigger if needed.

## 2B.3 | Projectile interactions

| ID and power | Implementation target | Activation cue and effects |
| --- | --- | --- |
| #1 Ruko Zara, Sabar Karo | Freeze nearby incoming projectiles for up to three seconds. Space releases them along your heading. Pause projectile fuses while frozen. An attached Parcel keeps ticking. | *Ruko zara, sabar karo!* / time distortion, ticking |
| #4 Paisa Double | Place a temporary gate that doubles eligible projectiles crossing it in either direction, including enemy shots. Each original and its copy can duplicate only once across all gates. Preserve owner and remaining fuse. | *25 din mein paisa double!* / cash register, duplication pulse |
| #9 Maaro Mujhe Maaro | Absorb incoming damage for four seconds. Inflate visually without enlarging collision geometry. Release a capped radial shockwave proportional to damage absorbed. Prevent self-charging and feedback loops. | *Maaro mujhe maaro!* / rising charge, bass blast |
| #7 Airstrike | Hold Space to aim a line, release to confirm. Show a clear two-second warning before a sequence of falling bombs. Allow self-damage. Leave space to dodge. | *Location mil gayi hai!* / incoming jet, warning siren, impacts |

**Gate** — Test frozen and batted airstrike bombs, airstrike absorption, towing into the marked zone and a chappal through a portal. A duplicated chappal gets a second return path but cannot award a second inventory item. Bound shot counts. No recursive duplication.

## 2B.4 | Stealth, deception and vertical movement

| ID and power | Implementation target | Activation cue and effects |
| --- | --- | --- |
| #8 Mr. India | Eight seconds of invisibility. Hide name and HP from opponents. Retain faint tyre marks and engine noise. First qualifying high-speed ram grants at most one takedown and ends stealth. Shields prevent the KO. Damage breaks stealth. Red-lit zones temporarily reveal the kart. | *Gayab!* privately / shimmer, optional rare takedown reaction |
| #14 Teen Guna Lagaan | Three decoys mimic appearance, name and HP for eight seconds. Each follows its own path. Space swaps with one safe clone once. Hits burst clones into confetti. Copies of an attached Parcel show the clock but only the real bomb can detonate. | *Asli kaun hai, bhosdike?* / duplication pops, confetti |
| #10 Utha Le Re Baba | A giant cartoon hand lifts the kart for four seconds. Permit horizontal steering and a Space-triggered ground slam. Auto-land on timeout. Resolve landing on valid ground, clear of solids. An attached bomb keeps ticking. | *Utha le re baba!* / lift, rushing wind, slam |

**Gate** — Verify the single takedown limit, red-light reveal, decoy swap near walls and a Parcel carried by a cloaked, cloned or airborne kart. Keep the Parcel's warning audible. Restore visibility, input, camera and collision on every exit path.

## After the four playtests

Record approved values, unresolved combinations, missing sound assets and any performance issues. Keep rarity weights provisional. Ask for the owner's playtest decisions before changing the live crate distribution or starting Phase 2C.
