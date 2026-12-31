# Kart Arena · Phase 3D.3

## Delhi Traffic Police and Maaro Mujhe Maaro

**Approved C + C.** Hook a rival, swing them around your kart and choose the moment to sling them into someone else. Absorb incoming damage, then choose a radial shockwave or a concentrated directional blast. Each power has a four-second active window. The towed driver can still steer and fight.

**First playtest.** The controls, distances, damage, counters and visual treatments below are proposed defaults. Keep the numbers in shared tuning. Preserve both approved choices. This brief supersedes the earlier single-shockwave description for #9.

**The moment to build for.** A grabs B and swings them into C. B has quietly been absorbing C’s shots. Just before impact B fires a shockwave that knocks both friends away. All three should be able to explain who did what from the replay.

## Run order

Place this file in the root of the integrated 3D.2 checkout. Use the four prompts in section 5. Each session reads the whole brief and performs only its assigned prompt.

| Order | Session | Worktree under /Users/mayank/Workspace/personal/repos/ | Port |
| --- | --- | --- | --- |
| A | Codex CLI, preserve 3D.2 and prepare | kart-3d02-integration | 5195 |
| B | Claude Code, rules and networking | kart-3d03-rules | 5196 |
| C | Claude Code, presentation and sound | kart-3d03-view | 5197 |
| D | Codex CLI, integrate and verify | kart-3d03-integration | 5198 |

Run B and C concurrently after A. D starts once both handoffs exist. Preserve 5195 for comparison. Leave 5192 alone. Work locally throughout. Ignore PR #15 completely. No fetch, inspection or integration of that PR, movement to main, push, share command or deployment. Only A makes a local commit. Leave Phase 3B Build 06, other powers and unrelated balance work alone.

## 1 · Controls

| State | Input | Result |
| --- | --- | --- |
| Tow equipped | Press Space | Shoot a hook along the kart’s nose. |
| Hook latched | Drive and steer, then press Space again | Swing the rival and fling them along the preview arrow. |
| Absorber equipped | Press Space | Start banking incoming damage. Release this first press freely. |
| Absorbing | Tap Space again for less than 0.25 s | Release a shockwave on key-up. |
| Absorbing | Hold a second press for at least 0.25 s | Aim with the kart’s nose. Release to fire the concentrated blast. |
| Four seconds expire | No input needed | Tow releases gently. Absorber vents radially, even while aiming. |

Use simulation ticks. At the deadline expiry wins. One press cannot start and finish a power. Consume only fresh edges, including after losing focus, reopening menus, reconnecting or respawning. A held key across pickup or respawn cannot activate anything. Use existing Space routing for the other twelve weapons and respawn. Preserve Q, E, WASD, Shift, Escape, air control and Airstrike aim. No new global shortcut.

## 2 · #5 Delhi Traffic Police

### Catch and swing

- Fire a visible hook at 42 m/s with 20 m maximum travel. Use swept 3D collision. First legal rival wins. Solid cover, shields and protected spawns stop it. A miss spends the item. No damage on latch.
- On latch start the four-second timer. Reel smoothly to about 7 m over 0.5 s when farther away. Allow slack at close range. Pull toward the towing kart with bounded acceleration and damping. Keep sideways momentum so a sharp turn swings the captive wide. The target can drive, brake, boost, jump, fly, aim and fire. Avoid teleporting, rotating the victim’s camera or forcing a circular path.
- Reuse the existing movement and solid collision solver. Break cleanly when solid geometry cuts the cable or separation exceeds 22 m. Check deck and roof occlusion in 3D. A visual chain may sag slightly. Simulate one link, never individual chain links. No dragging through walls or under the map.
- One link per kart, in either role. No chains, mutual grabs or self-hooks. Resolve simultaneous hits by authoritative impact order then stable ID. Give the freed target 1 s of tow immunity. Prevent the owner replacing their active item. The target keeps their own independent weapon slot.
- Shield blocks a hook and severs an existing tether on activation. A successful bat contact swats an incoming hook away. A horn pulse reaching the hook or towing kart breaks the connection. None of these triggers a launch. These counters give the victim real decisions.

### Fling

