# Kart Arena · Phase 3B
## Boost, aerial play and collisions

**Implementation plan and CLI prompts** · 22 approved mechanics · 10 playable builds · Depot 07 and Bellshot Bay

**First playable change** — Hold E while accelerating to pull away from a flamethrower. A friend should see your equipped trail, hear the boost once and see you stop at the same point. Let that interaction work end to end before changing drift, jumping or impact damage.

The 22 mechanics are approved for development. The build order, new bindings, damage ranges, cooldowns and tuning values below are initial playtest settings. Keep them easy to change. This is a plan, with no implementation or test results claimed.

## Start here

1. Put this file in the repo root beside AGENTS.md, CLAUDE.md, PHASE_3A.md and Kart_Arena_Tracker.md. Make it available to both worktrees. An uncommitted file in one worktree will not appear in another.
2. While 3A is running, use the optional read-only prompt below in a fresh session. Keep the active 3A sessions on their assignments. Capture a no-boost comparison on the agreed 3A build before enabling 3B for friends.
3. When the 3A changes are integrated, start both agents from the same tested revision in separate worktrees. Give Codex the rules prompt and Claude the presentation prompt. If the 3A integration owner is still running final checks, keep 3B on an isolated branch and recheck against the final 3A base before combining any work. Both start with **01**. Either CLI can take either role.
4. Combine their changes on a separate integration branch or worktree using your team's normal process. Give one agent the integration prompt once both sets of files are visible together. Playtest the result. Repeat for the next build, changing the two-digit build number in each prompt.
5. Mark each build complete only after its acceptance checks. Keep the last playable revision available for comparison. Finish each session with one clear next action.

**Scope correction** — The tracker’s earlier drift experiment is now part of 3B.1. The earlier 3C water and shove experiment is covered by 3B.3. Remove that duplicate when updating the roadmap. Railway is official and audio PR #8 has merged. Preserve both. Do not reopen either task.

## Build order

| Build | Phase | What becomes playable | What to try first |
|---|---|---|---|
| 01 | 3B.1 | Manual rocket boost and all six existing trail choices | Boost past a rival down the Depot lane |
| 02 | 3B.1 | Three drift tiers and contested boost pads | Beat a friend to the pad after a tight drift |
| 03 | 3B.1 | Boost ramming, adrenaline and overboost | Try a T-bone, then release before full heat |
| 04 | 3B.2 | Tactical jump, double jump and directional flips | Clear a mine and land on the correct level of the ship |
| 05 | 3B.2 | Aerial thrust, freestyle control, stunts and perfect dodges | Dodge a rocket, roll and land cleanly |
| 06 | 3B.2 | Ground slam and aerial ramming | Bounce off a roof, then slam beside a rival |
| 07 | 3B.3 | Head-on catastrophe, human billiards and wall splat | Launch a third kart into a container and check the kill feed |
| 08 | 3B.3 | Progressive destruction and ejection seat | Compare a low-health Phantom and a high-impact Checkout KO |
| 09 | 3B.3 | Ring-outs and environmental KO credit on both maps | Horn someone into deep water and try a last-second recovery |
| 10 | 3B.3 | Destructible objects and six interactive traps | Break a shortcut, trigger a trap and watch a late joiner’s view |

## Copy-paste prompts

Each prompt references the exact build sections further down. The planning prompt is optional. The other three are reusable for all ten builds. Follow the requested build only, even when later features share a file.

### Optional · While 3A is still running

```text
Read PHASE_3B.md plus the project instructions and inspect current code.
This is a read-only preflight for build 01. Do not change tracked files,
switch branches, start implementation or interrupt active 3A sessions.
Report your actual revision, which 3A changes are visible, likely conflicts,
current input bit allocation and packet limits, shared simulation entry points,
prediction restore path, boost placeholder, trail and audio APIs, HUD ownership
and existing test commands. Identify the smallest changes for a two-client
boost test. Suggest exact file ownership for Codex and Claude. Return your
findings in chat. Distinguish inspected code from assumptions. Stop here.
```

