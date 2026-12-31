# Kart Arena · Phase 3D | Special meme weapons

**Current assignment — 3D.1 only.** Add Legendary Chappal and Pass the Parcel on top of merged Build 05.5. Pause Build 06. The six-batch order and the detailed tuning below are proposals for playtesting. Keep numbers easy to change. No gameplay changes have been made by this document.

## 1 · Start in three sessions

1. Put this file in the repository root. From a local Codex CLI session, use prompt A below to prepare the two worktrees from current remote main. Keep this file available in both, including if it is still untracked.
2. Give prompts B and C to separate Claude Code sessions in the indicated worktrees. They can work simultaneously. One owns the behaviour of both items and one owns how both look and sound. This avoids competing edits to the item registry, input, damage and network code.
3. When both finish, give prompt D to Codex. Test the integrated game before moving to another batch. Preserve all unrelated team contributions and the existing local comparison builds. No production release is requested.

## 2 · The full approved backlog

Keep the original design numbers for cross-reference. They are not network IDs, key bindings or positions in the weapon array. The existing specials are MKB Aag, Gully Cricket and Jaldi Wahan Se Hato. MKB Aag already occupies the flamethrower slot. The earlier inventory counted eight distinct playable items. Verify the latest main before adding anything.

| Batch | Approved powers | Decisive playtest |
|---|---|---|
| **3D.1** | **#2 Legendary Chappal** and **#3 Pass the Parcel** | Bat a golden chappal back at its owner. With 0.5 seconds left, pass a live parcel to the person who fired it. |
| 3D.2 | #12 Control Uday, Control and #7 Airstrike | Reverse steering for four seconds without stacking. Confirm a two-second warning gives a driver time to escape a bombing lane. The caller can be caught too. |
| 3D.3 | #5 Delhi Traffic Police and #9 Maaro Mujhe Maaro | A towed driver can still fight back during the four-second tow. Absorb damage for four seconds and release one bounded shockwave. Prevent two absorbers from charging each other forever. |
| 3D.4 | #1 Ruko Zara, Sabar Karo and #4 Paisa Double | Freeze nearby projectiles for up to three seconds, then release along the driver's heading. Each eligible shot duplicates once even across overlapping gates. Preserve owner and fuse rules. |
| 3D.5 | #10 Utha Le Re Baba | Lift for up to four seconds and land on the correct surface above or beneath the ship. Reuse the Build 06 slam if present. Otherwise schedule the landing work here and reconcile the two plans before coding it. |
| 3D.6 | #8 Mr. India and #14 Teen Guna Lagaan | Eight seconds of stealth, one high-speed takedown, shield counterplay and a private voice cue. Three decoys for eight seconds, one swap. Fake parcels display the timer but never transfer, explode or score. |

The order can change after a playtest. Finishing this backlog would give 14 approved specials and 19 distinct items overall, assuming the audited inventory has otherwise stayed the same.

## 3 · Design rules for 3D.1

- Use existing Space controls, one weapon slot, normal mystery crates and the existing practice selection tools. Add named test actions where needed without hijacking current keys. No second inventory slot or new input bit should be necessary.
- For the first playtest give both items the same weight as other ordinary items unless the current repository defines a deliberate rarity system. Preserve existing relative weights and crate timers. With eight equally weighted existing items, ten equal entries mean 10% each. Confirm the actual values. Do not implement a new rarity system.
- Use the shared simulation and server clock. Gameplay decides trajectories, catches, transfers, damage and scoring. Clients send existing input and display reconciled state. Keep practice and multiplayer consistent. Use actual surface geometry, height, horizontal speed and obstacle tests from Build 05.5.
- Use established item, attack, player-life and round identities. Keep one-shot effects stable across prediction correction and reconnect. Do not broadcast animation transforms. Update the codec, protocol compatibility check and stale-client reload message together if the payload changes. Inspect the current version first.
- Preserve all existing weapon balance, motion, stunt economy, cosmetic selections, team changes and match rules. Award one KO at most per defeated life. Use existing elimination and adrenaline handling, including the single airborne KO reward. Do not add another reward path for these weapons.
- Reuse the supplied recordings and existing mixer. Check the real cue IDs in the current project. The audit found mappings in Kart_Meme_VO/audio/cues.json and individual recordings in public/audio/vo_original/. Never use the preview compilation. Respect existing asset availability, streamer settings, mutes, local priority and spatial rules. Leave a missing cue silent and flag it. Do not retrieve or generate new voices.
- Trigger one short dialogue on the first accepted activation of each pickup. Separate weapon effects may play repeatedly. A catch, throw after a catch, bomb transfer, missed shot, kill, replay or reconnect must never restart the same activation dialogue. A genuinely new pickup gets a fresh activation.