- A fresh Space press during the tow launches immediately. Draw the predicted direction for the owner using the same shared calculation as the server. Aim along the captive’s tangential velocity around the owner, plus part of the owner’s horizontal momentum. When the swing is weak, blend toward kart forward so a stationary throw is predictable. Project the initial path to the first obstruction. No automatic lock-on.
- Start at 16 m/s horizontal launch speed, rising to 30 m/s with swing speed, plus a small 3 m/s upward kick. Cap the resulting speed using existing safety limits. Respect ceilings and boundaries. A manual launch creates a single 0.7 s opportunity to hit another rival. The thrown kart keeps steering. The first solid impact or real landing after takeoff ends the opportunity. Ignore initial ground contact on launch.
- On the first eligible third-kart impact, deal 40 damage to that rival and 15 to the thrown kart. Credit the thrower through normal damage and KO rules. Consume the hit even if shielded. Exclude the thrower. No falling damage, wall damage, repeated contact damage, duplicate ram rewards or chain launches. Normal motion continues after the special hit ends.
- Timeout, owner disconnect, either participant’s KO, reset or a broken link removes the tow without a free attack. Preserve current legal velocity. A valid launch already committed by the server retains its original attribution under existing disconnect rules.

### Readability

Use a chunky striped tow clamp, spinning amber beacon and a cable that tightens visibly. The owner sees a short launch arrow from the captive and “SPACE · FLING”. The victim sees “TOWED · YOU CAN STILL FIRE” and time remaining. Keep the road clear. Give the hook, latch, tension, voluntary release, snap and impact distinct cues. Stop tension sound immediately on every exit.

## 3 · #9 Maaro Mujhe Maaro

### Absorb

- Activation locks the slot and opens one four-second window. Bank eligible incoming enemy damage one-for-one up to 100. Resolve cover, shield, spawn immunity and existing defensive rules first. Never bank blocked hits, friendly or self damage, costs, raw impulses, steering reversal, a hook latch or other zero-damage effects.
- At 100, further damage goes through normally. A hit of 60 at charge 80 banks 20 and deals 40. Never pay hit or KO rewards on absorbed damage. Break multi-hit sources into their existing validated damage events. No extra ticks, repeated reward events or timer extensions.
- Absorption does not cleanse confusion, remove a parcel, prevent towing or cancel ordinary knockback. Preserve the parcel’s fuse and attribution. Bank only eligible damage when it explodes. A hit from another Maaro discharge can damage this kart but never adds charge. Apply normal cover and shield checks to that hit. No self-charging loops.
- At zero charge, release or timeout produces a harmless puff and consumes the power. A KO discards charge. On focus loss or menu opening cancel the pending second press without firing. The server timer continues in a live match. On disconnect discard pending aim and keep the original deadline while the kart remains in play. Kart removal or match reset clears the effect. No delayed attack from a removed kart.

### Choose the payoff

| Mode | Initial tuning at charge C, from 0 to 100 | Intended use |
| --- | --- | --- |
| Tap or timeout | 8 m radius. Damage starts at 0.75 × C, falling linearly to zero at the edge. Up to 10 m/s radial shove, scaled by charge and distance. | Escape a pile-up or punish the driver towing you. |
| Hold, aim, release | 22 m long, 3 m wide 3D blast along the nose. First eligible rival takes 1.1 × C, capped at 100, plus up to 14 m/s shove scaled by charge. | Trade crowd control for a chance at a knockout. |

Use existing damage rounding. No self-hit. Resolve each target at most once per discharge. Trace hard cover separately to each radial victim. The blast stops at solid geometry or the first defending kart, including shields. Keep the ship’s deck between players on different levels. Respect the actual nose in flight and existing aim conventions on slopes. Neither mode creates additional charge, ordinary ram bonuses or duplicate KO credit.

### Readability

Make the kart puff up with charge using a shell or squash effect. Keep the collision body, driver attachments and camera stable. Show charge and remaining time separately. On activation show “TAP · BURST   HOLD · AIM”. During the second press show the hold threshold, then a narrow beam guide and “RELEASE · FIRE”. Warn in the final half-second before automatic radial discharge. Rivals can read the shell and aiming tell without seeing the private aiming guide. Distinguish charge hits, full charge, fizzles, shockwave and focused discharge by sound and shape.

## 4 · Shared integration contract