### Codex CLI · Rules and networking

```text
Implement PHASE_3B.md build 01 only, rules and networking role.
Read AGENTS.md, CLAUDE.md, progress notes and the whole Phase 3B brief.
Inspect the current source, confirm the common base and check prerequisites.
Own shared simulation, server, input representation and bindings, codec,
prediction and state adapters, associated tests and map gameplay definitions.
Publish the minimal state and event fields, units, lifetimes, reset rules
and file ownership to the other developer early. Use existing conventions.
If the other worktree cannot see your changes, include that contract in your reply.
Build the requested slice in practice and online. Validate with deterministic
tests, codec round trips and network checks. Follow the build's acceptance
criteria. Check that replay cannot double-spend fuel or repeat events.
Leave HUD, rendering, sound, camera and main.ts to the other roles.
Report changed paths, public API, exact test commands and results, handoff
revision or patch location and remaining integration work. Stop at this build.
Do not push, merge, deploy or start later features.
```

### Claude Code · Presentation and feedback

```text
Implement PHASE_3B.md build 01 only, presentation role.
Read AGENTS.md, CLAUDE.md, progress notes and the whole Phase 3B brief.
Confirm the common base. Inspect the existing renderer, Garage, audio,
control help, HUD and reduced-motion support before editing.
Own the requested presentation, camera, HUD, audio connections and their
focused preview tests. Use the agreed fields from the rules developer.
While waiting, use a small test-only fixture isolated from live play.
Reuse actual models, effects and supplied sounds. Leave missing sound cues
silent and list them. Never start a second physics or resource simulation.
Keep shared rules, input bindings, network adapters, main.ts and shared
combat-view plumbing with their assigned owners. Keep new work isolated
if a file is currently owned by another developer.
Capture actual previews where possible. Label fixture evidence clearly.
Report changed paths, setup and teardown calls, required fields, test results
and anything that needs the integrator. Stop after the requested build.
Do not push, merge, deploy or implement later builds.
```

### One integration owner · After both contributions are present

```text
Integrate PHASE_3B.md build 01 only. Read repo instructions, this brief
and both handoffs. Confirm both implementations are present on the same
integration revision. If either is missing, identify it and report the
missing branch or files. Never silently recreate another agent's work.
Own main.ts, shared view wiring, any overlapping files and PROGRESS.md.
Connect the real practice, predicted local and remote views. Remove runtime
fixture dependencies. Exercise the build-specific checks plus the common
regression checklist. Use a normal server and independent browser sessions.
Compare both screens with the server. Fix regressions within this build.
Produce evidence tagged with revision, map, player count and build number.
Report pass, fail or untested separately for practice, multiplayer, audio,
performance and human play. State how to launch the combined build locally,
which controls to try and how to restore the prior behaviour. Update progress
once. Stop for the owner's playtest before starting the next build.
Do not push, merge to main, change Railway or deploy.
```

## Common engineering decisions

**Inspect first.** The audit covered commit `822a591`. The live repo may have changed. Likely entry points include `src/shared/kart.ts`, `tuning.ts`, `collision.ts`, `relief.ts`, `src/shared/combat/`, `src/shared/net/codec.ts`, `src/server/room.ts`, `src/client/net/predictor.ts` and `src/client/combat/combatView.ts`. Verify actual paths, package scripts and current test helpers. The audit found a boost getter fixed at zero and existing Garage trails waiting for a gameplay signal.

**One set of rules.** Keep practice, server and predicted local kart on the same fixed-step movement code. The audited simulation ran at 60 Hz with 30 Hz updates. Clients submit controls. Server owns fuel, boosts, jumps, pickups, impulses, damage, attribution and map state. Keep authoritative gameplay state separate from particles, camera and audio. Use identical collision dimensions for all 72 driver/body pairs and every cosmetic.

**Sharing between worktrees.** Have the integrator pass the agreed field list to both sessions. For shared changes use a reviewed branch revision or a path-limited patch including new files. Do not assume one agent can see another’s uncommitted work. If a build has no work in one lane, that agent verifies compatibility and reports the result without manufacturing edits.

