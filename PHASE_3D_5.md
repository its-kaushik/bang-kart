# Kart Arena · Phase 3D.5
## #10 Utha Le Re Baba — Divine Intervention

**Approved.** Space triggers a golden beam that lifts the user and nearby rivals within 12 m. For up to four seconds the lifted drivers can steer, boost, flip and fire in reduced gravity. Only the activator gets a targeted ground slam on a second Space press. The activator stays vulnerable. Knock them out before impact and everyone immediately returns to normal gravity.

**Playtest goal.** A driver lifts the group, lines up a landing and gets taken out by a rival’s mid-air Chappal. Everyone drops. In the rematch, the same driver waits for two rivals to descend and lands a double KO. Both outcomes should feel earned.

The controls, radius, four-second limit and damage tiers are approved. The remaining values and interaction details are initial playtest proposals. Keep them configurable.

## 1 · What the players do

| Moment | Activator | Other lifted drivers |
| --- | --- | --- |
| First Space press | Spend the power and rise with the group. | Get a visible lift impulse. Keep control and current weapons. |
| Low gravity | Steer the landing marker by flying the kart. Watch the timer. | Counterattack, boost away, take cover or stay above the blast. |
| Second fresh Space press | Lock a valid landing point and commit to the dive. | See a danger ring and hear a short warning. Evade or KO the diver. |
| First valid impact | One damage event per target with outward knockback. | Surviving drivers regain normal gravity and retain momentum. |
| No slam before expiry | Return to normal gravity without an automatic attack. | Keep flying or land normally. No special fall damage. |

### Lift

- Select the group once at activation. Include the owner and living rivals within 12 m in 3D with a clear path from the owner. No late entrants, repeated suction or dragging a rival along with the owner. A captured driver can fly away. No effect through the ship’s deck, solid walls or protected spawn areas.
- Start with 40% of normal gravity. Tune a single upward impulse for an unobstructed rise of about 3 m from rest. Preserve horizontal momentum. Avoid stacking extra upward speed on an already rising kart. Respect map ceilings, low roofs and the existing collision body. Never force a minimum height through geometry.
- Keep ordinary controls, flight limits, weapon timers and status effects. No free jump reset, boost refill, extra air time allowance or stunt payout for the lift alone. A real landing still follows normal rules. A shield follows existing damage and shove rules. Activating the power ends the user’s spawn protection.
- Each driver can belong to one lift at a time. First valid activation wins, with stable ID ordering on ties. Overlapping casts skip occupied drivers. A driver already lifted cannot consume another Utha until freed. Other weapons remain usable.
- An activator KO or removal immediately ends their effect and cancels any pending dive. Restore ordinary gravity without teleporting players or resetting velocity. A rival KO removes only that rival. Never carry the effect through respawn. On temporary disconnect clear held inputs, preserve the original server deadline and follow existing kart removal rules. No repeat lift on rejoin.

### Targeted slam

- Let the driver aim by steering in the air. Place a private moving marker on the first reachable landing surface along the predicted descent. Use existing flight camera conventions. No map camera or new global key.
- First playtest defaults — require 0.6 m of clear drop. Lock the marker on a fresh second Space press, warn for 0.35 s, then dive rapidly toward it. Limit horizontal travel to a physically reachable point. Use the same collision calculation for the preview and server. A wall or deck can interrupt the path. Never teleport to the marker.
- The first press cannot also commit the attack. A premature or invalid second press leaves the option available while time remains. Give a short “NEED CLEARANCE” cue. Avoid consuming Space intended for respawn. Losing focus or opening a menu cannot trigger the slam.
- Once committed, cancel the owner’s thrust and extra air action for the dive. Reduced gravity ends on impact, owner KO/removal or the four-second deadline, whichever comes first. A slam legally committed before the deadline can finish after normal gravity resumes. Owner KO before impact still cancels it. Clear pending state on reset, rematch or interrupted landing. No slam reward on invalid contact.
- Use the first real supporting surface. A direct hit requires an actual swept top-down contact with a rival during descent. Resolve the hit once as part of the landing. Do not award a direct hit merely because the landing marker overlaps a kart on another level. Guard against chained contacts and repeat damage on bounce.

| Target | Damage |
| --- | ---: |
| Directly struck kart | 100 |
| Other visible rivals within 4 m | 60 |
| Other visible rivals beyond 4 m and within 8 m | 30 |
| Activator, blocked targets or beyond 8 m | 0 |

Measure radial damage in 3D at impact. Check solid cover separately for every target. Apply only the strongest applicable tier per kart. Use bounded outward shove with distance falloff. Credit each KO once to the activator. Suppress duplicate ram, slam, stunt and boost rewards. A shield can block damage and Maaro can bank eligible damage under their existing rules.

**Build 06 boundary.** Inspect the integrated source first. The Phase 3B roadmap reserves F for an ordinary lower-damage slam. If implemented, share surface prediction, swept descent and landing resolution. Keep the weapon’s Space input, eligibility, damage and credit separate. If absent, build only the landing functionality this power needs. Leave global F, ordinary slam damage, aerial ramming and unrelated Build 06 work for that phase.

## 2 · Make it readable

