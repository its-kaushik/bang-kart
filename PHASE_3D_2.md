# Kart Arena · Phase 3D.2
## Control Uday, Control and Airstrike

**Approved choices** — Control Uday reverses steering and shows fake weapon crates to its victim. Airstrike uses a temporary overhead camera to select a target anywhere on the map. The flight path is a straight bombing run. No hallucinated enemy karts or freehand drawing.

**Scope** — Start from the local, integrated Phase 3D.1 revision with Legendary Chappal and Pass the Parcel. Skip PR #15 entirely. Do not fetch, inspect or integrate it. Leave the 5192 build available for comparison. No production operations, new movement mechanics or later powers.

The remaining controls, thresholds, effects and damage figures are starting values for the first playtest. Keep them configurable. Preserve the original four-second steering effect and two-second Airstrike warning.

## How to start

1. Put this file beside PHASE_3D.md in both worktrees. If setup is still pending, copy it after those worktrees exist. Untracked files are local to each worktree.
2. Run prompt A in kart-3d02-rules on port 5193 and prompt B in kart-3d02-view on port 5194. Use both Claude sessions concurrently from the same committed 3D.1 base. If the paths or commit differ, verify them first.
3. Once both finish, give prompt C to Codex. Use port 5195 for the integrated build. Test locally before any release decision.

## Controls at a glance

| Equipped item | Action | Result |
|---|---|---|
| Control Uday | Tap Space | Fire one spiralling confusion shot |
| Airstrike | Hold Space for 0.2 s | Open a live overhead view while the match continues |
| Airstrike | Move the mouse or use arrow keys | Position the centre of the warning lane |
| Airstrike | Release Space on a valid target | Confirm the strike and return to the chase camera |
| Airstrike | Escape, short tap, timeout or invalid release | Cancel without consuming the item |
| Either | Practice panel | Equip by name. Keep 1–9, minus and 0 unchanged |

## 1 · Control Uday, Control

**The joke** — A rival turns the wrong way, spots an easy crate, drives through it and gets a puff of smoke and a laughing face. Everyone else sees the baffling detour.

### Rules

- Use design power 12. Suggested internal ID is `controlUday`. Verify the existing cue and naming convention. One shot consumes the item. Start at 35 m/s with a 1.5 s lifetime, inherited height from the muzzle and a straight collision path. The spiral is visual. Apply swept collision, cover and current deck-height rules. Zero direct damage or shove.
- Affect the first eligible rival hit. Shield or spawn protection blocks the shot. A second hit during the four seconds cannot extend, stack or cancel the effect. Use one server expiry tick. Start with two seconds of immunity to this particular status after it expires. No immunity to other attacks.
- Invert the signed left/right driving axis once, including steering during a drift and airborne yaw or manual roll. Keep throttle, brake, pitch, Q action selection, firing, boost, camera, menus and Airstrike targeting normal. Apply at simulation time to raw inputs. Preserve existing Q flip gestures. Reconciliation must never invert already-transformed input a second time.
- Switch held input back immediately at expiry. Use remaining server time across a brief reconnect. Clear the effect and decoys on KO, life change or round reset. Never carry them to a new life.
- Spawn two convincing fake crates on reachable ground roughly 8–20 m ahead or beside the victim. Prefer an existing valid route or spawn candidate on their current level. Reject walls, props, inaccessible surfaces, spawns and overlap with actual crates or pads. Use fewer if necessary. A victim turning into a real pickup always receives its normal result.
- Fake crates are private decoration. They grant no item, points or fuel and never occupy the slot, block movement, change a real crate timer or enter shared pickup contention. Derive stable positions from one effect ID and impact pose. Hide a triggered fake for the rest of that effect, including during replay. Avoid sending decoy transforms every tick. Bots can suffer steering reversal. Do not make bots pursue visual-only crates in this first version.

### Feedback

Fire a colourful swirl with a question-mark silhouette. Show a wobbling question mark above the victim to nearby rivals. Only the victim sees the fake crates, brief “STEERING REVERSED” banner and remaining time. Reuse the real crate silhouette and make the reveal a quick puff with a laughing face. Keep the actual chase camera level. No forced shake or fullscreen warp. Return all indicators to normal at expiry.

Play the existing “Control… Control Uday!” cue once on the first accepted shot. Use independent projectile, impact and fake-pop sounds. No additional dialogue at impact or expiry.

## 2 · Airstrike

**The decision** — Aim at where a rival will be in two seconds. A bad call can blow up the driver who made it.

### Targeting

