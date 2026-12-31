# Kart Arena · Phase 3D.4

**Approved choices** · #1 Ruko Zara, Sabar Karo — C, The Walking Arsenal. #4 25 Din Mein Paisa Double — B, The Investment Scam.

This replaces the three-second freeze and duplication gate in the original 3D roadmap. The five-second windows, two release modes, guaranteed double and four gamble outcomes are the chosen design. The control thresholds, eligibility lists, limits and presentation details below are first-playtest proposals. Keep them easy to tune.

**Start after 3D.3 integration.** While the 3D.3 agents are running, leave their worktrees alone. Use the final integrated local revision with tow and maaro as the next base. Ignore PR #15 entirely. No remote operations, main merge, deployment or share command.

## 1 · Ruko Zara, Sabar Karo

**The moment** · Someone calls an Airstrike on you. You drive through the lane, pick up falling bombs, jump over a container and send the whole queue back at their kart.

| Input | Result |
| --- | --- |
| Press Space with Ruko equipped | Start a five-second collection window. The activation press cannot also fire. |
| Tap Space again | On release, fire the oldest stored shot along your kart’s current aim. Keep collecting. |
| Hold a fresh press for 0.25 s | Fire the entire current queue together in a narrow fan. End the power on a successful volley. |
| Time runs out | Launch the remaining queue together in the current direction. An empty queue expires harmlessly. |

- **Capture.** Start with a moving 6 m radius and eight storage positions. Catch incoming hostile shots using swept 3D checks before they hit. Require an unobstructed path. Keep driving, jumping, boosting and steering. No stopping other karts. Empty trigger presses do nothing. A full queue leaves subsequent shots live. Spend one position per captured shot.
- **Eligible for the first build.** Rockets, airborne grenades, Control Uday shots and individual falling Airstrike bombs. Leave instant hits, bullets, mines, flames, attached or flying parcels, returning Chappals, tow hooks and Maaro blasts alone for now. Show eligible captures clearly. A warning marker cannot be caught. One captured bomb removes exactly that bomb from its original strike.
- **The queue.** Display the actual stored models bobbing in a curved line behind the kart. The line is visual only. Stop each captured projectile’s original flight, collisions, warning marker and active sound exactly once. Preserve its identity, original owner, remaining lifetime and fuse. Pause the remaining projectile time while frozen, then resume it on release without granting fresh lifetime. Keep other world clocks running.
- **Release.** Spawn safely at the current muzzle, checking for immediate solid cover. Fire with the existing aim convention, including flight. Fan out simultaneous shots by up to 12° either side. Reuse the existing redirected bomb behavior for a released Airstrike bomb. Retain projectile damage and status effects. Preserve original ownership metadata and apply the game’s existing successful deflection rules for credit. Record the exact attribution in the handoff. One impact, one KO decision, one reward.
- **Limits.** Each shot can enter a Ruko queue once in its lifetime. Resolve overlapping fields by earliest contact, then stable kart ID. A shot cannot exist in two queues. If a timer and release coincide, process expiry once. On KO, removal or round reset discard held shots harmlessly. A reconnect restores only the live queue and remaining time. Suppress stale press edges after focus loss.
- **Readability.** Show count, oldest shot, remaining time and “TAP · ONE   HOLD · ALL”. An accelerating tick in the final second warns of automatic release. Add a freeze snap, short rising pickup sounds, individual launch and a short volley accent. Avoid eight simultaneous full-volume launch cues.

## 2 · 25 Din Mein Paisa Double

**The moment** · You have two guaranteed Airstrikes. Your friend says “Double it.” Everyone watches you hold Space for five seconds. Your kart explodes.