**Input and transport.** The audited control packet used one byte per tick. Check spare bits before adding actions. Distinguish held controls from press and release edges across batched ticks. If space runs out, update encoder, decoder, validation, replay, tests and compatibility handling together. Give stale browser tabs a reload message on an incompatible revision. Reset held input on focus loss, pause, chat or form focus, KO and disconnect. A forced key release cannot cash out a drift.

**State contract.** Agree names from the repository. For 01 the presentation needs normalized fuel, active boost, owner identity and the equipped trail ID already carried by the loadout. Later add drift tier, lockout, grounded and air state, angular pose, cooldowns and stable world-object IDs only when required. Use match ticks for timing. Restore fields on correction before replaying unacknowledged controls. Late joins receive current state. Reliable one-shot identity should include match, tick, actor and occurrence so corrections do not replay sounds, points or impacts. Limit continuous effects to one live instance per source.

**Lifecycle.** Legitimate respawn gets a fresh tank and clears transient action, chain and air state. Reconnecting to a living kart preserves authoritative fuel, HP, ammo, credit and timer deadlines. Disconnect releases controls. No free charge on refresh. Respect the current two-second respawn and 1.5-second spawn protection if unchanged. During protection suppress hostile impulses and hazards at spawn. End protection before an offensive ram or slam can hurt another player. Keep the existing weapon shield's damage immunity and susceptibility to shoves. Respawns, lobby return, host transfer and rematch must preserve 3A fixes.

**Visuals and sound.** Preserve the cream-and-yellow HUD, cel shading, original six kart silhouettes and stable horizon. Show feedback with shape or icon as well as colour. Keep the aiming lane clear. Respect reduced motion, mute, distance, effect limits and meme priority. Use existing audio assets and cues. No new voice lines, music, accounts, public matchmaking, weapon unlocks or Garage redesign.

**Comparison.** Use a development-only room setting or separate builds for comparisons. Everyone in a room must share one ruleset. A client preference may change camera or effects but cannot change allowed acceleration, damage or boost. Keep tuning centralized. On a failed comparison, restore the previous tested configuration without deleting teammates’ work.

## Working control layout

| Input | Ground | Air |
|---|---|---|
| WASD or arrows | Existing driving | W pitches nose down, S up, A/D yaw |
| Shift | Handbrake and drift | Hold with A/D to roll. Start a fresh drift only after landing |
| E | Hold with forward throttle for manual boost | Thrust along nose from build 05 |
| Q | Jump on press | Press again without direction to double jump, or with direction to flip |
| F | Unused | Ground slam from build 06 |
| Space | Existing weapon | Existing weapon |
| R / Tab / Esc | Preserve existing practice reset, scoreboard and menu contexts | Same |

These new keys are proposed defaults. Check present bindings and simultaneous key registration on a laptop. For a Q flip, sample direction on the press edge and consume the action once. Keep Space available for weapons throughout.

## 3B.1 · Ground movement

### 01 · Manual rocket boost

**Rules.** Start at 100 fuel. Hold E for a 25-unit/s burn. A full uninterrupted tank lasts four seconds, or 240 steps at 60 Hz. Target 1.5× current forward top speed, 33 m/s if the current base is 22. Ramp acceleration instead of teleporting velocity. Start with 90% normal steering authority while boosting. Forward throttle plus E engages thrust. Releasing either key stops expenditure immediately and blends back to normal speed. No boost in reverse, countdown, menus, death or unsupported airborne states. No stacking multipliers.

**Proposed recovery.** Restore 5 units/s after two seconds without thrust while driving on the ground. Cap at 100. A depleted tank requires release and another press before manual restart. This prevents stuttering at zero. Build 03 adds a deliberate overboost exception. Entering a free drift burst cannot start emergency thrust. Brake or release E to cancel manual thrust. Freeze meter action during countdown.