## 4 · Legendary Chappal

**The decision** — Keep throwing for the golden version or spend the next second watching the road instead of the return cue.

### First playtest rules

1. Tap Space to throw a large spinning slipper. Reserve the slot until catch, loss or expiry. Show a distinct outbound and returning state. Start at 28 m/s, returning after 14 m or the first solid impact. Sweep the path so fast shots cannot skip targets. Pitch visually for the arc, with height and cover respected. Do not pass through the ship or container walls.
2. On the return, home toward the current living thrower. Show a catch ring and accept one fresh Space press within 0.25 s before the expected contact, counting server ticks. Accept a small timing tolerance using existing input handling. Holding the original throw cannot auto-catch. Consume the catch input so it never immediately throws again.
3. Catching preserves the item and raises its catch count. Start at 30 damage, add 10 per successful catch up to 70 before gold. Increase size and speed modestly, about 8% per catch with a cap of 1.4×. A given opponent can be hit at most once per throw across both legs. A successful sequence can hit several opponents.
4. Catch five unlocks one oversized Golden Chappal throw with 100 direct damage and piercing through multiple rivals. Consume the item after that throw. Retain normal shield and spawn protection. Announce gold visually to nearby players.
5. Missing a returning catch costs the item and deals 20 self-damage if it actually strikes the owner. A return blocked by geometry fizzles after a bounded lifetime, initially 2.5 seconds total. Losing a blocked throw costs the item without phantom damage. No KO credit for self-harm. On thrower KO or permanent departure, clear the in-flight item without spawning a replacement.
6. For the first Gully Cricket interaction, a successful bat return ends the original catch chain. The batter redirects the projectile as one final shot, gains damage credit and keeps their bat inventory. The original owner can be hit. No new chappal pickup or recursive return. Use the existing perfect-deflection rule. Test normal and golden throws. Respect the existing horn rules and explicitly document any unsupported interaction.

### Presentation

Make the rotating rubber slipper readable from the chase camera. Show the strap, a bold sole outline, short curved trail, catch timing ring, 0–5 progress and an unmistakable gold state with a shape change. Give the thrower a compact “Space · Catch” prompt. Keep the road visible. Use the supplied “Ab tu gaya beta!” recording if mapped, with separate whoosh, slap, catch, miss and gold effects. Avoid repeated dialogue.

## 5 · Pass the Parcel

**The decision** — Take the safe lane or turn back for the player who stuck the bomb on you.

### First playtest rules