1. Press Space to spend Paisa and arm the next real weapon crate. Display “NEXT CRATE ×2”. Driving through a fake crate, fuel pad or contested crate you lost leaves it armed.
2. On the next authoritative weapon pickup show the actual weapon and guaranteed ×2 immediately. Keep the regular single slot. Pressing nothing keeps the two uses safe. Never start a gamble automatically.
3. Tap Space to bank ×2. The next fresh press uses the weapon normally. This separate confirmation protects hold-to-aim weapons such as Airstrike. Display “TAP · KEEP ×2   HOLD 5s · RISK IT”.
4. Alternatively, deliberately hold Space for five continuous seconds while driving. Releasing early banks ×2. During the hold show the timer, all four probabilities and an increasingly unstable stack of notes. At five seconds the server resolves exactly once. Release and press again before using the prize.

| Chance | Outcome | Feedback |
| --- | --- | --- |
| 40% | Four total uses of the acquired weapon | ×4 JACKPOT |
| 30% | Keep the two guaranteed uses | ×2 SAFE |
| 20% | Lose the stack, slot empty | SCAMMED |
| 10% | Lose the stack and self-destruct | BANKRUPT |

**Why it’s a genuine choice.** The gamble averages 2.2 weapon uses versus a guaranteed 2, before counting five seconds spent unable to fire and the cost of a possible knockout. Track how often people actually take the risk.

- The self-destruct outcome uses one normal self-KO with no nearby damage, no attacker bonus, no stored charge and no shield exploit. This is a gameplay-only chance mechanic. No currency, purchases or persistent stakes.
- Waiting for a real crate occupies the slot but permits that pickup. Use the normal eligible weapon pool excluding Paisa itself to avoid recursive investment. Do not affect other players’ crate draws. A KO or match reset clears the pending investment and unused copies.
- A copy means one complete normal use. Count a machine gun or flamethrower by its normal pickup allotment. A Chappal catch continues that copy. A cancelled Airstrike spends nothing. An active tow, Maaro or Ruko must finish before the next copy becomes available. Preserve ordinary cooldowns, aim cancellation and immunity. Keep four Airstrikes possible. As a playtest safeguard, let the previous run finish before that player starts the next.
- Reuse the existing single weapon slot plus a remaining-use count. No stacked active shields, free refills by crate swapping or duplicate rewards. The HUD shows remaining copies. Maintain ordinary item behavior on the last copy.
- One server decision per investment ID. No client-selected results. Resolve a completed hold before processing a same-tick release. Focus loss, menu opening or disconnect before completion cancels the risk and banks ×2 if the kart survives. Reconnect cannot reroll a completed result. Respawn Space must never activate the prize.

## 3 · Shared requirements

- Confirm the fourteen existing IDs and preserve their wire order. Append proposed IDs `ruko` then `paisa`. With equal weights each ordinary crate item has a 1/16 chance. Only an armed Paisa draw excludes itself. Add named practice buttons. Keep existing shortcuts intact.
- Inspect the supplied voice manifest for powers 1 and 4. Verify actual cue keys and files. Use the original recordings via the existing announcement path once on activation. No repeated meme lines on captures, volleys, outcomes, extra copies of one pickup, prediction replay or reconnect. Preserve mute and streamer settings. Use separate action sounds.
- Keep charge windows and ownership authoritative in simulation ticks. Reuse the Space input path. Do not assume the 3D.3 protocol number. If the wire format changes, take the next unused version and check the previous page gets the refresh message. Replicate queue changes and timing, derive trailing visuals locally.
- Bots use the same limits. Let them collect under fire, turn before release and sometimes risk a stack when safe. No advance knowledge of the random result. Keep both maps, private matches, practice and Space respawn functioning.

## 4 · Agent prompts

Use sibling worktrees under /Users/mayank/Workspace/personal/repos/. Run A only once 3D.3 integration is complete. Then run B and C together. D follows both handoffs. All agents should read the local instructions and this brief. Only A may commit. Avoid duplicate suites and keep one browser worker.

### A · Codex CLI in kart-3d03-integration