**Presentation.** Compact meter near existing health or weapon information. Show E and remaining fuel. Reuse Afterburner, Live Wire, Starfall, Pixel Rush, Ink Splash and Quack Attack with their supplied sounds. Stock retains a readable thrust cue. Attach to actual outlets, including Phantom and Bunker. Stop emission on release and allow existing particles to fade. Update the Garage's preview-only copy once real play works.

**Pass.** At 30, 60 and 120 rendering fps, two seconds of continuous valid boost leaves 50 fuel and four seconds leaves zero within one simulation step. Repeated tapping, collision, respawn, reconnect and rematch cause no duplicate sound, stuck thrust or free fuel. A second client sees the equipped trail stop. Check high-speed walls on both maps. With E unused, compare the old and new acceleration curve and stopping distance.

### 02 · Three-stage drift boost and arena pads

**Rules.** Only charge a grounded, forward-moving controlled slide with Shift, steering, lateral slip and meaningful travel. Start testing above 8 m/s. Ignore parking, straight braking, wall pressure and spinning in place. Use a small tolerance for a single missed contact tick. Release Shift to spend the highest earned tier once. A crash, jump, forced input release or reset cancels charge. No tier stacking. During a free burst pause manual expenditure and keep the shared speed cap.

| Valid slide | Sparks | Release burst |
|---|---|---|
| 0.6 s | Blue · I | 0.5 s |
| 1.2 s | Orange · II | 1.0 s |
| 2.0 s | Purple · III | 1.8 s |

**Pads.** Small pads give 20 fuel, large pads fill the tank. Start with 4 s and 10 s cooldowns. Place small pads along alternative routes and large pads in exposed areas away from spawns and weapon crates. Give the Bay deck and lower route distinct vertical pickup tests. Full tanks leave pads available. Settle simultaneous contacts deterministically by crossing time then a stable tie-break. Synchronize depletion and return.

**Presentation and pass.** Show drift level, pad readiness and depleted feedback. Test one tick before, at and after each threshold. Two rivals cross one pad on the same step and only one receives fuel. No pickups through a deck. Compare tight Depot turns with wide Bay arcs. If a tier is unreachable in natural play, document a route and retune.

### 03 · Boost ramming, adrenaline and overboost

**Ramming.** Resolve actual closing speed along the contact normal, attacker facing and impact angle. Give strong side hits a short yaw and shove. Two boosting drivers recoil in opposite directions. Start damage-free and preserve ordinary contact. Tag the initiator now for build 07. Require separation and a new approach before another ram reward.

**Adrenaline.** Award +30 for a weapon KO, +20 for a perfect deflection and +15 for a qualifying high-speed ram. Award once per event. Cap at 100 and reject self-hits, persistent overlap and duplicate replay. Raise normal regeneration from 5 to 7 units/s at 25 HP or less. Compare the leader’s fuel uptime with the last-place player's.

**Overboost.** When normal fuel reaches zero during a held boost, keeping throttle and E held permits up to two emergency seconds on the ground. Increase heat, redden exhaust and rattle the engine. At full heat lock all boost propulsion for five seconds. Releasing early ends emergency thrust. Cool remaining heat over time. Require a refill to at least 20 fuel and a fresh depletion before another emergency attempt. Pads and rewards may refill fuel during lockout but cannot end it. No airborne emergency extension. A KO clears heat on the subsequent legitimate respawn.

**Pass.** Check side, rear and opposing hits, wall pinning and two players trading contacts. Hold from full for six seconds to hit lockout. Check early release, fuel refill during lockout and reconnect. The +30 KO reward must never pay out again on a replayed hit.

## 3B.2 · Jumping and aerial play

### 04 · Tactical jump, double jump and directional flip

**Rules.** Preserve horizontal velocity. Launch from the current support surface to an apex about 1.5 m above takeoff. Using the audited 22 m/s² gravity, start around 8.1 m/s upward and verify numerically. Use one extra air action before landing. Neutral Q resets upward velocity for a second jump. W/S + Q choose front/back flip, A/D + Q choose a barrel roll with a capped directional impulse. Use the most recently pressed direction for diagonals and a fixed tie-break. Holding Q must not trigger both. Start with 0.2 s grounded cooldown. A ledge drop grants one air action per genuine departure from grounded play. A wall scrape, kart roof or prop never refreshes it.