- Inspect the integrated registry. Preserve the first twelve IDs and wire order. Append proposed IDs `tow` then `maaro`, adapting to established naming once in the handoff. Keep equal crate weights, 1/14 each. Add named practice buttons without repurposing existing keys. Keep 0 clear, 9 Chappal and minus Parcel intact.
- Use the existing cue manifest for Delhi Traffic Police, expected power 5, and Maaro Mujhe Maaro, expected power 9. Verify the supplied files and spelling in A. These numbers identify voice cues independently of weapon order. Play the corresponding supplied line once on accepted activation through the existing announcement path. Never repeat on latch, charge, release, timeout, prediction correction or rejoin. Respect mute, explicit flags and streamer settings. Report missing clips. Reuse or synthesize action effects only. No new external downloads.
- The server owns outcomes. Store per-use identity, owner and target IDs, phase and tick deadlines, pending input timing, charge and launch attribution as needed. Reuse existing input and event transport where possible. Derive indicators from shared state. Late joiners need current timers and continuous effects without historical one-shots. Prefer the existing input format. Check protocol 11 at the base and use 12 if the wire format changes and 12 is free. Update client and server together.
- Preserve normal parcel transfer and its lockout on eligible physical contact. A tether by itself never passes a parcel. Control Uday reverses steering once. Its illusion crates remain private. No new Airstrike camera for the blast. Bots obey the same timers, visibility, resource caps and release rules. A simple useful throw or discharge beats perfect aim.
- Reserve main.ts, central combatView.ts wiring, shared practice panel wiring, README and PROGRESS.md for D. The rules owner supplies the contract early. The presentation owner may prepare one optional integration.patch against the verified base for those reserved files. Keep the source worktrees separate, and leave a written handoff even if the other session cannot see it.

## 5 · Copy-paste prompts

### A · Codex CLI in kart-3d02-integration

```text
Read PHASE_3D_3.md, the local agent instructions, PHASE_3D_2.md and PROGRESS.md.
Execute only Prompt A. Work locally and ignore PR #15 completely.

Verify this is the final integrated 3D.2 worktree, including Control Uday,
Airstrike, both prior 3D.1 powers, the final jet fixes and protocol 11.
Review staged, unstaged and untracked files. Preserve unrelated changes.
Commit the finished 3D.2 source, required assets, tests, relevant docs and
handoffs locally on its integration branch. Exclude PHASE_3D_3.md, generated
footage, screenshots, scratch previews and applied patches. Keep those on
disk. Preserve any fixtures required for tests. Review the commit contents.
Do not change gameplay, rebuild the comparison server or rerun the suites.

Create two sibling worktrees from the exact resulting local commit.
kart-3d03-rules on feature/phase-3d-03-rules, port 5196
kart-3d03-view on feature/phase-3d-03-presentation, port 5197
Never overwrite existing work. Reuse a matching safe worktree if present.
Copy the identical untracked PHASE_3D_3.md into both roots. Check the
other relevant brief files are present. Install from the lockfile where
needed, verify the base SHA and check ports. Leave 5195 available.

Report the SHA, paths, branches, actual weapon IDs, protocol, cue numbers,
recordings and any ownership issues. End before implementing 3D.3.
No remote operations, deploy, share or merge.
```

### B · Claude Code in kart-3d03-rules

```text
Read PHASE_3D_3.md fully and execute only Prompt B. Read AGENTS.md,
CLAUDE.md, PHASE_3D.md and PROGRESS.md where present. Verify integrated
3D.2 is the base. Use port 5196. Ignore PR #15. Work locally.

Implement both weapons per sections 1–4. Own shared simulation, registry,
input routing below main.ts, bots, online transport, server, prediction,
codecs and focused rules/network tests. Publish phase-3d3/CONTRACT.md early
with final IDs, units, action edges, state, events, cue triggers, shared
trajectory helpers, central hooks and ordering. Tell the view session if
available. Keep shared timing deterministic. Test movement and combat
boundaries, especially same-tick expiry, swept collisions, cap overflow,
two absorbers and disconnects. Follow the focused check split in section 6.

Leave the reserved integration files and all art, icons, models and audio
to their owners. Document any standalone type gaps precisely. Do not hide
them with fake production data. Write phase-3d3/RULES-HANDOFF.md including
file list, new untracked files, tuning, wiring, tests and known limitations.
Do not modify other worktrees, commit, push, share, merge or deploy.
```

### C · Claude Code in kart-3d03-view