- Use design power 7. Suggested ID is `airstrike`. Verify the real recording key. Hold Space to enter a live overhead view. The kart remains in the world, moving and vulnerable. No pause, shield, health reset or invincibility. Show a clear “YOU” marker and off-screen danger cues if needed.
- Keep WASD, jump and boost active for driving. Temporarily reserve arrows for the reticle. Clear held arrow input on entry and require a fresh press to aim. Do not leak a held targeting key into steering after exit. Restore pointer lock or cursor state if used. Supply keyboard aiming independent of the mouse.
- Show the whole playable map. Start the marker roughly 12 m ahead of the caller on a legal map point. Mouse movement positions it by projecting onto the map. Draw the exact straight strip, direction arrow, eight impact markers and two-second delay. Use heading at aim start as the fixed run direction. The driver can reposition the centre while steering. No automatic tracking or extra enemy reveal through cover.
- Start with a five-second maximum aim time. A valid Space release commits once. A short tap, timeout, Escape, focus loss, disconnect, KO, respawn or match end must never fire an accidental strike. A voluntary cancel keeps the unused item. Follow normal KO inventory rules. The first Escape cancels aiming and restores the chase camera. Require a fresh Space press before retrying or respawning.
- In online play use a small validated targeting action or an existing game command, independent of the full movement byte. Commit only a legal target centre plus server-verifiable aim identity. The server checks the living shooter, slot, round, target bounds, heading and one-use token. Reject non-finite coordinates, stale actions and duplicate confirms. Do not derive an attack from an arbitrary release caused by blur. No per-frame network cursor stream.
- A status hit by Control Uday during targeting reverses actual steering only. The cursor and aiming directions remain reliable. A live parcel keeps its original countdown and warning during targeting. Once a strike is accepted it continues if the caller is eliminated. Clear all pending strikes on round reset.

### Strike and counterplay

| Setting | Initial trial |
|---|---|
| Nominal lane | 35 m long × 8 m wide |
| Warning | Two seconds from acceptance before the first damaging contact |
| Bombs | Eight in order over a 1.5 s run |
| Damage | 100 on direct hit, splash up to 70 falling to zero at 4 m |
| Recovery route | Escape sideways, use hard cover or activate the Energy Shield |

- Use a fixed direction and equally spaced nominal impact centres from one end to the other. Clip at map boundaries, visibly showing only legal impacts. Keep marker positions identical between preview and simulation. Place markers on the first solid surface visible from above. Show any splash reach beyond the nominal ends. Do not project warnings through the ship onto a protected kart below.
- Share accepted lane, stable strike ID and server start tick. Everyone nearby sees the same pulsing striped lane and direction. Anyone threatened, including the caller, gets an unmistakable warning and short alarm. Late joiners see the remaining warning. The attack must not damage a flying kart before the promised two seconds.
- Use descending physical bombs with height-aware swept intersections. A flying kart can intercept a bomb. Solid roofs and the ship deck block direct hits and splash through solid cover. Detonate each bomb once on first contact. Avoid direct and splash damage twice on the same victim for one bomb. Preserve shield, spawn protection, KO scoring, existing impulses and self-KO rules.
- Allow Gully Cricket to redirect an individual falling bomb and the horn to push one away. Use the existing deflection and attribution rules. Change the affected bomb’s forecast marker after redirection. Never redirect the entire formation. Keep a bounded remaining life. Award one KO per defeated life and one eligible fuel reward. No duplicate release, alarm, explosion or KO on correction.
- The jet is a visual flyover, with no extra collision geometry. Reuse projectile pools and existing explosion effects. Avoid spawning eight unrelated fullscreen shakes or full-volume explosions at once. Keep the safe route visible.
- Play “Khatam, bye bye, tata!” once on accepted confirmation. No dialogue on aim entry, cancellation or each bomb. Keep the jet, warning siren, falling whistle and explosion separate. Respect the current mixer, existing asset availability and streamer settings.

## 3 · Shared gameplay and integration

- Confirm the actual registry first. Preserve all ten existing item IDs in order and append Control Uday then Airstrike. With the current equal-weight system use 1/12 each. No changes to other weapon stats. Make both available from ordinary crates and named practice buttons.
- Use the supplied cue mappings and current announcement system. No replacement dialogue, external samples or extra voice manager. Log unavailable cues. Verify no accidental repeat after a reconnect. Ensure the first 3D.1 power IDs, audio and input handling work unchanged.
- Bots use the same rules and cooldowns. Allow bots to fire a legal confusion shot and make a strike at a plausible projected rival location, using the same delay and bounds. Do not grant tracking or privileged immunity.
- Inspect protocol 10 on the actual branch. If the wire format changes, version all affected clients and servers together. Use 11 only if 10 is still the base and 11 is free. Check an old client gets a clear reload instruction. Preserve movement, geometry, Space respawn, bots, private rooms and all 3D.1 interactions.
- The rules owner publishes the proposed identifiers, timing units, state, one-shot event IDs, surface queries and begin/confirm/cancel API early. The presentation owner implements the aiming camera, pointer and keyboard reticle, buttons, visuals, icons and mixer connections. The integrator owns central hooks, practice wiring, conflicting shared files and progress notes. Where separate worktrees cannot see each other, use a small isolated preview fixture or a temporary combined copy. No dummy state in real gameplay.

## 4 · Copy-paste prompts

### A · Claude Code 1 — gameplay and networking