**Geometry before spectacle.** Audit vertical clearance on the Depot gantry, perimeter, containers and Bay ramps, deck sides, underside and channel. Use swept contact and a consistent physical kart height. Stop upward movement at a ceiling. Cross a usable ledge only with clearance. Define intentional landing surfaces and make unreachable roofs visibly blocked or gently slide off. Prevent leaving the arena, getting stuck under the ship or snapping from the underpass onto the deck. Maintain the original horizontal rules on flat ground.

**Combat.** Height must matter for all eight weapons. Resolve rocket path, machine-gun ray, grenade arc and blast, mine proximity, ground fire and flame cone, shield, bat and horn against valid vertical ranges and obstructions. A kart can clear a mine if its lower bound passes above the trigger. There are no universal invulnerability frames. Preserve weapon firing during flips. Start with horizontal fire from the real muzzle height, decoupled from cosmetic spins. Allow existing splash rules within range and line of sight.

**Presentation and pass.** Add a landing shadow or marker projected onto the true support. Keep the camera upright through rolls. Verify jump over a mine, rocket hit at the jump apex when aligned, an underside collision, falling from deck to beach and failed attempts to escape both maps. Run all eight weapons above, below and alongside another kart. Replay the same double-tap under latency. Neither client gets a third action.

### 05 · Aerial rocket boost, air roll, stunt rewards and perfect dodge

**Since changed by Build 05.5**: 45 fuel/s, 1.5 seconds of thrust that comes back over 1.5 seconds on the ground, less for repeated tricks, 25 stunt fuel in any 5 seconds, and a 0.34 s dodge. The numbers below are the ones Build 05 started from. See `src/shared/balance.ts`.

**Flight.** Apply E thrust along controlled orientation, using 37.5 fuel/s. Limit vertical velocity, altitude and flight time. Start with two cumulative seconds of thrust per airborne sequence and cap height relative to the highest legal platform. Preserve gravity. No passive refuelling, pad collection through the air, emergency thrust or resetting the flight budget on a roof bounce. Default to gentle auto-level when directional input is released. Offer optional manual control without changing available thrust. Keep the camera horizon independent. A scripted flip must not introduce an unintended frame-by-frame thrust reversal.

**Stunts.** Track actual rotations since takeoff. Pay +5 for front flip, +10 for backflip or barrel roll, +20 for a double rotation in place of two trick payouts. Add +5 for a clean upright landing after a qualifying stunt. Require real travel, for example 6 m horizontal and 0.5 s airborne. Pay once per landing. Reject resets, collisions with ceilings, KO, slam landings and stationary farming. An airborne elimination earns +30 once, replacing a simultaneous weapon KO reward. Keep the distinct perfect-deflection reward.

**Perfect dodge.** For the first trial use an incoming hostile rocket. Check whether it would have crossed the kart's prior trajectory without the jump or flip and narrowly missed during the manoeuvre. Start with 0.25 s and 0.5 m of clearance outside the hit volume. Confirm after the threat passes. No reward for splash damage from the same shot, a shield block, a deflection, cover or a harmless parallel shot. Pay +15 once per victim and projectile. Show a small DODGED! cue and a short available whoosh. Extend to other suitable projectile types only after verifying the geometry.

**Pass.** Fly under and over the ship. Test a double rotation, an ugly landing and a near miss versus an actual hit. A low fuel tank stops air thrust. Landing and KO events must have unique IDs across rollback. Check tap combinations on a normal keyboard.

### 06 · Ground slam and aerial ramming

**Slam.** F arms one fast descent after meaningful ground clearance. Cancel thrust and remaining air action, mark the landing zone and resolve once on the first real surface. Start at 25–40 direct damage scaled by drop distance, bounded radial shove and 0.2 s recovery. Do not strike through the ship deck. Test the cue long enough for a nearby player to react. Slamming into deep water in build 09 resolves as a ring-out.