- Give the activation a short expanding golden circle, then translucent vertical streaks and a lift burst. Fade the column quickly so everyone can still see incoming fire. Clip the beam at overhead cover. Use a small visible crown or beacon on the caster so rivals know whom to shoot.
- The owner sees “SPACE · SLAM”, a countdown and a private landing preview. Lifted opponents see “KO THE CASTER TO DROP” with a directional hint. On commitment show everyone the dangerous landing area with distinct 4 m and 8 m rings. Keep indicators on the correct deck level.
- Give a cancelled dive a collapsing beam and a distinct descending sound. Reserve the large impact effect for a real landing. Keep the horizon stable and respect camera shake and accessibility settings.
- Verify the existing power 10 cue and recording during setup. Play the supplied “Utha le re baba” clip once on accepted activation. Preserve normal audience, streamer and volume settings. Use separate lift, wind, lock, dive, impact and cancellation effects. No repeat dialogue per victim, on slam or on rejoin.
- Keep prior weapon IDs stable. Confirm 16 existing weapons and append one ID, proposed `utha`. Ordinary equal crate weights become 1/17. Check the armed Paisa pool separately. A ×2 or ×4 stack grants complete uses sequentially. Never start another before the current lift and dive finish. Ruko cannot store the beam or shockwave.
- Use authoritative activation IDs, participants and simulation deadlines. Replicate committed target and resolution exactly once. Rejoining clients must see ongoing effects without replaying activation. Bump the protocol if required, based on the actual integrated 3D.4 revision.

## 3 · Copy-paste prompts

Start only after 3D.4 is integrated. Place this file in kart-3d04-integration. A prepares the base. B and C run concurrently. D combines them. Every session follows local repo instructions, ignores PR #15 completely and works locally. Only A may commit. No fetching, pushing, merging to main, sharing or deployment. Keep the earlier builds and source worktrees intact.

### A · Codex CLI in kart-3d04-integration

```text
Read PHASE_3D_5.md and execute only A. Verify the final integrated 3D.4
build includes Ruko and Paisa. Review and commit finished 3D.4 locally if
needed. Preserve unrelated changes, this new untracked brief and generated
media outside that commit. Keep required tests, assets and fixtures.

Prepare sibling kart-3d05-rules on feature/phase-3d-05-rules, port 5202,
and kart-3d05-view on feature/phase-3d-05-presentation, port 5203, on the
same local SHA. Copy this brief to both roots and install dependencies from
the lockfile as needed. Preserve 5201. Inspect existing slam or landing
helpers, ceilings, power 10 audio, protocol, Space routing and Paisa copy
state. Report findings and file ownership concerns. No implementation,
remote actions or suite reruns.
```

### B · Claude Code in kart-3d05-rules

```text
Read PHASE_3D_5.md and execute only B. Implement sections 1 and 2 for
simulation, input below main.ts, bots, registry, prediction, server and
codecs. Use 5202. Publish phase-3d5/CONTRACT.md early with event IDs,
membership, deadlines, markers, shared prediction and landing API.
Use existing swept collisions and inspect the Build 06 boundary first.
Test the rules cases in section 4. Keep the cast affordable for eight
players. Leave HUD, icons, models, audio and central wiring to C and D.
Write phase-3d5/RULES-HANDOFF.md listing changed and new files, actual
tuning, edge decisions, checks and gaps. No commit or full suite.
```

### C · Claude Code in kart-3d05-view

```text
Read PHASE_3D_5.md and execute only C. Use 5203. Own cel-shaded lift and
slam effects, icons, models, HUD, audio and practice button component.
Read the sibling phase-3d5/CONTRACT.md when available. Use isolated preview
fixtures until then. Use the shared landing predictor. Make the caster,
warning window and interrupted dive legible from both viewpoints.
Leave main.ts, central combatView.ts, practice wiring and PROGRESS.md for
D. Provide an optional phase-3d5/integration.patch for those hooks.
Run C checks in section 4. Document files, fixture isolation, audio and
remaining gaps in phase-3d5/HANDOFF.md. No commit or full suite.
```

### D · Codex CLI after both handoffs

```text
Read PHASE_3D_5.md, both handoffs and CONTRACT.md. Execute only D. Verify
the same local 3D.4 base. Create kart-3d05-integration on branch
feature/phase-3d-05-integration from it. Combine tracked modifications,
deletions and required untracked files from both source trees without
altering them. Review any integration.patch and apply missing wiring once.
Finish central hooks, practice, controls, sound and lifecycle cleanup.

Run type checks and a production build. Start port 5204 and share local
practice and multiplayer URLs as soon as playable. Run D checks in section
4 with one browser worker. Fix integration issues and rerun affected checks
only. Update PROGRESS.md and relevant help. Report results, controls,
actual protocol, limitations and restart command. Leave playable locally
and uncommitted. No full suite, release operations or Phase 3D.6 work.
```

## 4 · Focused checks

| Owner | Evidence |
| --- | --- |
| B | Boundaries at 12 m, 4 m and 8 m. Direct-hit precedence. Ceilings, slopes, stacked roofs, deck separation, low clearance, same-tick KO, interrupted dive, overlapping casts and expiry. Verify no repeated damage or rewards. Test Paisa copies, bot targeting and input replay. |
| C | Check eight lifted karts, visibility from below and above, 1280×720 HUD, shape differences between tracking and locked markers, sound deduplication and cleanup. Keep heavy effects out of the camera. |
| D | Three browser players across Depot 07 at 0 ms and Bellshot Bay at 150 ms. Demonstrate one successful landing and one cancelled by a rival KO during warning. Verify normal gravity resumes on every screen. Check deck and underpass isolation, late join, reconnect, rematch, one parcel fuse, one shield or Maaro defense, practice, prior client rejection if versioned and one bot match. |

**Human playtest questions** · Can the caster deliberately land a direct hit? Can rivals spot and punish the dive in time? Does the lift leave enough visibility to keep fighting? Keep a short local clip of both outcomes if practical.