```text
Read PHASE_3D_4.md. Execute only A. Verify 3D.3 integration is finished,
including tow, maaro and their final fixes. If still pending, preserve the
active work and report the missing step. Inspect git status and review
the intended files. Commit completed 3D.3 locally if needed. Keep required
fixtures, source, assets, tests and docs. Leave this new brief, generated
media and applied patches out of that commit. Preserve unrelated files.

From that exact local SHA prepare kart-3d04-rules on feature/phase-3d-04-rules
for port 5199 and kart-3d04-view on feature/phase-3d-04-presentation for
5200. Preserve existing work. Copy this brief into both roots and install
from the lockfile if needed. Report SHA, IDs, protocol, actual cue mapping,
projectile lifecycle and existing multi-use item support. Preserve 5198.
No gameplay work, suite reruns, remote activity or PR #15.
```

### B · Claude Code in kart-3d04-rules

```text
Read PHASE_3D_4.md. Execute only B on port 5199. Implement sections 1–3
for shared gameplay, registry, input below main.ts, bots, prediction,
server, codecs and focused tests. Publish phase-3d4/CONTRACT.md early
with IDs, event identities, tick deadlines, queue entries, ownership,
weapon-copy lifecycle and presentation hooks. Audit each eligible shot,
especially redirected bombs and fuse state. Test each gamble outcome
deterministically without shipping a client outcome override.

Leave central wiring, art, audio, icons, models and PROGRESS.md untouched.
Write phase-3d4/RULES-HANDOFF.md with tuning, attribution, affected files
including untracked files, checks and limitations. Follow section 5.
No other worktree edits, commit, remote actions or full suite.
```

### C · Claude Code in kart-3d04-view

```text
Read PHASE_3D_4.md. Execute only C on port 5200. Own cel-shaded models,
icons, trailing shot visuals, feedback, HUD, audio and practice button
components. Read the sibling rules contract when available. Start with
isolated preview fixtures, then match the real interface. Make the queue
legible at speed and the safe double versus gamble unmistakable. Use
existing voice clips and avoid replaying them on repeated actions.

Leave main.ts, central combatView.ts wiring and PROGRESS.md for D. Supply
one optional phase-3d4/integration.patch for reserved wiring and document
it in phase-3d4/HANDOFF.md with files, audio and checks. Follow section 5.
No other worktree edits, commit, remote actions or full suite.
```

### D · Codex CLI after both agents finish

```text
Read PHASE_3D_4.md, both handoffs and CONTRACT.md. Execute only D.
Verify the same local base. Create kart-3d04-integration on
feature/phase-3d-04-integration from that SHA, port 5201. Combine actual
tracked changes, deletions and required untracked files from both sources.
Preserve originals. Review optional integration.patch and apply only missing
wiring once. Complete central wiring, practice, controls and documentation.

Type check, production build and start the local server. Give practice
and multiplayer links as soon as playable. Complete D checks in section 5.
Fix defects and rerun affected checks only. Update PROGRESS.md. Report
tuning, protocol, evidence, outstanding issues and restart command.
Leave playable and uncommitted. No full suite, PR #15, share or deploy.
```

## 5 · Focused checks

- **B** · Test queue capacity, simultaneous captures, expiry, release at cover, fuse preservation, late inputs, death and reconnect. Check all four probability boundaries and that a forced result settles once. Verify every eligible weapon gets the intended number of full uses. Include a cancelled strike and a caught Chappal.
- **C** · Show empty and full queues, a moving aerial volley, all four outcomes and the final-second warnings at 1280×720. Check sound cleanup, compact HUD and cue deduplication.
- **D** · In practice and online across both maps, demonstrate one redirected Airstrike bomb, two Ruko users contesting one rocket, ×2 cash-out and a ×4 Airstrike sequence. Exercise a late join during collection and reconnect during a gamble at 150 ms. Verify agreement on ammo, explosion count and score. Check real versus fake crates, ship deck cover, tow and Maaro smoke tests. Use isolated test controls for rare outcomes and label them clearly. No production cheats.
- **Playtest** · Is the queue readable when pursued? Is it obvious that doing nothing keeps ×2 safe? Do four successive Airstrikes give rivals enough opportunities to retaliate? Record these answers before balance changes.