**Air collisions.** Use relative speed and vertical separation to distinguish frontal flip hits, lateral strikes, downward roof bounces and two boosting karts colliding aloft. A successful roof bounce permits a subsequent slam but never grants another Q action or fuel. Start with 15–25 for a strong aerial strike and a readable opposing rebound. Keep incidental taps harmless. One contact can resolve as a slam, aerial hit or ordinary ram, never three damage packets.

**Pass.** Use two clients to test every direction, a shielded target, a player on the deck above a slamming rival and two drivers attempting simultaneous roof bounces. No endless bounce loop or loss of steering after landing. Future giant-hand combos can call this landing rule when that power exists. Do not build the missing weapon here.

## 3B.3 · Impacts, destruction and arenas

### 07 · Head-on catastrophe, human billiards and wall splat

**Impact rules.** Compare pre-contact relative velocity along the normal, facing and active thrust. Separate glancing, rear, side and opposing hits. Use stable contact order. Ordinary bumps stay free of damage. First compare ram knockback alone with tuned damage. For a boost-on-boost head-on, send both karts apart, emit one KABOOM! and give bystanders a small non-recursive shove. A dual overboost hit increases the impulse within the same speed and safety caps.

| Contact type | Starting HP cost |
|---|---|
| Normal bump / unusually fast unboosted impact | 0 / 0–5 |
| Boost ram / overboost ram | 10–20 / 20–30 |
| Both boosting head-on | 25 each |
| Aerial strike / direct slam | 15–25 / 25–40 |
| Wall splat after a strong hit | 10–25 |
| Confirmed ring-out, build 09 | One KO |

**Billiards.** Transfer decreasing impulse through a short chain. Start with 60% of the transferable impulse per secondary link and at most three secondary contacts. Clamp velocity, reject loops and repeated pair hits while touching. Apply at most 40 impact HP per victim over one initiating chain, including slam or air hit and wall damage. Ordinary weapon damage retains its own rules. Cap movement interruption at 0.35 s per chain. Flatten the visual rig briefly and fade the printed wall silhouette. The collision volume never changes.

**Attribution.** Track the initiating player, chain, latest qualifying shove tick, cause and victim life. Start with a three-second credit window. A propagated impact carries its original initiator. A new independent hostile shove replaces it. Lethal weapon damage uses existing weapon attribution. A lethal impact or environmental KO uses the current valid shove or player-triggered trap. Expired, unforced and self-inflicted falls add a death with no opponent point. Clear at respawn and new match. Enforce one death, at most one awarded KO and one feed entry per life. Keep departed score rows consistent with 3A. Use the attacker's equipped elimination effect on the defeated visual where the elimination has a credited attacker. Verify current ownership before changing anything.

**Pass.** A boosts into B, B hits C, C hits a wall and dies. A receives exactly one KO. Repeat with a later independent shove by D, a shield, a stale window, a disconnect and a simultaneous rocket. Validate both player orderings. The normal driver regains control promptly. Sound and screenshake fire once per incident.

### 08 · Progressive vehicle destruction and ejection seat

**Damage presentation.** From authoritative HP, show 76–100 clean, 51–75 scratched, 26–50 loose panels and sparks, 11–25 smoke and hanging parts, 1–10 burning and rattling, zero a brief breakup. Give Phantom damaged pads and Bunker loose track covers. Preserve paints, wheels and accessories through preview and repair. Use lightweight detachable pieces. Keep the kart readable when several players are burning.

**Ejection.** On a qualifying high-impact KO launch a cosmetic driver rig with loose headgear and a late parachute gag. Use bounded articulated animation or a cheap local ragdoll. Keep the camera with the normal respawn flow. Select the variant deterministically from the same event. Preserve an equipped KO's punchline. If it already moves the victim, such as Alien Abduction or Black Hole, let that effect own the model. For compatible effects layer a brief eject and breakup within the original two seconds. Never duplicate the driver, award damage for debris or delay the next life.

