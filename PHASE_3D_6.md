# Kart Arena · Phase 3D.6
## The Executioner and The Ultimate Scam

**Approved C + C.** #8 Mr. India gives eight seconds of stealth and one manually aimed assassination dash. #14 Teen Guna Lagaan creates three independently driven doubles for eight seconds and allows one secret position swap.

**The playtest moment** · You stalk a kart, commit to the dash and get the knockout celebration. Half a second later you see “SCAM HO GAYA 🤡”. The real driver has swapped into the kart behind you. You spent your one shot on a fake.

Start after 3D.5 is integrated. Keep 3D.4 and 3D.5 work moving independently of this design document. The timing details beyond the eight-second windows, tuning, odds, input gestures and interaction rulings below are first-playtest proposals. Keep them configurable and report deviations.

## 1 · Mr. India — The Executioner

| Moment | Driver | Rivals |
| --- | --- | --- |
| First Space press | See a faint outline of your own kart, a timer and an aim guide. Hear the supplied private line once. | Kart, driver, hat, shadow, nameplate, health, map marker and automatic target indicators disappear. |
| Stalking | Drive, drift, jump and fly normally. Movement trades secrecy for speed. | Tyre marks, spray, dust, displaced sand and boost exhaust remain visible where normally produced. A nearby heartbeat warns without giving a compass bearing. |
| Final second | See the timer pulse. | Brief silhouette flickers signal the approaching expiry. |
| Fresh second Space press | Commit once along the current driving or flight aim. | A short directional streak and a sharp sound announce the dash. |
| End | Reappear on contact, miss or expiry. | No invisible follow-up hit. |

- **Stealth is visual.** Preserve the ordinary collision body and all incoming damage. No free shield, resource refill or invulnerability. A stationary kart leaves no movement clues. Keep its idle silhouette and identifying sounds hidden from rivals. Use a single heartbeat for the nearest hidden threat within 10 m, accelerating with proximity. Respect hard cover, deck separation and mute. Offer an equivalent non-directional visual cue for players who mute audio.
- **Manual dash.** Start with a 0.18 s tell, then travel up to 12 m at 40 m/s. Lock heading at commitment. Use the existing flight aim convention, including vertical pitch in flight. No homing or assisted turn. Sweep the actual kart volume through each step against solids and eligible targets. Stop at the first physical obstruction. Keep ceilings, ramps and the ship deck solid.
- **One attempt.** A direct hit on an unprotected real rival delivers one 100-damage weapon hit. Resolve defenses first. An active shield blocks it and bounces the attacker backward. Spawn protection blocks it. Maaro may absorb it using the normal cap. A clone consumes the dash and triggers the fake KO. Never pierce a line of karts, double-pay a ram, or grant a bonus for hitting a clone. Ordinary contact before the dash remains ordinary contact.
- **Miss.** Empty dash or wall contact reveals the player and cuts acceleration and thrust for 0.45 s. Preserve steering, gravity and collision response. A successful defense or clone hit already costs the dash and adds no extra stall. A timer expiry without a dash simply reveals the driver. Accept a legal commitment before expiry and finish the visible dash even if the stealth timer runs out.
- **Real threats remain readable.** A live parcel stays visible and audible on a hidden carrier. Tow cables and attached effects remain real. Control Uday still reverses the driver's steering. Utha Le Re Baba can lift and expose a hidden kart for the duration of the lift. Its original stealth clock keeps running. No second voice line on re-concealment.
- **Privacy.** Only the activating player hears the voice. Ensure remote players never receive a global activation announcement or identifying HUD message. Check mirrors, off-screen indicators and spectator views if present. Bots use available clues and last-known positions, never exact hidden coordinates for target seeking. Preserve any physics data clients need. Document whether stealth is visual-only at the network layer.

## 2 · Teen Guna Lagaan — The Ultimate Scam

**First Space press** · Spawn three doubles alongside the real kart. Give all four the same brief split effect, moving in different directions. Find legal positions on the same connected surface or in reachable airspace. Avoid spawning through walls, inside props or across decks. In tight spaces stagger safe emergence along the route. Never extend the eight-second deadline.

**Make the lie convincing.** Match the body, driver, hat, nameplate, health display, boost trail and ordinary handling cues. Use the existing original kart cosmetics. Each double follows its own plausible route. One chases, one heads for a crate or pad, and one evades using turns, jumps or ramps. Vary roles and avoid telltale synchronised steering. Doubles can display fake pickups, fire convincing rockets or grenades and appear to lose health. Keep moving after the swap.