1. Tap Space to fire one sticky projectile. Spend the weapon. On the first valid rival hit, attach a visible parcel and start one eight-second fuse at that server tick. A miss or solid obstacle ends the shot. A shield or spawn protection rejects the initial attachment. Use the existing projectile speed and range conventions. The carrier retains normal weapon controls.
2. The parcel is a temporary effect on the carrier, separate from their equipped weapon. Transfer only on a new qualifying kart collision. Use actual contact, vertical overlap and positive closing speed. A normal ram can transfer it without E. Harmless stationary contact, driving overhead and persistent overlap cannot transfer it.
3. Allow passing back to the original shooter. Start with a 0.35 s transfer lock and require separation before the same pair can transfer again. Keep the original detonation tick. When multiple karts qualify on one tick, use the earliest contact followed by a stable tie-break. One transfer maximum per tick. Detonation wins an exact tie with transfer.
4. For 3D.1 allow at most one live parcel on a kart. Ignore transfer to an already carrying or protected player. Activating a shield after attachment keeps the fuse running and uses the existing shield damage protection. It does not provide a new fuse.
5. Resolve one explosion at expiry. Start with 100 damage on the carrier and use the existing grenade falloff and cover checks for nearby karts, including the original shooter. Exclude the carrier from the secondary blast calculation. The last successful passer earns eligible KOs, initially the shooter. A player caught by their own blast receives no self-KO point.
6. Use the existing disconnect grace period. A brief reconnect cannot remove or restart a parcel. If the carrier is eliminated independently or removed from the field, drop it at the last valid point with the same fuse and no further transfers. Keep the original credit. Clear all parcels at round end. Never reattach to a new life.

### Presentation

Show a growing bomb with an easy-to-read countdown above the actual carrier. Display a prominent local “RAM SOMEONE” hint. Keep name, health, aim and timer readable. Use a distinct final-second pulse without rapid flashing. Drive the visible timer and increasingly fast ticks from the same deadline. Move the sound source with the parcel. A pass should sound different from detonation. Use the supplied “Abhi maza aayega na bhidu!” recording if mapped, once on firing.

## 6 · Copy-paste prompts

### A · Codex CLI — prepare the worktrees

```text
We are moving to Phase 3D.1 before Build 06. Read PHASE_3D.md, AGENTS.md,
CLAUDE.md and the latest progress notes. Inspect git status, worktrees and remotes.
Fetch origin and verify which revision on origin/main contains merged Build 05.5,
including the balance and geometry changes. Verify actual content if squash-merged.
Preserve all newer team work. Do not use the older local main or Build 05 baseline.

Prepare clean sibling worktrees on the same verified current origin/main revision.
../kart-3d01-rules    feature/phase-3d-01-rules          port 5190
../kart-3d01-view     feature/phase-3d-01-presentation   port 5191

If a name or port is occupied, preserve existing work and select a free alternative.
Make PHASE_3D.md available in both even if untracked, without overwriting newer copies.
Use the repo lockfile to install dependencies. Check the existing weapon registry,
input mapping, actual voice cue IDs and likely shared-file conflicts. Report the
common SHA, paths, ports and any deviations. Do not start implementation, repeat
regression suites, commit, push, deploy or modify production.
```

### B · Claude Code 1 — rules and networking

```text
Implement Phase 3D.1 only in the rules worktree. Read PHASE_3D.md, AGENTS.md,
CLAUDE.md and current progress. Confirm your base. Inspect actual code and reuse
existing systems. Implement Legendary Chappal and Pass the Parcel exactly as
specified in sections 3–5, including ordinary crates, practice access, combat,
collision timing, shields, Gully Cricket, correct KO attribution and lifecycle.

Own shared simulation, weapon registry, map queries, server, input interpretation,
network codec, prediction, state adapters and focused tests. Send the presentation
developer a minimal event and state contract early. Include stable item and attack IDs,
chappal leg, catch window, charge, gold and redirected ownership, plus parcel ID,
carrier, transfer, last passer, position, detonation tick and lifecycle events.
Use current repo conventions. State explicitly what was added to the wire format.

Test boundaries and rollback using section 7. Run type checks and only relevant
unit, simulation and network tests. Leave HUD, sound, renderer, main.ts, shared
view wiring and PROGRESS.md to their owners. Document interface, changed files,
tests and gaps in phase-3d1/RULES-HANDOFF.md. No later powers or Build 06.
Do not commit, push, merge, deploy or run the share script. Begin now.
```