**Pass.** Cycle every threshold across all six bodies. Check the 12 silhouettes and hats, all six KO effects and stock. Test simultaneous deaths, forced cleanup and several respawns. No detached accessories follow the live player. Compare handling and hitboxes at 100 and 1 HP.

### 09 · Ring-outs

**Bay.** Mark shallow slowdown, the safe ship channel and genuine deep water clearly. Start with mild drag in shallows. Keep open air above water traversable. An airborne kart can recover until crossing the defined water contact plane. Replace only intended boundary segments so a real fall is possible. Leave solid edges elsewhere. Prevent a player driving beneath the ship from being classified as offshore. Warn before the drop.

**Depot.** Introduce clearly painted disposal pits, short conveyor approaches, guardrails and an escape route. Leave a safe spawn corridor and routes to weapon crates. Preserve the central lanes. Make the conveyor influence grounded karts only.

**Rules and pass.** A confirmed fall costs one life, including to a shielded kart. Shield still blocks impact damage before the fall. Apply build 07 credit, with no extra impact KO if already dead. Verify a horn push, bat shove, free fall, last-second Q/E save, underpass traversal, spawn protection and a mid-fall disconnect. All clients agree on the feed and score. No repeated penalty at respawn.

### 10 · Destructible environments and interactive traps

Build this in three small reviews, **10a → 10b → 10c**. Run the same role prompts with the suffix and stop at that suffix. Preserve both existing map IDs and check map revision compatibility. Use server ticks for states, cooldowns and random choices. Replicate changed objects and active warnings for late joiners. Simulate disposable debris locally.

**10a · Objects.** Cones, chairs and light barrels fly away without becoming persistent blockers. Wooden crates, fences and barricades have clear break thresholds. Containers and major structures remain solid. Add bounded explosive-barrel chains, bursting water tanks with temporary low grip, a collapsible optional wooden ramp and suspended cargo sockets. Keep the two primary Bay routes open. Reset objects on a timer only when clear of players. Test a contested break, cooldown, recovery and a late join during destruction.

**10b · Depot traps.** Use visible drive-over triggers and a target-zone warning. Start with a 1.25 s warning, an obvious inactive state and 12 s cooldown for player-operated traps. Use one existing trigger interaction pattern throughout.

- **Magnetic Crane** lifts karts briefly in a painted area and releases them onto a valid surface. Cap lift, allow steering on release and prevent repeated capture.
- **Container Drop** lowers the marked suspended cargo, pushes karts clear, then retracts. Prevent trapping inside geometry or blocking the only exit.
- **Industrial Fan** reverses a bounded directional gust. Use arrows and wind streaks. Solid cover blocks the force.

**10c · Bay traps.**

- **Ship Cannon** accepts one driver at a time via a marked entry. Show the arc and safe exit, then launch the driver along a bounded path. Protect against stuck or disconnected occupants.
- **Giant Bell** preserves the current crate chime. A deliberate high-speed ram triggers a separate radial shove with warning and cooldown. A crate pickup alone must never knock someone into the ocean.
- **Kraken** warns one visible water zone before a timed slap. Use room-seeded scheduling, avoid spawns, leave an escape lane and show active warnings to late joiners. No arbitrary player receives credit.

**Pass.** Each device has a warning, an escape, a spent state and a successful second use. Verify a trigger owner receives credit for a causal KO. Test two simultaneous activations, remaining cover, object reset under a kart, late join, rematch and loss of the trigger owner. Avoid broadcasting debris transforms or replaying an old sound to a new arrival.

## Integration checklist

### Every build