**One secret swap.** Mark surviving doubles only for the owner. Highlight the best match to the driver's current aim, with a clear edge indicator for an off-screen candidate. A fresh Space press exchanges the real kart and highlighted double. Preview selection before commitment. A destroyed, blocked or unsafe destination rejects the swap without spending it. A late packet cannot silently substitute a different double.

- Exchange pose and physically valid motion to preserve the two visible paths. Real health, fuel, timers, remaining air actions, cooldowns, statuses and parcel stay with the actual driver. Never copy a fake weapon, health bar or movement allowance into real state. Respect speed caps, geometry and landing state. Keep the owner camera comfortable. Rivals get no swap flash or nameplate change.
- Prevent swaps across sealed geometry, underpass/deck separation or occupied collision volumes. Reject while the real driver is tethered or committed to a forced dive. The clock continues. Recheck on the authoritative tick. One valid exchange per cast. Surviving clones expire on the original deadline.
- **Selling the fake.** Start with cosmetic health copied from the driver at split. Use incoming damage to reduce a separate illusion health value. A lethal hit or assassination pops the clone. Give only its attacker a brief mock knockout badge, followed within 0.5 s by “SCAM HO GAYA 🤡” and confetti. Keep real score, kill feed, stats, streaks, boost and rewards untouched. Never obscure a real KO occurring at the same time.
- **Real shots against fakes.** Use lightweight hit proxies so a real direct shot can be wasted on a clone. Preserve the original weapon's normal piercing, explosion, fuse and return behavior. Apply genuine splash only to real targets in range. No bonus detonation from the clone. Regular kart contact causes no physical shove or ram credit. Bots can be fooled and may abandon a decoy after seeing it pop.
- **Fake attacks.** Use cosmetic travel and impact effects driven by compact events. No real projectile, damage, recoil on victims, collision response, score, shield consumption, charge, perfect dodge or crate/pad contention. If a fake rocket enters Ruko, dissolve it in confetti without taking a queue spot. Never mint ammo.
- **Fake parcels.** If the real driver carries a parcel, show matching countdowns on surviving doubles. Synchronise when a parcel arrives or leaves. A fake can never attach, transfer, reset a fuse, explode or earn credit. A swap leaves the real fuse and attribution intact. Only physical contact with the real carrier can pass it.
- **Tow trick.** A successful hook on a clone can visibly reel in a fake for a moment. Pop it when flung or when the effect ends. Consume the hook. No real force, damaging fling, impact rewards or extra physics kart. Treat this as a cosmetic interaction and report any limitations.

## 3 · Shared rules and scope

- Verify 17 prior IDs and preserve their order. Append proposed IDs `stealth` and `decoys`. Confirm cue keys and supplied recordings for powers 8 and 14 from the actual manifest. Announce once per pickup through the current mixer. Respect streamer settings. No repeated dialogue for copies, dash, split, swap, fake attacks or reconnect.
- **Proposed rarity.** Give Mr. India half the ordinary weight, configurable. With 18 standard items at weight 2 and stealth at weight 1, ordinary crate odds are 1/37 for stealth and 2/37 per other weapon. Preserve relative weights when Paisa excludes itself. Keep both selectable in practice. Report the resulting odds separately from the old equal-weight assumption.
- Maintain one slot. A Paisa stack grants sequential full uses. One stealth copy ends after expiry or its dash resolves. One clone copy ends when all doubles vanish or their timer expires. The swap consumes no extra copy. Require a fresh press after each transition. Keep Space respawn and all prior tap/hold behavior intact.
- Use stable activation, player and clone IDs plus simulation tick deadlines. One authoritative outcome per use, even under input replay. On KO, removal or rematch clear effects, pending actions and sounds. On focus loss or disconnect suppress pending new actions. On reconnect restore only remaining live state without refreshing timers, swaps or voice lines. A late join must see the same illusions as current players.
- Budget for eight simultaneous casts — eight real drivers plus 24 doubles. Reuse existing meshes and simple navigation, pool effects and interpolate remote motion. No extra room members or full network players. Keep fake projectiles cosmetic. Check frame time, server tick cost and traffic against a short same-scene baseline. Flag uncertainty in noisy results.
- Use the next available protocol version only if the wire format changes. Keep client and server compatible with each other. Verify previous clients receive the reload message.

## 4 · Copy-paste prompts

Place this document in the completed kart-3d05-integration worktree. A runs first. B and C run in parallel. D follows both handoffs. All sessions read local repo instructions. Work locally and ignore PR #15 completely. No remote operations, share command, main merge or deployment. Only A commits. Preserve unrelated files and existing worktrees. Run focused checks with one browser worker.