```text
Read PHASE_3D_3.md fully and execute only Prompt C. Read local agent
instructions, PHASE_3D.md and PROGRESS.md. Verify integrated 3D.2 is the
base. Use port 5197. Ignore PR #15. Work locally.

Build the cel-shaded presentation, icons.ts, models.ts, HUD, action audio,
voice wiring through the existing system, practice button components and
focused presentation tests for both powers. Read the sibling rules
worktree's phase-3d3/CONTRACT.md when available. Start from fixtures
isolated in phase-3d3/preview.html if necessary. Match the real contract
before handoff. Use shared launch math. Show the difference between a
safe release, a fling, a radial burst and a directional discharge.

Avoid camera takeovers. Check silhouettes, overhead clearance, cue dedup,
sound cleanup and compact HUD at 1280×720. No per-frame allocations for
rope segments or extra physics simulation. Keep fixtures out of production.
Leave reserved files untouched. If useful, supply one optional
phase-3d3/integration.patch for D with only central wiring. Document it in
phase-3d3/HANDOFF.md along with changed/untracked files, tests, gaps and
sound sources. Do not edit the rules worktree, commit, push, share,
merge or deploy. Use section 6 to avoid duplicate testing.
```

### D · Codex CLI after both handoffs

```text
Read PHASE_3D_3.md fully and execute only Prompt D. Read local instructions
and both handoffs plus CONTRACT.md from the source worktrees. Ignore PR #15.
Verify both worktrees have the same committed 3D.2 base and inspect actual
changes, including staged, unstaged, deleted, binary and untracked files.

Create a new sibling kart-3d03-integration on feature/phase-3d-03-integration
from that local base, port 5198. Preserve both sources. Bring across both
agents' actual changes, including new required files and one identical brief.
A branch merge alone misses uncommitted work. Review any overlap. Inspect
integration.patch if present and apply only missing wiring once. Complete
main.ts, combatView.ts, input, practice controls, help, audio, prediction,
bots, events, score attribution and cleanup. Keep fixtures out of runtime.

Run type checks and a production build. Start the integrated multiplayer
server on 5198 and give me the local practice and multiplayer links as soon
as they work. Then complete D's focused checks in section 6. Fix integration
defects, rerun only affected checks, and rebuild/restart if runtime changed.
Preserve the comparison build on 5195. No unrelated balance changes.
Update README where useful and PROGRESS.md with results and open issues.
Report exact launch command, controls, protocol, files, measured results,
any tests skipped and the two most useful feel questions for playtesting.
Leave the result playable locally and uncommitted. No push, merge to main,
share, deployment, full suite or start on 3D.4.
```

## 6 · Focused checks and playtest

Keep one browser test worker. Use multiple pages in one run for multiplayer. Reuse earlier results where the integrated paths are unchanged. Do not run the entire regression suite in each worktree.

| Owner | Evidence to collect |
| --- | --- |
| B | Focused tests for latch, break, opposing hooks, timed release, ceilings, third-party hit credit, protected targets and no duplicate ram fuel. Test both sides of the 0.25 s threshold, expiry ties, 0/80/100 charge, excess damage, shield, parcel, all eight bombs, reciprocal absorbers and single rewards. Include late input and reconnect. |
| C | Preview both roles, a miss, two swing directions, charge buildup and both discharges. Verify cue and loop cleanup, compact HUD, readable effects on a small and tall body. Identify any stand-in sounds. |
| D | Run impacted tests and a real practice smoke on both maps. Then two online players plus a third participant for a fling, at 0 and 150 ms simulated round trip across the scenarios. Verify all pages agree on target, release, damage and credit. Check join during tow, reconnect while charging, KO and rematch cleanup. Verify an older 3D.2 page receives the refresh prompt if the protocol changed. |
| D | Demonstrate a swing on Depot 07, a blocked cable and a blast stopped by Bellshot Bay’s deck. Try the charged captive counterattack. Check a real parcel transfer, Chappal catch, reversed steering and Airstrike cancellation still work. Smoke-test one bot match. Check F8 and streamer settings for both new and 3D.2 cues. Separate automated playback evidence from listening by ear. |

If practical, save one short local two-screen clip of a launch and counterattack. Use a real match and label any scripted setup. Keep footage untracked. A recording is optional.

**Human playtest priorities**

1. Can a first-time driver hit a third kart intentionally after two or three swings? If the arrow lies, correct its shared prediction before adding aim assist.
2. Can a captive turn the tables without the tow feeling useless? Watch for loss of control and camera nausea.
3. Can players deliberately choose the aimed blast under pressure? If they repeatedly burst by accident, inspect the hold indicator and input timings before changing damage.

Keep the known 3D.2 bot steering weakness, narrow horn timing against bombs and jet visibility on Bellshot Bay in the backlog. These are separate tuning decisions.