- [ ] Record base revision, active 3A fixes, map, movement settings, browser and local launch commands. Check actual project scripts before running them.
- [ ] Run type checks, production build, unit, simulation, network and relevant browser tests. Compare failures with the clean base. Verify live inputs in practice and at least two independent clients on a normal local server. A standalone preview proves appearance only.
- [ ] Try Depot 07 and Bellshot Bay. Compare both clients with authoritative state after convergence. Check one delivery of each sound, resource reward, score and KO as applicable.
- [ ] Check focus loss, pause, lobby, fresh invite, late join, respawn and rematch. Test a 4.2-second reconnect with three clients so the room remains active. Match time keeps advancing. No free refill, cleared heat or repeated score.
- [ ] Check that old keyboard controls still work, 3A help shows the current keys, saved looks persist and all eight current weapons keep working. Preserve the existing private room size, five-minute clock and ranking.
- [ ] Record exact passes, failures, skipped checks, screenshots or clips, and the next playtest question. Give the owner a local URL and a way to compare the previous build.

### At the end of each subphase

- [ ] Run the complete browser suite and repeat the new actions at approximately 50, 100 and 200 ms simulated round trip. Include jitter, fast taps between packets, correction replay and an out-of-date tab. Watch for score disagreement, missed jumps, fuel drift or repeated impact feedback.
- [ ] Compare a fixed 60-second fight to the previous revision on the same machine, viewport and player count. Record p95 frame time, long frames, draw calls, memory after repeated effects, server step cost and snapshot bytes per player. Target smooth 60 fps. Investigate a repeatable increase above 10% in p95 frame time or 20% in traffic before widening the rollout. These are review thresholds, not measured results.
- [ ] Stress eight active karts with effects on both maps. Label simulated load separately. Check an ordinary integrated-graphics laptop if available. Preserve predictable hitboxes and damage for all six bodies. Check sound on headphones and reduced-motion settings.
- [ ] Compare a round with the previous settings against one with the new settings, using the same map, participants and weapon weights. Reverse the order next session. Record what players actually did.

| Review | Ask the group | Investigate if… |
|---|---|---|
| 3B.1 | Did you spend fuel attacking, escaping or both? | Nobody releases E, perfect players can boost forever, or steering is worse without boost. |
| 3B.2 | Can a new driver clear a mine and can a rival still hit them? | Hovering wins every fight, players lose orientation, or jumping bypasses walls and rooftops. |
| 3B.3 | Can both players explain the last KO? Which moment would you clip? | Random impacts dominate, controls stay locked, or players cannot tell safe water from a hazard. |

### Handoff template

```text
Build / role / revision / baseline
Implemented and reachable through
Changed paths and any overlap
Fields and events consumed or emitted, including units and reset behaviour
Tests run and actual results
Evidence from practice, client A, client B and server
Performance compared with the previous build
Known issues and untested cases
How to launch, reproduce and revert the experiment
Owner decision before the next build
```

## Approved mechanics register

Check each box only after it works in the integrated build. The numbers are build references. All 22 designs are retained.

### 3B.1 · Six

- [x] 01 · Manual Rocket Boost
- [x] 02 · Three-Stage Drift Boost
- [x] 02 · Arena Boost Pads
- [x] 03 · Boost Ramming
- [x] 03 · Adrenaline Boost
- [x] 03 · Overboost

### 3B.2 · Eight

- [x] 04 · Tactical Jump
- [x] 04 · Double Jump and Directional Flip
- [x] 05 · Aerial Rocket Boost
- [ ] 06 · Ground Slam
- [x] 05 · Stunt Rewards
- [ ] 06 · Aerial Ramming
- [x] 05 · Air Roll and Freestyle Control
- [x] 05 · Perfect Dodge

### 3B.3 · Eight

- [ ] 07 · Head-On Catastrophe
- [ ] 07 · Human Billiards
- [ ] 08 · Progressive Vehicle Destruction
- [ ] 08 · Ejection Seat
- [ ] 07 · Wall Splat
- [ ] 09 · Ring-Out Eliminations
- [ ] 10a · Destructible Environments
- [ ] 10b–10c · Physics-Based Environmental Traps

**Basis for this plan.** The approved design conversation supplies the roster of mechanics. The project tracker and revised Phase 3A brief establish current assignments and team updates. The supplied GAME_AUDIT reports 03–07 establish the older movement, networking, map, cosmetic and architecture baseline. Recheck those assumptions against the working branch before implementation.