### C · Claude Code 2 — models, HUD, effects and audio

```text
Implement Phase 3D.1 presentation only in the presentation worktree. Read
PHASE_3D.md, AGENTS.md, CLAUDE.md and current progress. Follow sections 3–5.
Build a recognizable spinning 3D chappal, catch ring, charge meter, golden throw,
bat return, sticky parcel, transfer animation, deadline-driven countdown and
explosion. Add icons, concise practice help and cue mappings. Preserve the
existing cel-shaded art direction and do not obscure the 1280×720 combat HUD.

Use existing individual meme recordings and separate action sounds. Confirm one
dialogue per pickup and no doubled ticks, throw sounds or explosions on prediction
replay. Respect spatial audio, captions, mutes and streamer settings. Show the
correct carrier to rivals. Check a low kart and a tall kart in both arenas.
Keep pending or test-only examples out of actual matches. If you cannot see the
rules worktree, use isolated test fixtures until the interface is available.

Own client visuals, HUD, existing audio hooks, icons and preview tests only.
Leave simulation, networking, central main.ts and shared combat-view plumbing
to their owners. Provide exact wiring instructions or one optional patch in
phase-3d1/HANDOFF.md. Run type checks and focused preview tests only. Report
missing sounds and label synthetic previews. Do not commit, push, merge,
deploy or implement later powers. Begin now.
```

### D · Codex CLI — after both agents finish

```text
Integrate PHASE_3D.md batch 3D.1 only. Read both handoffs and repository rules.
Verify the common base, inspect both worktrees' status including new files,
then create a separate ../kart-3d01-integration worktree on that base, port 5192.
Transfer actual scoped edits and required untracked implementation files. Preserve
the originals. Branch names alone will miss uncommitted work. Review overlaps
and any patch. Apply wiring once. Check upstream drift before a later release.

Connect real practice and online views, both weapons, normal crates, practice
selectors, hit effects, sounds, HUD and results. Verify there is no synthetic data
in gameplay. Run type checks, production build and a quick smoke test. Give me
the playable URL as soon as it works. Continue section 7 with focused checks,
reusing valid prior evidence. Do not run the entire suite or npm run share.

Update PROGRESS.md with actual IDs, tuning, checks and limitations. Report the
local multiplayer and practice URLs, any protocol change, test results, pickups
and a short clip of the last-half-second transfer if available. State whether
human play and listening remain untested. No later batches, no Build 06, no
commit, push, merge to main or deployment. Stop for playtesting.
```

## 7 · Focused checks for this pair

| Check | Expected result |
|---|---|
| Empty tank, ordinary crate and practice selection | Both items reachable. Existing powers, movement, slot rules and fuel still work. |
| Four catches, fifth catch, final throw | Correct growth, only one golden throw. No extra dialogue or auto-catch. |
| Miss, blocked return, cross-deck throw | Correct self-hit only on contact. No wall penetration or phantom return. |
| Bat a golden chappal at the thrower | One redirected shot, correct credit, no duplicated inventory or KO. |
| Parcel with 0.5 seconds left | Timer never resets. Both screens identify the same final carrier and one blast. |
| Triple contact, sustained overlap and two live parcels | One eligible transfer, no instant ping-pong, no duplicated parcel. |
| Shield, independent KO, brief reconnect and field removal | Same deadline, correct life, no duplicate damage. Match reset stops all ticks. |
| Depot rooftops and Bay ship | No cross-floor transfer, damage through cover or floating countdown on the wrong kart. |
| Two clients, normal and 150 ms simulated round trip | A catch and late pass resolve once. Check for phantom audio and compare final standings. |
| Third player joins during an active fuse | Correct current carrier and time remaining, no replay of the original voice line. |

**Human test** · Do new players discover the catch? Can they tell who has the bomb without asking? Does a last-second transfer feel earned on both screens? Record one funny fail and one confusing death before adjusting the values.