```text
Implement only Phase 3D.2 in kart-3d02-rules, port 5193. Read PHASE_3D_2.md,
PHASE_3D.md, AGENTS.md, CLAUDE.md and current progress. Confirm your base
contains the local integrated 3D.1 weapons. Ignore PR #15 entirely.

Own shared simulation, status and projectile rules, existing input translation,
registry, bots, server validation, predictor, codecs and focused tests. Execute
sections 1–3 of the new brief. Publish the presentation contract early in
phase-3d2/CONTRACT.md. Specify IDs, field names, units and event lifetimes.
Coordinate the targeting API. Avoid any new general networking architecture.

Pay particular attention to deterministic steering expiry, deck obstruction,
deliberate Space release versus forced input loss, an eight-bomb schedule,
airborne intersections, caller risk, shield, horn, bat and one-time KO credit.
Preserve all ten existing weapons and the current movement tuning.

Use focused tests from section 5. Leave icons, rendering, sounds, HUD, main.ts
and PROGRESS.md to their owners. If exhaustive client types await the other
worktree, verify using a temporary combined copy and document the dependency.
Write phase-3d2/RULES-HANDOFF.md with changed files, actual settings, tests,
protocol and any open work. No full suite, share, commit, push, merge or
deployment. Stop after your half of 3D.2. Begin now.
```

### B · Claude Code 2 — targeting, effects and audio

```text
Implement only Phase 3D.2 presentation in kart-3d02-view, port 5194.
Read PHASE_3D_2.md, PHASE_3D.md, AGENTS.md, CLAUDE.md and current progress.
Confirm the local integrated 3D.1 base. Ignore PR #15 entirely.

Own both weapon models and icons, private fake crates, status timer, overhead
camera, mouse and arrow-key targeting UI, landing markers, safe cancellation,
jet, bombs, impact effects, sound hooks and practice panel visuals.
Follow sections 1–3. Read the sibling rules contract when available.
Use actual map geometry and existing render and audio systems. Use isolated
fixtures only for preview. Do not duplicate server timing or damage logic.

Test camera and input restoration, countdown accuracy, HUD at 1280×720,
victim-only decoys, visual alignment on both ship levels, all cue triggers,
audio cleanup and reduced motion. A mocked preview is not proof of live play.
Provide focused checks and a short representative preview if practical.

Leave the shared weapon types, physics, server, network codec, central input
routing, main.ts and PROGRESS.md to the other roles. Document remaining
connections in phase-3d2/HANDOFF.md with one optional integration patch.
No full suite, share, commit, push, merge or deployment. Stop after your
half of 3D.2. Begin now.
```

### C · Codex CLI — when both agents finish

```text
Integrate only Phase 3D.2. Read PHASE_3D_2.md, both new handoffs, the
contract and repository instructions. Skip PR #15 entirely. Confirm the same
local 3D.1 base in both worktrees. Preserve the original worktrees and the
5192 build. Create ../kart-3d02-integration on the verified local base, port 5195.
Include scoped modified and untracked implementation files from both agents.
Branch names alone can miss uncommitted edits. Check overlaps and any supplied
patch before applying it exactly once. Wire practice controls, inputs, HUD,
audio, client/server targeting actions and reconciliation. No preview fixtures.

Run type checking, production build and a quick real gameplay check. Start the
combined server and return the URL early. Continue the focused checks in
section 5. Fix regressions in this batch. Update PROGRESS.md. Report controls,
actual tuning, protocol, both map results, any unsupported interactions,
test evidence and a clip of a live strike if practical. Mark human listening
and playtest results separately. No full regression, share, commit, push,
merge to main or deployment. Stop for playtesting before 3D.3.
```

## 5 · Focused checks

| Scenario | Expected outcome |
|---|---|
| Two players, one confusion hit | Only the victim sees fake crates. Opponents see the question mark. Steering returns at four seconds even with the key held. No stacking. |
| A fake and real crate near each other | The fake pops harmlessly. The real one still works. Empty and occupied weapon slots behave normally. |
| Controls reversed during flight, drift and aiming | Only the intended steering axis changes. Aiming and camera stay usable. No incorrect flip or repeated inversion under correction. |
| Open, cancel, blur, KO during aiming, then Space respawn | No accidental bomb run. Valid camera and input state after each case. One accepted strike gives one voice line. |
| Bay deck, underpass, Depot stack and perimeter | Correct projected surface and impact. Protected players remain safe under solid cover. The caller can be hit. |
| High pilot, shield, horn and Gully Cricket | Full warning before danger. Confirm a real aerial interception and one redirected bomb without extra detonation or scoring. |
| Two online clients at normal and 150 ms delay, third joins mid-warning | Matching warning area, impact order, damage and credit. No duplicate speech or stale effects after reconnect. |
| Carrier of a 3D.1 parcel opens targeting | The timer stays visible, the match continues and a KO restores the camera. Chappal catches still use Space normally. |
| Bots, practice mode and a short rematch | Both powers can appear, bots can use them and all status and targeting effects clean up. Existing weapons still work. |

**Playtest questions** — Can a first-time player pick a spot and cancel without help? Does the fake crate get a laugh without costing a whole life? Can a driver identify and reach safety before the first explosion? Tune one variable at a time.