### A · Codex CLI in kart-3d05-integration

```text
Read PHASE_3D_6.md and execute only A. Verify completed integrated 3D.5
with Utha and 17 items before starting. Review the intended files and
commit finished 3D.5 locally if needed. Preserve this untracked brief,
generated previews, media and applied patches outside that commit. Keep
required fixtures, assets, source, tests and documentation.

Prepare siblings kart-3d06-rules on feature/phase-3d-06-rules, port 5205,
and kart-3d06-view on feature/phase-3d-06-presentation, port 5206, from
the same final local SHA. Copy this brief into both roots. Install from
the lockfile as needed. Preserve 5204. Report actual IDs, protocol, cue
mappings, privacy paths, bot targeting, crate weights, collision helpers,
Paisa copies and ownership risks. No gameplay work or suite reruns.
```

### B · Claude Code in kart-3d06-rules

```text
Read PHASE_3D_6.md and execute only B. Use port 5205. Implement simulation,
registry, weighted draws, inputs below main.ts, bot perception and clone
navigation, dash collisions, swap validation, prediction, networking,
privacy routing and authoritative events for both powers. Publish
phase-3d6/CONTRACT.md early. Include visibility by role, IDs, selectable
swap target, damage rules, fake versus real events and timing units.

Keep clone state separate from real players. Give C enough data to present
credible fake shots without a second combat simulation. Run B checks in
section 5. Document files including untracked work, actual tuning, test
evidence and limitations in phase-3d6/RULES-HANDOFF.md. Leave reserved
files and presentation to C and D. No commit, full suite or remote work.
```

### C · Claude Code in kart-3d06-view

```text
Read PHASE_3D_6.md and execute only C. Use port 5206. Own cel-shaded
models, icons, HUD, audio, stealth clues, clone rendering, mock KO,
swap selection display, camera smoothing and practice button components.
Read the sibling rules contract as soon as available. Use isolated preview
fixtures until then. Confirm which visuals are private to the caster,
attacker and bystanders. Avoid accidental real-kart tells.

Reserve main.ts, central combatView.ts wiring, practice wiring and
PROGRESS.md for D. Provide one optional phase-3d6/integration.patch
for reserved hooks. Run C checks in section 5. Write phase-3d6/HANDOFF.md
with files, audio, test evidence and remaining wiring. No commit, full
suite or remote work.
```

### D · Codex CLI after both handoffs

```text
Read PHASE_3D_6.md, both handoffs and CONTRACT.md. Execute only D. Verify
the same local base. Create kart-3d06-integration on branch
feature/phase-3d-06-integration. Bring across actual staged, unstaged,
deleted and required untracked files from both sources. Preserve the
original worktrees. Review any integration.patch and apply missing wiring
once. Complete practice, help, input, camera, audio, combat and cleanup.

Type check and build. Start the local multiplayer server on 5207 and give
playable links immediately. Run D checks in section 5. Fix defects and
rerun affected checks only. Update PROGRESS.md and document tuning,
protocol, evidence, skipped checks, outstanding risks and restart command.
Leave playable and uncommitted. Keep the wider regression pass separate.
No push, share, deployment or main merge.
```

## 5 · Focused verification

| Owner | Evidence to collect |
| --- | --- |
| B | One dash versus miss, shield, clone, Maaro and solid cover. Simultaneous lethal hits. One swap under packet replay. Invalid destination, parcel handoff and same-tick clone loss. Confirm zero fake rewards, sequential Paisa uses, weighted draws and bot targeting without hidden knowledge. |
| C | Compare owner, rival and observer views. Inspect nameplates, shadow, exhaust, off-screen markers, heartbeat, final flicker, swap, private activation voice and mock KO. Check 1280×720 and an eight-driver visual stress preview. |
| D | Three browser players across Depot 07 and Bellshot Bay at 0 and 150 ms. Hit a decoy with the dash, confirm one attempt spent and no score. Demonstrate a real assassination and a shield rebound. Swap with a live parcel, pass it and confirm one explosion. Test a blocked ship-deck swap, Utha lift, Ruko fake catch, reconnect, late join and round reset. Check old-client rejection if versioned. |
| D | Verify 19 items in practice and run a short eight-driver, 24-clone comparison. Separate a visual fixture from a real room measurement. Save one optional local clip of the failed assassination from both perspectives. Leave footage untracked. |

**Human playtest.** Did the victim have a fair warning? Can the caster choose the intended double while driving? Can the fooled player laugh at the fake KO without doubting the real scoreboard? Review these before changing rarity or dash speed.
